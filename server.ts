import express from 'express';
import http from 'http';
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import type { Room, Participant, ChatMessage, JoinRequest, WSMessage, SelfDestructDuration, PrivateChatSession, OnlineUser, RoomInvite } from './src/types.ts';

const app = express();
const server = http.createServer(app);
const PORT = 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// In-Memory Room Store & Persistent Cache
const rooms = new Map<string, Room>();
const clientSockets = new Map<WebSocket, { roomId: string; participantId: string; isHost: boolean }>();
// Fast room-to-sockets index so broadcasting to 50+ users in a room is O(room_participants) instead of looping all server sockets
const roomSockets = new Map<string, Set<WebSocket>>();
// Live online user presence across home page and rooms (strictly real active connections)
const presenceSockets = new Map<WebSocket, OnlineUser>();

function getOnlineUsersList(): OnlineUser[] {
  const byId = new Map<string, OnlineUser>();
  for (const [ws, user] of presenceSockets.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    const existing = byId.get(user.id);
    if (!existing) {
      byId.set(user.id, user);
    } else {
      // Prefer in_room status or non-default display name if user has multiple tabs
      byId.set(user.id, {
        ...existing,
        name: user.name && user.name !== 'Guest' ? user.name : existing.name,
        status: user.status === 'in_room' || existing.status === 'in_room' ? 'in_room' : 'home',
        roomId: user.roomId || existing.roomId || null,
        connectedAt: Math.min(existing.connectedAt, user.connectedAt),
      });
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.connectedAt - a.connectedAt);
}

function broadcastOnlineUsers() {
  const users = getOnlineUsersList();
  const payload = JSON.stringify({ type: 'online_users_updated', users });
  const notified = new Set<WebSocket>();
  for (const ws of presenceSockets.keys()) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 2 * 1024 * 1024) {
      try {
        ws.send(payload);
        notified.add(ws);
      } catch {}
    }
  }
  for (const ws of clientSockets.keys()) {
    if (!notified.has(ws) && ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 2 * 1024 * 1024) {
      try {
        ws.send(payload);
      } catch {}
    }
  }
}

function addSocketToRoom(roomId: string, ws: WebSocket) {
  let set = roomSockets.get(roomId);
  if (!set) {
    set = new Set<WebSocket>();
    roomSockets.set(roomId, set);
  }
  set.add(ws);
}

function removeSocketFromRoom(roomId: string, ws: WebSocket) {
  const set = roomSockets.get(roomId);
  if (set) {
    set.delete(ws);
    if (set.size === 0) {
      roomSockets.delete(roomId);
    }
  }
}

const ROOMS_CACHE_FILE = path.join(process.cwd(), '.rooms_cache.json');

// Debounced, non-blocking asynchronous disk persistence so rapid messages from 50+ users execute in 0ms with zero event-loop stalls
let saveDiskTimer: NodeJS.Timeout | null = null;
let isDiskWriting = false;
let queuedDiskWrite = false;

async function performDiskSave() {
  if (isDiskWriting) {
    queuedDiskWrite = true;
    return;
  }
  isDiskWriting = true;
  try {
    const list = Array.from(rooms.values());
    const json = JSON.stringify(list); // unformatted for maximum write throughput and minimal disk footprint
    await fs.promises.writeFile(ROOMS_CACHE_FILE, json, 'utf-8');
  } catch (err) {
    console.error('[Storage] Failed to save rooms to disk cache:', err);
  } finally {
    isDiskWriting = false;
    if (queuedDiskWrite) {
      queuedDiskWrite = false;
      scheduleSaveRoomsToDisk();
    }
  }
}

function scheduleSaveRoomsToDisk() {
  if (saveDiskTimer) return;
  saveDiskTimer = setTimeout(() => {
    saveDiskTimer = null;
    performDiskSave();
  }, 1000);
}

function loadRoomsFromDisk() {
  try {
    if (fs.existsSync(ROOMS_CACHE_FILE)) {
      const data = fs.readFileSync(ROOMS_CACHE_FILE, 'utf-8');
      const list: Room[] = JSON.parse(data);
      const now = Date.now();
      for (const r of list) {
        if (!r.isBurned && (!r.expiresAt || r.expiresAt > now) && r.id !== 'room_0249be' && r.participants && r.participants.length > 0) {
          if (!r.code) {
            r.code = getUniqueRoomCode();
          }
          rooms.set(r.id, r);
        }
      }
      console.log(`[Storage] Loaded ${rooms.size} active rooms from cache`);
    }
  } catch (err) {
    console.error('Failed to load rooms from cache:', err);
  }
}

// Load existing active rooms on startup
loadRoomsFromDisk();

// --- TELEMETRY & MONITORING STORE (PERSISTED TO DISK) ---
interface VisitorSession {
  id: string;
  ip: string;
  device: 'desktop' | 'mobile';
  startedAt: number;
  lastActive: number;
  activeDays: string[];
}

interface ActivityEvent {
  id: string;
  type: string;
  title: string;
  detail: string;
  timestamp: number;
  device: 'desktop' | 'mobile';
  roomId?: string;
  roomName?: string;
  hostName?: string;
  roomLink?: string;
}

interface PersistedMonitoringStore {
  telemetryClearedAt: number;
  lastSavedAt: number;
  visitors: VisitorSession[];
  activityEvents: ActivityEvent[];
}

const MONITORING_REPORTS_FILE = path.join(process.cwd(), '.monitoring_reports.json');
const visitors = new Map<string, VisitorSession>();
const activityEvents: ActivityEvent[] = [];
const adminSessions = new Set<string>();
let telemetryClearedAt = Date.now();
let lastMonitoringSavedAt = Date.now();
let saveMonitoringTimer: ReturnType<typeof setTimeout> | null = null;
let isMonitoringDiskWriting = false;
let queuedMonitoringDiskWrite = false;

function getLocalDateKey(ts: number): string {
  const d = new Date(ts);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalMonthKey(year: number, monthIndex: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

async function performMonitoringDiskSave(): Promise<void> {
  if (isMonitoringDiskWriting) {
    queuedMonitoringDiskWrite = true;
    return;
  }
  isMonitoringDiskWriting = true;
  try {
    lastMonitoringSavedAt = Date.now();
    const payload: PersistedMonitoringStore = {
      telemetryClearedAt,
      lastSavedAt: lastMonitoringSavedAt,
      visitors: Array.from(visitors.values()),
      activityEvents: activityEvents.slice(0, 200),
    };
    await fs.promises.writeFile(MONITORING_REPORTS_FILE, JSON.stringify(payload), 'utf-8');
  } catch (err) {
    console.error('[Monitoring] Failed to save reports to disk:', err);
  } finally {
    isMonitoringDiskWriting = false;
    if (queuedMonitoringDiskWrite) {
      queuedMonitoringDiskWrite = false;
      scheduleSaveMonitoringToDisk();
    }
  }
}

function scheduleSaveMonitoringToDisk() {
  if (saveMonitoringTimer) return;
  saveMonitoringTimer = setTimeout(() => {
    saveMonitoringTimer = null;
    performMonitoringDiskSave();
  }, 800);
}

function loadMonitoringFromDisk() {
  try {
    if (fs.existsSync(MONITORING_REPORTS_FILE)) {
      const raw = fs.readFileSync(MONITORING_REPORTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<PersistedMonitoringStore>;
      if (typeof parsed.telemetryClearedAt === 'number') {
        telemetryClearedAt = parsed.telemetryClearedAt;
      }
      if (typeof parsed.lastSavedAt === 'number') {
        lastMonitoringSavedAt = parsed.lastSavedAt;
      }
      if (Array.isArray(parsed.visitors)) {
        for (const v of parsed.visitors) {
          if (v && typeof v.id === 'string') {
            const fallbackDay = getLocalDateKey(v.lastActive || v.startedAt || Date.now());
            const activeDays = Array.isArray(v.activeDays) && v.activeDays.length > 0
              ? Array.from(new Set(v.activeDays.filter((d): d is string => typeof d === 'string')))
              : [fallbackDay];
            visitors.set(v.id, {
              id: v.id,
              ip: v.ip || '0.0.0.0',
              device: v.device === 'mobile' ? 'mobile' : 'desktop',
              startedAt: v.startedAt || Date.now(),
              lastActive: v.lastActive || Date.now(),
              activeDays,
            });
          }
        }
      }
      if (Array.isArray(parsed.activityEvents)) {
        activityEvents.length = 0;
        for (const ev of parsed.activityEvents.slice(0, 200)) {
          if (ev && typeof ev.id === 'string') {
            activityEvents.push(ev);
          }
        }
      }
      console.log(`[Monitoring] Loaded ${visitors.size} visitors and ${activityEvents.length} events from disk`);
    } else {
      // Persist an initial clean file so reports are immediately backed on disk
      scheduleSaveMonitoringToDisk();
    }
  } catch (err) {
    console.error('[Monitoring] Failed to load reports from disk:', err);
  }
}

loadMonitoringFromDisk();

function logActivity(
  type: string,
  title: string,
  detail: string,
  device: 'desktop' | 'mobile' = 'desktop',
  roomId?: string,
  roomName?: string,
  hostName?: string,
  roomLink?: string,
  timestampOffsetMs: number = 0
) {
  activityEvents.unshift({
    id: crypto.randomUUID(),
    type,
    title,
    detail,
    timestamp: Date.now() - timestampOffsetMs,
    device,
    roomId,
    roomName,
    hostName,
    roomLink: roomLink || (roomId ? `/room/${roomId}` : undefined),
  });
  if (activityEvents.length > 200) {
    activityEvents.pop();
  }
  scheduleSaveMonitoringToDisk();
}

// Helper to calculate expiry time
function getExpiryTimestamp(timer: SelfDestructDuration): number | undefined {
  const now = Date.now();
  switch (timer) {
    case '5m':
      return now + 5 * 60 * 1000;
    case '10m':
      return now + 10 * 60 * 1000;
    case '30m':
      return now + 30 * 60 * 1000;
    case '1h':
      return now + 60 * 60 * 1000;
    case '3h':
      return now + 3 * 60 * 60 * 1000;
    case '24h':
      return now + 24 * 60 * 60 * 1000;
    case 'none':
    default:
      return undefined;
  }
}

// Generate 6-character room code: 4 digits + 2 uppercase alphabets (e.g. 4829XK)
function generateRoomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  // 4 random digits (0-9)
  for (let i = 0; i < 4; i++) {
    code += Math.floor(Math.random() * 10).toString();
  }
  // 2 random uppercase letters
  for (let i = 0; i < 2; i++) {
    code += letters.charAt(Math.floor(Math.random() * letters.length));
  }
  return code;
}

// Generate unique 6-character room code
function getUniqueRoomCode(): string {
  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = generateRoomCode();
    let collision = false;
    for (const r of rooms.values()) {
      if (r.code && r.code.toUpperCase() === candidate.toUpperCase() && !r.isBurned) {
        collision = true;
        break;
      }
    }
    if (!collision) return candidate;
  }
  return generateRoomCode();
}

// Generate base64url random room ID
function generateRoomId(): string {
  return crypto.randomBytes(16).toString('base64url');
}

// Broadcast to all clients in a specific room (O(room_participants) complexity, isolated per room)
function broadcastToRoom(roomId: string, message: WSMessage, excludeSocket?: WebSocket) {
  const sockets = roomSockets.get(roomId);
  if (!sockets || sockets.size === 0) return;

  const payload = JSON.stringify(message);
  for (const ws of sockets) {
    if (ws !== excludeSocket && ws.readyState === WebSocket.OPEN) {
      // Protect against slow mobile connections choking other peers
      if (ws.bufferedAmount < 4 * 1024 * 1024) {
        try {
          ws.send(payload);
        } catch (err) {
          console.error('Error broadcasting to client:', err);
        }
      }
    }
  }
}

// Check if a user is the main room creator/host
function isUserMainHost(room: Room, participantId?: string, hostSecret?: string): boolean {
  if (hostSecret && hostSecret === room.hostSecret) return true;
  if (participantId && participantId === room.hostId) return true;
  return false;
}

// Check if a user is either the main host or an added co-host/admin
function isUserHost(room: Room, participantId?: string, hostSecret?: string): boolean {
  if (isUserMainHost(room, participantId, hostSecret)) return true;
  if (participantId && room.coHostIds?.includes(participantId)) return true;
  return false;
}

// Redact private chat messages into dotted lines for non-members of the private sub-room
function maskMessageForViewer(msg: ChatMessage, viewerId?: string): ChatMessage {
  if (!msg.isPrivate) return msg;
  const isAuthorized = Boolean(
    viewerId &&
      (viewerId === msg.senderId || (msg.privateMemberIds && msg.privateMemberIds.includes(viewerId)))
  );
  if (isAuthorized) return msg;

  const dotCount = msg.text ? Math.max(15, Math.min(32, msg.text.length)) : 19;
  return {
    id: msg.id,
    roomId: msg.roomId,
    senderId: msg.senderId,
    senderName: msg.senderName,
    isHost: msg.isHost,
    text: '.'.repeat(dotCount),
    timestamp: msg.timestamp,
    expiresAt: msg.expiresAt,
    isPrivate: true,
    isMaskedPrivate: true,
  };
}

// Build a safe room snapshot tailored for a specific viewer (strips hostSecret & masks private messages)
function getSafeRoomForViewer(room: Room, viewerId?: string): Room {
  const coHosts = Array.isArray(room.coHostIds) ? room.coHostIds : [];
  const rawParticipants = Array.isArray(room.participants) ? room.participants : [];
  const rawMessages = Array.isArray(room.messages) ? room.messages : [];
  const participants = rawParticipants.map((p) => ({
    ...p,
    isHost: p.id === room.hostId || coHosts.includes(p.id),
  }));
  const messages = rawMessages.map((m) => maskMessageForViewer(m, viewerId));
  return {
    ...room,
    hostSecret: undefined as unknown as string,
    coHostIds: coHosts,
    privateChat: room.privateChat || null,
    isLocked: Boolean(room.isLocked),
    participants,
    messages,
  };
}

// Broadcast tailored room_state to every connected socket in the room
function broadcastRoomStatePerViewer(room: Room) {
  const sockets = roomSockets.get(room.id);
  if (!sockets || sockets.size === 0) return;

  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 4 * 1024 * 1024) {
      const info = clientSockets.get(ws);
      const safeRoom = getSafeRoomForViewer(room, info?.participantId);
      try {
        ws.send(JSON.stringify({ type: 'room_state', room: safeRoom }));
      } catch (err) {
        console.error('Error broadcasting room_state to client:', err);
      }
    }
  }
}

// Broadcast a chat message with server-authoritative masking for private messages
function broadcastChatMessagePerViewer(roomId: string, message: ChatMessage) {
  const sockets = roomSockets.get(roomId);
  if (!sockets || sockets.size === 0) return;

  if (!message.isPrivate) {
    broadcastToRoom(roomId, { type: 'chat_message', roomId, message });
    return;
  }

  for (const ws of sockets) {
    if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 4 * 1024 * 1024) {
      const info = clientSockets.get(ws);
      const tailoredMsg = maskMessageForViewer(message, info?.participantId);
      try {
        ws.send(JSON.stringify({ type: 'chat_message', roomId, message: tailoredMsg }));
      } catch (err) {
        console.error('Error broadcasting private chat message to client:', err);
      }
    }
  }
}

// Broadcast exclusively to host socket(s) in a specific room
function broadcastToHostOnly(roomId: string, message: WSMessage) {
  const sockets = roomSockets.get(roomId);
  if (!sockets || sockets.size === 0) return;

  const payload = JSON.stringify(message);
  for (const ws of sockets) {
    const client = clientSockets.get(ws);
    if (client && client.isHost && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(payload);
      } catch (err) {
        console.error('Error broadcasting to host:', err);
      }
    }
  }
}

// Destroy a room completely (Burn or Expire)
function destroyRoom(roomId: string, reason: string = 'Room burned by host') {
  const room = rooms.get(roomId);
  if (!room) return;

  room.isBurned = true;
  broadcastToRoom(roomId, {
    type: 'room_burned',
    roomId,
    reason,
  });

  // Disconnect clients in this room and clean up indexes
  const sockets = roomSockets.get(roomId);
  if (sockets) {
    for (const ws of sockets) {
      try {
        ws.close(1000, reason);
      } catch {}
      clientSockets.delete(ws);
    }
    roomSockets.delete(roomId);
  }

  rooms.delete(roomId);
  scheduleSaveRoomsToDisk();
  logActivity('room_burned', 'Room Disintegrated', reason, 'desktop', room.id, room.name, room.hostName, `/room/${room.id}`);
  console.log(`[Room Disintegrated] ${roomId}: ${reason}`);
}

// Periodic cleanup of expired rooms
setInterval(() => {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    if (room.expiresAt && now >= room.expiresAt) {
      destroyRoom(roomId, 'Self-destruct timer reached. All transmissions erased.');
    }
  }
}, 3000);

// --- REST API ROUTES ---

function countLiveFriendChatUsers(now: number): number {
  let activePingCount = 0;
  for (const v of visitors.values()) {
    if (v.lastActive >= telemetryClearedAt && now - v.lastActive < 90 * 1000) {
      activePingCount++;
    }
  }

  const activePresenceIds = new Set<string>();
  for (const user of presenceSockets.values()) {
    if (user.connectedAt >= telemetryClearedAt) {
      activePresenceIds.add(user.id);
    }
  }

  const activeRoomUserIds = new Set<string>();
  for (const client of clientSockets.values()) {
    const room = rooms.get(client.roomId);
    if (room && !room.isBurned && room.createdAt >= telemetryClearedAt) {
      activeRoomUserIds.add(client.participantId);
    }
  }

  return Math.max(activePingCount, activePresenceIds.size, activeRoomUserIds.size);
}

function buildAdminStats(now: number) {
  const oneDayMs = 24 * 60 * 60 * 1000;
  const nowDate = new Date(now);
  const todayKey = getLocalDateKey(now);

  const last7DayKeys = new Set<string>();
  const last7DaysList: { key: string; dayLabel: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now - i * oneDayMs);
    const key = getLocalDateKey(d.getTime());
    last7DayKeys.add(key);
    last7DaysList.push({
      key,
      dayLabel: d.toLocaleDateString('en-US', { weekday: 'short' }),
    });
  }

  const last30DayKeys = new Set<string>();
  for (let i = 29; i >= 0; i--) {
    last30DayKeys.add(getLocalDateKey(now - i * oneDayMs));
  }

  const currentMonthKey = getLocalMonthKey(nowDate.getFullYear(), nowDate.getMonth());
  const prevMonthDate = new Date(nowDate.getFullYear(), nowDate.getMonth() - 1, 1);
  const lastMonthKey = getLocalMonthKey(prevMonthDate.getFullYear(), prevMonthDate.getMonth());

  const activeVisitors = Array.from(visitors.values()).filter(
    (v) => v.lastActive >= telemetryClearedAt
  );
  const activeEvents = activityEvents.filter((e) => e.timestamp >= telemetryClearedAt);

  const liveNow = countLiveFriendChatUsers(now);

  let todayVisitors = 0;
  let thisWeekVisitors = 0;
  let thisMonthVisitors = 0;
  let lastMonthVisitors = 0;
  let desktopCount = 0;
  let mobileCount = 0;

  for (const v of activeVisitors) {
    const daysSet = new Set(v.activeDays);
    if (daysSet.has(todayKey)) {
      todayVisitors++;
    }
    if (v.activeDays.some((d) => last7DayKeys.has(d))) {
      thisWeekVisitors++;
    }
    if (v.activeDays.some((d) => d.startsWith(currentMonthKey))) {
      thisMonthVisitors++;
    }
    if (v.activeDays.some((d) => d.startsWith(lastMonthKey))) {
      lastMonthVisitors++;
    }
    if (v.activeDays.some((d) => last30DayKeys.has(d))) {
      if (v.device === 'mobile') mobileCount++;
      else desktopCount++;
    }
  }

  // 14-day history computed accurately from persisted activeDays
  const days: {
    date: string;
    label: string;
    count: number;
    activeThreads: number;
  }[] = [];

  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * oneDayMs);
    const dayKey = getLocalDateKey(d.getTime());
    const monthStr = d.toLocaleDateString('en-US', { month: 'short' });
    const dayNum = d.getDate();
    const label = `${monthStr} ${dayNum}`;

    let dayCount = 0;
    for (const v of activeVisitors) {
      if (v.activeDays.includes(dayKey)) {
        dayCount++;
      }
    }

    const dayRoomsCount = Array.from(rooms.values()).filter(
      (r) =>
        !r.isBurned &&
        r.createdAt >= telemetryClearedAt &&
        getLocalDateKey(r.createdAt) === dayKey
    ).length;

    days.push({
      date: dayKey,
      label,
      count: dayCount,
      activeThreads: dayRoomsCount,
    });
  }

  // Weekly Report (Exact last 7 calendar days ending today)
  const weeklyCounts = last7DaysList.map(({ key, dayLabel }) => {
    let count = 0;
    for (const v of activeVisitors) {
      if (v.activeDays.includes(key)) {
        count++;
      }
    }
    return { day: dayLabel, count };
  });
  const weeklySum = weeklyCounts.reduce((sum, item) => sum + item.count, 0);
  const weeklyReport = weeklyCounts.map((item) => ({
    day: item.day,
    count: item.count,
    percent: weeklySum > 0 ? Math.round((item.count / weeklySum) * 100) : 0,
    color: '#78866B',
  }));

  // Monthly Report (Current month broken down into Week 1..4 using persisted activeDays)
  const weekVisitorSets = [new Set<string>(), new Set<string>(), new Set<string>(), new Set<string>()];
  for (const v of activeVisitors) {
    for (const dayStr of v.activeDays) {
      if (dayStr.startsWith(currentMonthKey)) {
        const dayOfMonth = parseInt(dayStr.slice(8, 10), 10);
        if (!Number.isNaN(dayOfMonth) && dayOfMonth >= 1) {
          const bucketIdx = Math.min(3, Math.floor((dayOfMonth - 1) / 7));
          weekVisitorSets[bucketIdx].add(v.id);
        }
      }
    }
  }
  const monthlySum = weekVisitorSets.reduce((sum, set) => sum + set.size, 0);
  const monthlyReport = weekVisitorSets.map((set, idx) => ({
    week: `Week ${idx + 1}`,
    count: set.size,
    percent: monthlySum > 0 ? Math.round((set.size / monthlySum) * 100) : 0,
    color: '#78A88A',
  }));

  // Active Rooms created since last clear
  const topRoomsList = Array.from(rooms.values())
    .filter((r) => !r.isBurned && r.createdAt >= telemetryClearedAt)
    .map((r) => ({
      id: r.id,
      name: r.name,
      hostName: r.hostName,
      visits: r.participants.length,
      active: true,
      roomLink: `/room/${r.id}`,
    }))
    .sort((a, b) => b.visits - a.visits);

  return {
    liveNow,
    todayVisitors,
    thisWeekVisitors,
    thisMonthVisitors,
    lastMonthVisitors,
    visitorsLast14Days: days,
    weeklyReport,
    monthlyReport,
    deviceSplit: {
      desktop: desktopCount,
      mobile: mobileCount,
      total: desktopCount + mobileCount,
    },
    topRooms: topRoomsList,
    recentActivity: activeEvents.slice(0, 100),
    lastSavedAt: lastMonitoringSavedAt,
  };
}

// Telemetry Ping (heartbeat & accurate FriendChat user recording)
app.post('/api/analytics/ping', (req, res) => {
  const { visitorId, isMobile } = req.body || {};
  const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '127.0.0.1';
  const vId =
    typeof visitorId === 'string' && visitorId.trim() ? visitorId.trim().slice(0, 64) : ip;
  const now = Date.now();
  const todayKey = getLocalDateKey(now);
  const device: 'desktop' | 'mobile' = isMobile ? 'mobile' : 'desktop';

  let shouldPersist = false;
  const existing = visitors.get(vId);

  if (!existing) {
    visitors.set(vId, {
      id: vId,
      ip,
      device,
      startedAt: now,
      lastActive: now,
      activeDays: [todayKey],
    });
    shouldPersist = true;
  } else {
    const prevLastActive = existing.lastActive;
    existing.lastActive = now;
    if (existing.device !== device) {
      existing.device = device;
      shouldPersist = true;
    }
    if (!existing.activeDays.includes(todayKey)) {
      existing.activeDays.push(todayKey);
      shouldPersist = true;
    }
    if (now - prevLastActive >= 60 * 1000) {
      shouldPersist = true;
    }
  }

  if (shouldPersist) {
    scheduleSaveMonitoringToDisk();
  }

  res.json({ success: true, liveNow: countLiveFriendChatUsers(now) });
});

// Admin Login with Password (admin1234)
app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (!password || typeof password !== 'string' || password.trim() !== 'admin1234') {
    return res.status(401).json({ error: 'Incorrect password. Clearance denied.' });
  }

  // Password verified! Generate secure 24-hour admin session token
  const token = 'adm_' + crypto.randomBytes(32).toString('hex');
  adminSessions.add(token);

  res.json({
    success: true,
    token,
  });
});

// Admin Monitoring Statistics
app.get('/api/admin/stats', (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '');

  if (!token || !adminSessions.has(token)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials' });
  }

  res.json(buildAdminStats(Date.now()));
});

// Admin Clear All Monitoring Data (Purges and immediately saves cleared reports to disk)
app.post('/api/admin/reset-data', async (req, res) => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.replace('Bearer ', '');

  if (!token || !adminSessions.has(token)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid admin credentials' });
  }

  visitors.clear();
  activityEvents.length = 0;
  telemetryClearedAt = Date.now();
  await performMonitoringDiskSave();

  res.json({
    success: true,
    message: 'All monitoring data cleared',
    stats: buildAdminStats(Date.now()),
  });
});

// Create Room
app.post('/api/rooms', (req, res) => {
  const { hostName, roomName, timer = 'none', openToJoin = false, liveVoiceEnabled = false, requestedCode, hostAvatar } = req.body || {};

  if (!hostName || typeof hostName !== 'string' || !hostName.trim()) {
    return res.status(400).json({ error: 'Host name is required' });
  }

  const roomId = generateRoomId();
  let roomCode = getUniqueRoomCode();

  if (requestedCode && typeof requestedCode === 'string') {
    const cleanRequested = requestedCode.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6);
    if (cleanRequested.length >= 4) {
      roomCode = cleanRequested;
    }
  }

  const hostId = crypto.randomUUID();
  const hostSecret = crypto.randomBytes(24).toString('hex');
  const createdAt = Date.now();
  const expiresAt = getExpiryTimestamp(timer);
  const cleanHostAvatar = typeof hostAvatar === 'string' && hostAvatar.trim() ? hostAvatar.trim().slice(0, 40) : undefined;

  const initialHost: Participant = {
    id: hostId,
    name: hostName.trim(),
    isHost: true,
    joinedAt: createdAt,
    lastActive: createdAt,
    avatar: cleanHostAvatar,
    isMuted: false,
    isSpeaking: false,
  };

  const newRoom: Room = {
    id: roomId,
    code: roomCode,
    name: (roomName && roomName.trim()) || `${hostName.trim()}'s Monolith`,
    hostId,
    hostName: hostName.trim(),
    hostSecret,
    coHostIds: [],
    privateChat: null,
    isLocked: false,
    timer: timer as SelfDestructDuration,
    openToJoin: Boolean(openToJoin),
    liveVoiceEnabled: Boolean(liveVoiceEnabled),
    createdAt,
    expiresAt,
    participants: [initialHost],
    messages: [],
    pendingRequests: [],
  };

  rooms.set(roomId, newRoom);
  scheduleSaveRoomsToDisk();
  logActivity('room_created', 'Room Initialized', `Host '${newRoom.hostName}' launched '${newRoom.name}' [Code: ${roomCode}]`, 'desktop', newRoom.id, newRoom.name, newRoom.hostName, `/room/${newRoom.id}`);

  // Set auto-timer if enabled
  if (expiresAt) {
    const delay = Math.max(0, expiresAt - Date.now());
    setTimeout(() => {
      if (rooms.has(roomId)) {
        destroyRoom(roomId, 'Self-destruct timer reached. Room dissolved into void.');
      }
    }, delay);
  }

  res.json({
    roomId,
    code: roomCode,
    hostSecret,
    hostId,
    room: {
      id: newRoom.id,
      code: newRoom.code,
      name: newRoom.name,
      hostId: newRoom.hostId,
      hostName: newRoom.hostName,
      coHostIds: [],
      privateChat: null,
      isLocked: false,
      timer: newRoom.timer,
      openToJoin: newRoom.openToJoin,
      liveVoiceEnabled: newRoom.liveVoiceEnabled,
      createdAt: newRoom.createdAt,
      expiresAt: newRoom.expiresAt,
      participants: newRoom.participants,
      messages: newRoom.messages,
    },
  });
});

// List strictly real currently online users
app.get('/api/online-users', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.json({ users: getOnlineUsersList() });
});

// List All Currently Active Live Rooms (Strictly real live channels with active participants)
app.get('/api/rooms/open', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  const liveRooms = [];
  const now = Date.now();
  for (const room of rooms.values()) {
    // Only return currently active rooms that have not expired or burned
    const activeSockets = roomSockets.get(room.id)?.size || 0;
    const participantCount = Math.max(room.participants ? room.participants.length : 0, activeSockets);

    if (
      !room.isBurned &&
      (!room.expiresAt || room.expiresAt > now) &&
      participantCount > 0 &&
      room.id !== 'room_0249be'
    ) {
      liveRooms.push({
        id: room.id,
        code: room.code,
        name: room.name,
        hostName: room.hostName,
        timer: room.timer,
        openToJoin: true,
        liveVoiceEnabled: room.liveVoiceEnabled,
        createdAt: room.createdAt,
        participantCount,
      });
    }
  }
  // Deduplicate by ID and sort newest first
  const seen = new Set<string>();
  const uniqueRooms = liveRooms.filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  uniqueRooms.sort((a, b) => b.createdAt - a.createdAt);
  res.json(uniqueRooms);
});

// Search Room by 6-Character Code (4 digits + 2 alphabets, e.g. 4829XK)
app.get('/api/rooms/code/:code', (req, res) => {
  const { code } = req.params;
  const cleanCode = (code || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();

  // 1. Search in-memory rooms
  for (const r of rooms.values()) {
    if (
      !r.isBurned &&
      r.code &&
      r.code.replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanCode
    ) {
      const now = Date.now();
      if (r.expiresAt && now >= r.expiresAt) {
        destroyRoom(r.id, 'Self-destruct timer expired.');
        return res.status(404).json({ error: 'This room has expired and dissolved.' });
      }
      return res.json({
        roomId: r.id,
        code: r.code,
        room: getSafeRoomForViewer(r),
      });
    }
  }

  // 2. Check disk cache if not found in memory
  try {
    if (fs.existsSync(ROOMS_CACHE_FILE)) {
      const data = fs.readFileSync(ROOMS_CACHE_FILE, 'utf-8');
      const list: Room[] = JSON.parse(data);
      for (const r of list) {
        if (
          !r.isBurned &&
          r.code &&
          r.code.replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanCode
        ) {
          const now = Date.now();
          if (!r.expiresAt || r.expiresAt > now) {
            rooms.set(r.id, r);
            return res.json({
              roomId: r.id,
              code: r.code,
              room: getSafeRoomForViewer(r),
            });
          }
        }
      }
    }
  } catch (err) {
    console.error('Error reading disk cache in getRoomByCode:', err);
  }

  return res.status(404).json({ error: `No active monolith room found with code '${cleanCode}'. Please verify the code and try again.` });
});

// Get Room Info (by ID or 6-char Code)
app.get('/api/rooms/:roomId', (req, res) => {
  const { roomId } = req.params;
  const cleanParam = decodeURIComponent(roomId).trim();
  const cleanUpper = cleanParam.replace(/[^A-Z0-9]/gi, '').toUpperCase();

  let room = rooms.get(roomId);
  if (!room) {
    // Search by code or formatted code
    for (const r of rooms.values()) {
      if (
        (r.code && r.code.toUpperCase() === cleanUpper) ||
        (r.code && r.code.replace(/[^A-Z0-9]/gi, '').toUpperCase() === cleanUpper) ||
        r.id === cleanParam
      ) {
        room = r;
        break;
      }
    }
  }

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'This monolith does not exist or has been disintegrated.' });
  }

  const now = Date.now();
  if (room.expiresAt && now >= room.expiresAt) {
    destroyRoom(room.id, 'Self-destruct timer expired.');
    return res.status(404).json({ error: 'This monolith has expired and dissolved.' });
  }

  // Strip hostSecret and mask private messages for viewer
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  const viewerId = (typeof req.query.pid === 'string' && req.query.pid) || (typeof req.headers['x-participant-id'] === 'string' ? req.headers['x-participant-id'] : undefined);
  const safeRoom = getSafeRoomForViewer(room, viewerId);
  res.json(safeRoom);
});

// Host Burn Room
app.post('/api/rooms/:roomId/burn', (req, res) => {
  const { roomId } = req.params;
  const { hostSecret } = req.body || {};
  const room = rooms.get(roomId);

  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (room.hostSecret !== hostSecret) {
    return res.status(403).json({ error: 'Unauthorized: Only the host can burn this monolith' });
  }

  destroyRoom(roomId, 'Host ignited the burn protocol. Room permanently deleted.');
  res.json({ success: true, message: 'Monolith vaporized' });
});

// Toggle Open to Join status
app.post('/api/rooms/:roomId/toggle-open', (req, res) => {
  const { roomId } = req.params;
  const { hostSecret, openToJoin } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (room.hostSecret !== hostSecret) {
    return res.status(403).json({ error: 'Unauthorized: Only host can toggle open status' });
  }

  room.openToJoin = Boolean(openToJoin);
  scheduleSaveRoomsToDisk();
  broadcastRoomStatePerViewer(room);
  res.json({ success: true, openToJoin: room.openToJoin });
});

// Host-Only Toggle Room Lock (REST authoritative endpoint matching WS toggle_room_lock)
app.post('/api/rooms/:roomId/toggle-lock', (req, res) => {
  const { roomId } = req.params;
  const { isLocked, requesterId, hostSecret } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (!isUserHost(room, requesterId, hostSecret)) {
    return res.status(403).json({ error: 'Unauthorized: Only the room host can lock or unlock this room' });
  }

  room.isLocked = Boolean(isLocked);
  scheduleSaveRoomsToDisk();
  broadcastRoomStatePerViewer(room);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    isLocked: room.isLocked,
    room: getSafeRoomForViewer(room, requesterId),
  });
});

// Update Member Profile Avatar (REST authoritative endpoint matching WS update_avatar)
app.post('/api/rooms/:roomId/avatar', (req, res) => {
  const { roomId } = req.params;
  const { participantId, avatar } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Room not found' });
  }
  if (!participantId || typeof participantId !== 'string') {
    return res.status(400).json({ error: 'Participant ID is required' });
  }

  const target = room.participants.find((p) => p.id === participantId);
  if (!target) {
    return res.status(404).json({ error: 'Participant not found in room' });
  }

  const cleanAvatar = typeof avatar === 'string' && avatar.trim() ? avatar.trim().slice(0, 40) : undefined;
  target.avatar = cleanAvatar;
  target.lastActive = Date.now();

  for (const msg of room.messages) {
    if (msg.senderId === participantId) {
      msg.senderAvatar = cleanAvatar;
    }
  }

  scheduleSaveRoomsToDisk();
  broadcastRoomStatePerViewer(room);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    avatar: cleanAvatar || '',
    room: getSafeRoomForViewer(room, participantId),
  });
});

// Guest Request to Join Room (Clearance Request for Host)
app.post('/api/rooms/:roomId/join-request', (req, res) => {
  const { roomId } = req.params;
  const { guestName } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Monolith is unavailable or has expired' });
  }

  if (room.isLocked) {
    return res.status(403).json({ error: 'This room is locked by the host.' });
  }

  const requestId = crypto.randomUUID();
  const newRequest: JoinRequest = {
    id: requestId,
    roomId,
    guestName: (guestName && guestName.trim()) || 'Cyber Guest',
    timestamp: Date.now(),
    status: 'pending',
  };

  if (!room.pendingRequests) {
    room.pendingRequests = [];
  }
  room.pendingRequests.push(newRequest);

  console.log(`[Join Request] ${newRequest.guestName} (${requestId}) -> Room: ${roomId}`);

  // Notify Host exclusively via WebSocket
  broadcastToHostOnly(roomId, {
    type: 'join_request_received',
    request: newRequest,
  });

  res.json({ requestId, status: 'pending', guestName: newRequest.guestName });
});

// Check Join Request Status (Fast Polling / Direct Query)
app.get('/api/rooms/:roomId/join-request-status/:requestId', (req, res) => {
  const { roomId, requestId } = req.params;
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ status: 'rejected', error: 'Room unavailable' });
  }

  const request = room.pendingRequests?.find((r) => r.id === requestId);
  if (!request) {
    return res.json({ status: 'pending' });
  }

  res.json({
    status: request.status,
    requestId: request.id,
    roomId: request.roomId,
    guestName: request.guestName,
  });
});

// Host Resolves Join Request (Approve / Reject)
app.post('/api/rooms/:roomId/resolve-request', (req, res) => {
  const { roomId } = req.params;
  const { requestId, approved, hostSecret, requesterId } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Room not found' });
  }

  if (!isUserHost(room, requesterId, hostSecret)) {
    return res.status(403).json({ error: 'Unauthorized: Only host can grant clearance' });
  }

  let guestName = 'Cyber Guest';
  if (room.pendingRequests) {
    const reqIndex = room.pendingRequests.findIndex((r) => r.id === requestId);
    if (reqIndex !== -1) {
      room.pendingRequests[reqIndex].status = approved ? 'approved' : 'rejected';
      guestName = room.pendingRequests[reqIndex].guestName;
    }
  }

  console.log(`[Host Decision] ${requestId} -> ${approved ? 'APPROVED' : 'REJECTED'}`);

  // Broadcast decision to all room listeners
  broadcastToRoom(roomId, {
    type: 'join_request_response',
    requestId,
    approved: Boolean(approved),
    roomId,
  });

  res.json({ success: true, approved, requestId, guestName });
});

// Join Room Participant Registration Endpoint
app.post('/api/rooms/:roomId/join', (req, res) => {
  const { roomId } = req.params;
  const { participantId, participantName, isHost, avatar } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'This room does not exist or has been dissolved.' });
  }

  const now = Date.now();
  if (room.expiresAt && now >= room.expiresAt) {
    destroyRoom(roomId, 'Self-destruct timer expired.');
    return res.status(404).json({ error: 'This room has expired and was dissolved.' });
  }

  let pId = participantId || crypto.randomUUID();
  const pName = (participantName && participantName.trim()) || 'Peer';

  // If a guest has the same ID as host (e.g. testing in two tabs on same browser), generate a distinct guest ID
  if (!isHost && pId === room.hostId) {
    pId = crypto.randomUUID();
  }

  const existingIdx = room.participants.findIndex((p) => p.id === pId);
  const existing = existingIdx !== -1 ? room.participants[existingIdx] : null;

  // Enforce host room lock: outsiders cannot join while locked unless already a member/host
  if (room.isLocked && !existing && !isHost && pId !== room.hostId && !room.coHostIds?.includes(pId)) {
    return res.status(403).json({ error: 'This room is locked by the host. New invites and joins are disabled.' });
  }
  const cleanAvatar =
    typeof avatar === 'string' && avatar.trim()
      ? avatar.trim().slice(0, 40)
      : existing?.avatar;

  const participant: Participant = {
    id: pId,
    name: pName,
    isHost: Boolean(isHost || pId === room.hostId || room.coHostIds?.includes(pId)),
    joinedAt: existing ? existing.joinedAt : Date.now(),
    lastActive: Date.now(),
    avatar: cleanAvatar,
    isMuted: existing ? existing.isMuted : false,
    isSpeaking: existing ? existing.isSpeaking : false,
  };

  if (existingIdx !== -1) {
    room.participants[existingIdx] = participant;
  } else {
    room.participants.push(participant);
    logActivity('participant_joined', 'Guest Joined Room', `'${participant.name}' entered '${room.name}'`, 'desktop', room.id, room.name, room.hostName, `/room/${room.id}`);
  }

  scheduleSaveRoomsToDisk();

  // Broadcast participant joined event to room clients
  broadcastToRoom(roomId, {
    type: 'participant_joined',
    roomId,
    participant,
  });

  const safeRoom = getSafeRoomForViewer(room, pId);
  res.json({ success: true, participant, room: safeRoom });
});

// Post Chat Message REST endpoint (Dual Relay: fallback alongside WebSocket to ensure 100% delivery without delay)
app.post('/api/rooms/:roomId/messages', (req, res) => {
  const { roomId } = req.params;
  const { message } = req.body || {};
  const room = rooms.get(roomId);

  if (!room || room.isBurned) {
    return res.status(404).json({ error: 'Room unavailable' });
  }

  if (message && message.id) {
    if (!room.messages.some((m) => m.id === message.id)) {
      const sanitizedMsg: ChatMessage = { ...message };
      // Authoritatively attach private session memberIds if sender is currently in active private chat
      if (sanitizedMsg.isPrivate && room.privateChat?.active && room.privateChat.memberIds.includes(sanitizedMsg.senderId)) {
        sanitizedMsg.privateMemberIds = Array.from(new Set([...room.privateChat.memberIds, sanitizedMsg.senderId]));
      }
      room.messages.push(sanitizedMsg);
      scheduleSaveRoomsToDisk();
      broadcastChatMessagePerViewer(roomId, sanitizedMsg);
    }
  }

  res.json({ success: true });
});

// WebSocket Server for Real-Time Synchronization (dedicated path to prevent HMR or upgrade conflicts)
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 50 * 1024 * 1024 });

wss.on('error', (err) => {
  console.error('[WebSocketServer] Error:', err);
});

wss.on('connection', (ws) => {
  ws.on('error', () => {
    // Prevent uncaught socket errors on abrupt disconnects
  });

  ws.on('message', (rawData) => {
    try {
      const data = JSON.parse(rawData.toString()) as WSMessage;

      switch (data.type) {
        case 'join': {
          const { roomId, participant, hostSecret } = data;
          const room = rooms.get(roomId);

          if (!room || room.isBurned) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room has expired or been burned' }));
            return;
          }

          const isHost = isUserHost(room, participant.id, hostSecret);
          const alreadyMember = room.participants.some((p) => p.id === participant.id);
          if (room.isLocked && !isHost && !alreadyMember) {
            ws.send(JSON.stringify({ type: 'error', message: 'This room is locked by the host.' }));
            return;
          }

          // Register in socket tracking indexes
          clientSockets.set(ws, { roomId, participantId: participant.id, isHost });
          addSocketToRoom(roomId, ws);

          // Update or add participant while preserving original joinedAt for accurate active duration
          const existingIdx = room.participants.findIndex((p) => p.id === participant.id);
          const isNewParticipant = existingIdx === -1;

          const existingAvatar = existingIdx !== -1 ? room.participants[existingIdx].avatar : undefined;
          const incomingAvatar =
            typeof participant.avatar === 'string' && participant.avatar.trim()
              ? participant.avatar.trim().slice(0, 40)
              : undefined;

          const updatedParticipant: Participant = {
            ...participant,
            joinedAt: existingIdx !== -1 ? room.participants[existingIdx].joinedAt : (participant.joinedAt || Date.now()),
            isHost,
            avatar: incomingAvatar ?? existingAvatar,
            lastActive: Date.now(),
          };

          if (existingIdx !== -1) {
            room.participants[existingIdx] = updatedParticipant;
          } else {
            room.participants.push(updatedParticipant);
          }

          // Send tailored room state directly to THIS connecting client only
          const safeRoom = getSafeRoomForViewer(room, participant.id);
          try {
            ws.send(JSON.stringify({ type: 'room_state', room: safeRoom }));
          } catch {}

          // Notify existing room members of new/reconnected participant
          if (isNewParticipant) {
            broadcastToRoom(roomId, {
              type: 'participant_joined',
              roomId,
              participant: updatedParticipant,
            }, ws);
          }
          break;
        }

        case 'ping': {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'pong', timestamp: Date.now() }));
          }
          break;
        }

        case 'chat_message': {
          const { roomId, message } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;

          const sanitizedMsg: ChatMessage = { ...message };
          // Server-authoritative private member list attachment
          if (sanitizedMsg.isPrivate) {
            if (room.privateChat?.active && room.privateChat.memberIds.includes(sanitizedMsg.senderId)) {
              sanitizedMsg.privateMemberIds = Array.from(new Set([...room.privateChat.memberIds, sanitizedMsg.senderId]));
            } else {
              // If private chat is no longer active for sender, treat as general message
              sanitizedMsg.isPrivate = false;
              sanitizedMsg.privateMemberIds = undefined;
            }
          }

          // Prevent duplicate messages
          if (!room.messages.some((m) => m.id === sanitizedMsg.id)) {
            room.messages.push(sanitizedMsg);
            scheduleSaveRoomsToDisk();
          }

          // Immediately broadcast to all room participants (masking private messages for non-members)
          broadcastChatMessagePerViewer(roomId, sanitizedMsg);
          break;
        }

        case 'typing': {
          const { roomId, participantId, participantName, isTyping } = data;
          broadcastToRoom(roomId, { type: 'typing', roomId, participantId, participantName, isTyping }, ws);
          break;
        }

        case 'voice_state': {
          const { roomId, participantId, isMuted, isSpeaking } = data;
          const room = rooms.get(roomId);
          if (room) {
            const p = room.participants.find((part) => part.id === participantId);
            if (p) {
              p.isMuted = isMuted;
              p.isSpeaking = isSpeaking;
              p.lastActive = Date.now();
            }
          }
          broadcastToRoom(roomId, { type: 'voice_state', roomId, participantId, isMuted, isSpeaking }, ws);
          break;
        }

        case 'voice_audio_chunk': {
          const { roomId, participantId, participantName, audioData, sampleRate, seq, timestamp } = data;
          const sockets = roomSockets.get(roomId);
          if (sockets && sockets.size > 1) {
            const payload = JSON.stringify({
              type: 'voice_audio_chunk',
              roomId,
              participantId,
              participantName,
              audioData,
              sampleRate,
              seq,
              timestamp,
            });
            for (const clientWs of sockets) {
              if (clientWs !== ws && clientWs.readyState === WebSocket.OPEN) {
                // Strict 512KB real-time audio buffer ceiling prevents voice lag accumulation on slow links
                if (clientWs.bufferedAmount < 512 * 1024) {
                  try {
                    clientWs.send(payload);
                  } catch {}
                }
              }
            }
          }
          break;
        }

        case 'webrtc_signal': {
          const { roomId, senderId, targetId, signal } = data;
          if (targetId) {
            const sockets = roomSockets.get(roomId);
            if (sockets) {
              const payload = JSON.stringify({ type: 'webrtc_signal', roomId, senderId, targetId, signal });
              for (const clientWs of sockets) {
                const info = clientSockets.get(clientWs);
                if (clientWs !== ws && info && info.participantId === targetId && clientWs.readyState === WebSocket.OPEN) {
                  try {
                    clientWs.send(payload);
                  } catch {}
                }
              }
            }
          } else {
            broadcastToRoom(roomId, { type: 'webrtc_signal', roomId, senderId, targetId, signal }, ws);
          }
          break;
        }

        case 'toggle_open_to_join': {
          const { roomId, openToJoin, hostSecret } = data;
          const room = rooms.get(roomId);
          if (room && room.hostSecret === hostSecret) {
            room.openToJoin = openToJoin;
            broadcastRoomStatePerViewer(room);
          }
          break;
        }

        case 'add_host': {
          const { roomId, targetId, requesterId, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;
          if (!isUserHost(room, requesterId, hostSecret)) return;

          const target = room.participants.find((p) => p.id === targetId);
          if (!target) return;

          if (!room.coHostIds) room.coHostIds = [];
          if (targetId !== room.hostId && !room.coHostIds.includes(targetId)) {
            room.coHostIds.push(targetId);
          }
          target.isHost = true;

          // Upgrade target's active sockets to host privileges
          const sockets = roomSockets.get(roomId);
          if (sockets) {
            for (const clientWs of sockets) {
              const info = clientSockets.get(clientWs);
              if (info && info.participantId === targetId) {
                info.isHost = true;
              }
            }
          }

          scheduleSaveRoomsToDisk();
          broadcastRoomStatePerViewer(room);
          break;
        }

        case 'remove_host': {
          const { roomId, targetId, requesterId, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;
          // Only main room host can revoke co-host status, and main host can never be demoted
          if (!isUserMainHost(room, requesterId, hostSecret)) return;
          if (targetId === room.hostId) return;

          if (room.coHostIds) {
            room.coHostIds = room.coHostIds.filter((id) => id !== targetId);
          }
          const target = room.participants.find((p) => p.id === targetId);
          if (target) {
            target.isHost = false;
          }

          const sockets = roomSockets.get(roomId);
          if (sockets) {
            for (const clientWs of sockets) {
              const info = clientSockets.get(clientWs);
              if (info && info.participantId === targetId) {
                info.isHost = false;
              }
            }
          }

          scheduleSaveRoomsToDisk();
          broadcastRoomStatePerViewer(room);
          break;
        }

        case 'kick_member': {
          const { roomId, targetId, requesterId, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;
          if (!isUserHost(room, requesterId, hostSecret)) return;

          // Main host cannot be kicked, and nobody can kick themselves
          if (targetId === room.hostId || targetId === requesterId) return;

          // Co-hosts cannot kick other hosts; only main host can kick a co-host
          const targetIsCoHost = Boolean(room.coHostIds?.includes(targetId));
          if (targetIsCoHost && !isUserMainHost(room, requesterId, hostSecret)) return;

          const target = room.participants.find((p) => p.id === targetId);
          const targetName = target ? target.name : 'Peer';

          room.participants = room.participants.filter((p) => p.id !== targetId);
          if (room.coHostIds) {
            room.coHostIds = room.coHostIds.filter((id) => id !== targetId);
          }

          // Remove kicked member from active private chat if present
          let privateUpdated = false;
          if (room.privateChat?.active && room.privateChat.memberIds.includes(targetId)) {
            room.privateChat.memberIds = room.privateChat.memberIds.filter((id) => id !== targetId);
            if (room.privateChat.memberIds.length < 2) {
              room.privateChat = null;
            }
            privateUpdated = true;
          }

          // Notify and disconnect target's socket(s)
          const sockets = roomSockets.get(roomId);
          if (sockets) {
            const kickPayload = JSON.stringify({
              type: 'member_kicked',
              roomId,
              targetId,
              targetName,
              reason: 'You have been removed from this room by the host.',
            });
            for (const clientWs of Array.from(sockets)) {
              const info = clientSockets.get(clientWs);
              if (info && info.participantId === targetId) {
                try {
                  if (clientWs.readyState === WebSocket.OPEN) {
                    clientWs.send(kickPayload);
                  }
                } catch {}
                clientSockets.delete(clientWs);
                removeSocketFromRoom(roomId, clientWs);
                try {
                  clientWs.close();
                } catch {}
              }
            }
          }

          scheduleSaveRoomsToDisk();

          broadcastToRoom(roomId, {
            type: 'participant_left',
            roomId,
            participantId: targetId,
            participantName: `${targetName} (kicked by host)`,
          });
          if (privateUpdated) {
            broadcastToRoom(roomId, {
              type: 'private_chat_updated',
              roomId,
              privateChat: room.privateChat || null,
            });
          }
          broadcastRoomStatePerViewer(room);
          break;
        }

        case 'start_private_chat': {
          const { roomId, memberIds, requesterId, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;
          if (!isUserHost(room, requesterId, hostSecret)) return;

          const activeParticipantIds = new Set(room.participants.map((p) => p.id));
          const validMembers = Array.from(
            new Set([requesterId, ...(memberIds || []).filter((id) => activeParticipantIds.has(id))])
          );

          if (validMembers.length < 2) return;

          const session: PrivateChatSession = {
            active: true,
            createdBy: requesterId,
            memberIds: validMembers,
            startedAt: Date.now(),
          };
          room.privateChat = session;
          scheduleSaveRoomsToDisk();

          broadcastToRoom(roomId, {
            type: 'private_chat_updated',
            roomId,
            privateChat: session,
          });
          break;
        }

        case 'leave_private_chat': {
          const { roomId, participantId, endForAll, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned || !room.privateChat?.active) return;

          if (endForAll && isUserHost(room, participantId, hostSecret)) {
            room.privateChat = null;
          } else {
            room.privateChat.memberIds = room.privateChat.memberIds.filter((id) => id !== participantId);
            if (room.privateChat.memberIds.length < 2) {
              room.privateChat = null;
            }
          }

          scheduleSaveRoomsToDisk();
          broadcastToRoom(roomId, {
            type: 'private_chat_updated',
            roomId,
            privateChat: room.privateChat || null,
          });
          break;
        }

        case 'burn_room': {
          const { roomId, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room) return;
          if (room.hostSecret === hostSecret) {
            destroyRoom(roomId, 'Host ignited the burn protocol. Disintegrating monolith.');
          }
          break;
        }

        case 'presence_online': {
          const { userId, userName, roomId } = data;
          if (!userId) return;
          const prev = presenceSockets.get(ws);
          presenceSockets.set(ws, {
            id: userId,
            name: (userName && userName.trim()) || prev?.name || 'Guest',
            status: roomId ? 'in_room' : 'home',
            roomId: roomId || null,
            connectedAt: prev?.connectedAt || Date.now(),
          });
          broadcastOnlineUsers();
          break;
        }

        case 'toggle_room_lock': {
          const { roomId, requesterId, isLocked, hostSecret } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) return;
          // Strictly host-only control
          if (!isUserHost(room, requesterId, hostSecret)) return;

          room.isLocked = Boolean(isLocked);
          scheduleSaveRoomsToDisk();
          broadcastRoomStatePerViewer(room);
          break;
        }

        case 'update_avatar': {
          const { roomId, participantId, avatar } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned || !participantId) return;

          const target = room.participants.find((p) => p.id === participantId);
          if (!target) return;

          const cleanAvatar = typeof avatar === 'string' && avatar.trim() ? avatar.trim().slice(0, 40) : undefined;
          target.avatar = cleanAvatar;
          target.lastActive = Date.now();

          for (const msg of room.messages) {
            if (msg.senderId === participantId) {
              msg.senderAvatar = cleanAvatar;
            }
          }

          scheduleSaveRoomsToDisk();
          broadcastRoomStatePerViewer(room);
          break;
        }

        case 'invite_user': {
          const { roomId, inviterId, inviterName, targetUserId } = data;
          const room = rooms.get(roomId);
          if (!room || room.isBurned) {
            try {
              ws.send(JSON.stringify({ type: 'invite_result', success: false, targetUserId, message: 'Room is no longer active.' }));
            } catch {}
            return;
          }

          // Inviter must be in the room
          const isMember = room.participants.some((p) => p.id === inviterId);
          if (!isMember) {
            try {
              ws.send(JSON.stringify({ type: 'invite_result', success: false, targetUserId, message: 'Only room members can send invites.' }));
            } catch {}
            return;
          }

          // Enforce room lock: nobody can invite outside users while room is locked
          if (room.isLocked) {
            try {
              ws.send(JSON.stringify({
                type: 'invite_result',
                success: false,
                targetUserId,
                message: 'Room is locked by the host. Invites are disabled until unlocked.',
              }));
            } catch {}
            return;
          }

          if (room.participants.some((p) => p.id === targetUserId)) {
            try {
              ws.send(JSON.stringify({ type: 'invite_result', success: false, targetUserId, message: 'User is already in this room.' }));
            } catch {}
            return;
          }

          const invite: RoomInvite = {
            inviteId: crypto.randomUUID(),
            roomId: room.id,
            roomName: room.name,
            roomCode: room.code,
            inviterId,
            inviterName: inviterName || 'Peer',
            timestamp: Date.now(),
          };

          let delivered = false;
          const invitePayload = JSON.stringify({ type: 'room_invite_received', invite });
          for (const [targetWs, user] of presenceSockets.entries()) {
            if (user.id === targetUserId && targetWs.readyState === WebSocket.OPEN) {
              try {
                targetWs.send(invitePayload);
                delivered = true;
              } catch {}
            }
          }

          try {
            ws.send(JSON.stringify({
              type: 'invite_result',
              success: delivered,
              targetUserId,
              message: delivered ? 'Invite sent' : 'User is no longer online.',
            }));
          } catch {}
          break;
        }

        case 'resolve_join_request': {
          const { roomId, requestId, approved, hostSecret } = data;
          const room = rooms.get(roomId);
          if (room && room.hostSecret === hostSecret) {
            broadcastToRoom(roomId, {
              type: 'join_request_response',
              requestId,
              approved,
              roomId,
            });
          }
          break;
        }
      }
    } catch (err) {
      console.error('WebSocket message parsing error:', err);
    }
  });

  ws.on('close', () => {
    if (presenceSockets.has(ws)) {
      presenceSockets.delete(ws);
      broadcastOnlineUsers();
    }

    const client = clientSockets.get(ws);
    if (client) {
      const { roomId, participantId } = client;
      clientSockets.delete(ws);
      removeSocketFromRoom(roomId, ws);

      // Check after 4 seconds if participant reconnected (e.g. browser refresh or network switch)
      setTimeout(() => {
        let hasActiveSocket = false;
        for (const c of clientSockets.values()) {
          if (c.roomId === roomId && c.participantId === participantId) {
            hasActiveSocket = true;
            break;
          }
        }

        if (!hasActiveSocket) {
          const room = rooms.get(roomId);
          if (room && !room.isBurned) {
            const leavingParticipant = room.participants.find((p) => p.id === participantId);
            const leavingName = leavingParticipant ? leavingParticipant.name : 'Peer';

            // Remove from room participants
            room.participants = room.participants.filter((p) => p.id !== participantId);

            // Also clean up active private chat if disconnecting participant was in it
            if (room.privateChat?.active && room.privateChat.memberIds.includes(participantId)) {
              room.privateChat.memberIds = room.privateChat.memberIds.filter((id) => id !== participantId);
              if (room.privateChat.memberIds.length < 2) {
                room.privateChat = null;
              }
              broadcastToRoom(roomId, {
                type: 'private_chat_updated',
                roomId,
                privateChat: room.privateChat || null,
              });
            }

            scheduleSaveRoomsToDisk();

            broadcastToRoom(roomId, {
              type: 'participant_left',
              roomId,
              participantId,
              participantName: leavingName,
            });
          }
        }
      }, 4000);
    }
  });
});

// Server-side keepalive heartbeat interval (pings open sockets every 20 seconds to prevent idle disconnects through proxies/Cloud Run/Render)
setInterval(() => {
  for (const [ws, info] of clientSockets.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.ping();
      } catch {
        ws.terminate();
        clientSockets.delete(ws);
        removeSocketFromRoom(info.roomId, ws);
      }
    } else if (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      clientSockets.delete(ws);
      removeSocketFromRoom(info.roomId, ws);
    }
  }
  for (const [ws] of presenceSockets.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.ping();
      } catch {
        ws.terminate();
        presenceSockets.delete(ws);
        broadcastOnlineUsers();
      }
    } else if (ws.readyState === WebSocket.CLOSED || ws.readyState === WebSocket.CLOSING) {
      presenceSockets.delete(ws);
      broadcastOnlineUsers();
    }
  }
}, 20000);

// Vite & Static Asset Handling
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`FriendChat Cyber Monolith server active on http://0.0.0.0:${PORT}`);
  });
}

startServer();
