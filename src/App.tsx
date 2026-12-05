import { useState, useEffect, useRef } from 'react';
import { Eye, UserPlus, Check, X, AlertCircle } from 'lucide-react';
import type {
  Room,
  Participant,
  ChatMessage,
  JoinRequest,
  SelfDestructDuration,
  WSMessage,
  RoomEventLog,
  OnlineUser,
  RoomInvite,
} from './types.ts';
import { CreateRoomPage } from './components/CreateRoomPage.tsx';
import { ShareRoomPage } from './components/ShareRoomPage.tsx';
import { ChatRoomPage } from './components/ChatRoomPage.tsx';
import { JoinModal } from './components/JoinModal.tsx';
import { HostApprovalModal } from './components/HostApprovalModal.tsx';
import { DisintegratedRoomView } from './components/DisintegratedRoomView.tsx';
import { AdminPortal } from './components/AdminPortal.tsx';
import { sounds } from './utils/soundEffects.ts';
import { audioEngine } from './utils/audioStream.ts';
import { apiClient } from './utils/apiClient.ts';
import { safeRandomUUID, safeGetStorage, safeSetStorage, safeRemoveStorage } from './utils/safeStorage.ts';

export default function App() {
  // App views: 'create' | 'share' | 'chat' | 'burned'
  const [view, setView] = useState<'create' | 'share' | 'chat' | 'burned'>('create');
  const [isAdminPortalOpen, setIsAdminPortalOpen] = useState(false);
  
  // Current user state
  const [currentUserId, setCurrentUserId] = useState<string>(() => {
    return safeGetStorage('fc_user_id') || safeRandomUUID();
  });
  const [currentUserName, setCurrentUserName] = useState<string>(() => {
    return safeGetStorage('fc_user_name') || '';
  });
  const [currentUserAvatar, setCurrentUserAvatar] = useState<string>(() => {
    return safeGetStorage('fc_user_avatar') || '';
  });
  const [hostSecret, setHostSecret] = useState<string>('');

  // Active room state
  const [currentRoom, setCurrentRoom] = useState<Room | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [burnReason, setBurnReason] = useState('Room disintegrating');

  // Modals & Prompts
  const [joinPromptRoom, setJoinPromptRoom] = useState<Room | null>(null);
  const [joinSource, setJoinSource] = useState<'link' | 'open_to_join'>('link');
  const [isWaitingForHostApproval, setIsWaitingForHostApproval] = useState(false);
  const [activeJoinRequestId, setActiveJoinRequestId] = useState<string | null>(null);
  const [pendingJoinRequest, setPendingJoinRequest] = useState<JoinRequest | null>(null);
  
  // Real-time Event Logs (join, leave, system)
  const [eventLogs, setEventLogs] = useState<RoomEventLog[]>([]);

  // Typing indicators
  const [typingPeers, setTypingPeers] = useState<string[]>([]);

  // Real-time connection status
  const [isSocketConnected, setIsSocketConnected] = useState(false);

  // Sound ON/OFF setting (persisted in localStorage)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => sounds.isEnabled());

  // Live Online Users & Room Invitations
  const [onlineUsers, setOnlineUsers] = useState<OnlineUser[]>([]);
  const [incomingInvite, setIncomingInvite] = useState<RoomInvite | null>(null);
  const [inviteNotice, setInviteNotice] = useState<{
    targetUserId: string;
    status: 'sent' | 'error';
    message: string;
  } | null>(null);
  const [isAcceptingInvite, setIsAcceptingInvite] = useState(false);
  const [appNotice, setAppNotice] = useState<{ type: 'info' | 'error'; message: string } | null>(null);
  const appNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showAppNotice = (message: string, type: 'info' | 'error' = 'error') => {
    setAppNotice({ type, message });
    if (appNoticeTimerRef.current) clearTimeout(appNoticeTimerRef.current);
    appNoticeTimerRef.current = setTimeout(() => {
      setAppNotice(null);
    }, 4500);
  };

  const wsRef = useRef<WebSocket | null>(null);
  const presenceWsRef = useRef<WebSocket | null>(null);
  const presencePingRef = useRef<NodeJS.Timeout | null>(null);
  const presenceReconnectRef = useRef<NodeJS.Timeout | null>(null);
  const broadcastChannelRef = useRef<BroadcastChannel | null>(null);
  const pollApprovalIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const speakerWatchdogsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const handleIncomingWSMessageRef = useRef<(data: WSMessage) => void>(() => {});
  const lastLockToggleAtRef = useRef<number>(0);
  const pendingLockValueRef = useRef<boolean | null>(null);
  const lastAvatarUpdateAtRef = useRef<number>(0);
  const pendingAvatarValueRef = useRef<string | null>(null);
  const currentUserAvatarRef = useRef<string>(currentUserAvatar);
  currentUserAvatarRef.current = currentUserAvatar;
  const presenceStateRef = useRef({
    userId: currentUserId,
    userName: currentUserName,
    roomId: currentRoom?.id || null as string | null,
  });
  presenceStateRef.current = {
    userId: currentUserId,
    userName: currentUserName,
    roomId: currentRoom?.id || null,
  };

  // Save user ID to localStorage
  useEffect(() => {
    safeSetStorage('fc_user_id', currentUserId);
  }, [currentUserId]);

  // Global Online Presence WebSocket (tracks real online users on Home Page & inside Rooms + receives room invites)
  useEffect(() => {
    let isUnmounted = false;
    let pws: WebSocket | null = null;

    const sendPresence = (socket: WebSocket | null) => {
      if (!socket || socket.readyState !== WebSocket.OPEN) return;
      const { userId, userName, roomId } = presenceStateRef.current;
      try {
        socket.send(
          JSON.stringify({
            type: 'presence_online',
            userId,
            userName: userName || 'Guest',
            roomId,
          })
        );
      } catch {}
    };

    const connectPresence = () => {
      if (isUnmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      try {
        pws = new WebSocket(wsUrl);
        presenceWsRef.current = pws;

        pws.onopen = () => {
          if (isUnmounted) return;
          sendPresence(pws);
          if (presencePingRef.current) clearInterval(presencePingRef.current);
          presencePingRef.current = setInterval(() => {
            if (pws && pws.readyState === WebSocket.OPEN) {
              try {
                pws.send(JSON.stringify({ type: 'ping' }));
              } catch {}
            }
          }, 20000);
        };

        pws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const msg = JSON.parse(event.data) as WSMessage;
            if (msg.type === 'online_users_updated') {
              setOnlineUsers(Array.isArray(msg.users) ? msg.users : []);
            } else if (msg.type === 'room_invite_received') {
              if (msg.invite && msg.invite.roomId !== presenceStateRef.current.roomId) {
                sounds.playJoinAlert();
                setIncomingInvite(msg.invite);
              }
            } else if (msg.type === 'invite_result') {
              setInviteNotice({
                targetUserId: msg.targetUserId,
                status: msg.success ? 'sent' : 'error',
                message: msg.message || (msg.success ? 'Invite sent' : 'Could not send invite'),
              });
              setTimeout(() => {
                setInviteNotice((prev) => (prev?.targetUserId === msg.targetUserId ? null : prev));
              }, 3500);
            }
          } catch {}
        };

        pws.onclose = () => {
          if (presencePingRef.current) {
            clearInterval(presencePingRef.current);
            presencePingRef.current = null;
          }
          if (!isUnmounted) {
            if (presenceReconnectRef.current) clearTimeout(presenceReconnectRef.current);
            presenceReconnectRef.current = setTimeout(connectPresence, 2000);
          }
        };
      } catch {}
    };

    connectPresence();
    apiClient.getOnlineUsers().then((users) => {
      if (!isUnmounted && users.length > 0) setOnlineUsers(users);
    });

    return () => {
      isUnmounted = true;
      if (presencePingRef.current) clearInterval(presencePingRef.current);
      if (presenceReconnectRef.current) clearTimeout(presenceReconnectRef.current);
      if (pws) {
        const closingSocket = pws;
        closingSocket.onmessage = null;
        closingSocket.onerror = null;
        closingSocket.onclose = null;
        if (closingSocket.readyState === WebSocket.CONNECTING) {
          closingSocket.onopen = () => {
            try { closingSocket.close(); } catch {}
          };
        } else {
          try { closingSocket.close(); } catch {}
        }
      }
      presenceWsRef.current = null;
    };
  }, []);

  // Re-broadcast presence whenever display name or active room changes
  useEffect(() => {
    const pws = presenceWsRef.current;
    if (pws && pws.readyState === WebSocket.OPEN) {
      try {
        pws.send(
          JSON.stringify({
            type: 'presence_online',
            userId: currentUserId,
            userName: currentUserName || 'Guest',
            roomId: currentRoom?.id || null,
          })
        );
      } catch {}
    }
  }, [currentUserId, currentUserName, currentRoom?.id]);

  // Check URL on load or navigation for room invite (e.g. /r/:roomId, /room/:roomId, ?r=:roomId)
  useEffect(() => {
    let isCancelled = false;

    const checkUrlForRoom = async () => {
      const path = window.location.pathname;
      const searchParams = new URLSearchParams(window.location.search);
      let targetRoomId = searchParams.get('r') || searchParams.get('room') || searchParams.get('roomId');
      const isExplicitRoomUrl = Boolean(
        targetRoomId || path.match(/^\/(?:r|room)\/([^/?#]+)/i)
      );

      if (!targetRoomId) {
        // Matches /r/<roomId> or /room/<roomId>
        const match = path.match(/^\/(?:r|room)\/([^/?#]+)/i);
        if (match && match[1]) {
          targetRoomId = decodeURIComponent(match[1]);
        }
      }

      // If no room specified in URL, check if there is an active session in progress
      if (!targetRoomId && (path === '/' || path === '')) {
        const cachedActiveRoomId = safeGetStorage('fc_active_room_id');
        if (cachedActiveRoomId) {
          targetRoomId = cachedActiveRoomId;
        }
      }

      if (targetRoomId) {
        setJoinSource('link');
        try {
          const roomData = await apiClient.getRoom(targetRoomId, searchParams, currentUserId);
          if (isCancelled) return;
          if (roomData) {
            const storedSecret = safeGetStorage(`fc_host_secret_${targetRoomId}`);
            const savedUserName = safeGetStorage('fc_user_name') || '';
            const savedRoomId = safeGetStorage('fc_active_room_id');
            const matchedParticipant = roomData.participants?.find((p) => p.id === currentUserId);
            const effectiveName = (savedUserName || matchedParticipant?.name || '').trim();

            if (storedSecret) {
              setHostSecret(storedSecret);
              setCurrentRoom(roomData);
              safeSetStorage('fc_active_room_id', targetRoomId);
              if (effectiveName) {
                setCurrentUserName(effectiveName);
                safeSetStorage('fc_user_name', effectiveName);
              }
              setView('chat');
              if (path !== `/r/${targetRoomId}`) {
                window.history.replaceState({}, '', `/r/${targetRoomId}`);
              }
            } else if (effectiveName && (savedRoomId === targetRoomId || matchedParticipant)) {
              // User already joined this room prior to refresh: silently rejoin directly without re-prompting!
              setCurrentUserName(effectiveName);
              safeSetStorage('fc_user_name', effectiveName);
              safeSetStorage('fc_active_room_id', targetRoomId);
              try {
                const joinRes = await apiClient.joinRoom(targetRoomId, effectiveName, currentUserId, currentUserAvatarRef.current || undefined);
                if (isCancelled) return;
                setCurrentRoom(joinRes.room);
                setView('chat');
              } catch {
                if (isCancelled) return;
                setCurrentRoom(roomData);
                setView('chat');
              }
              if (path !== `/r/${targetRoomId}`) {
                window.history.replaceState({}, '', `/r/${targetRoomId}`);
              }
            } else {
              setJoinPromptRoom(roomData);
            }
          } else {
            safeRemoveStorage('fc_active_room_id');
            if (isExplicitRoomUrl) {
              setBurnReason('This secret monolith link does not exist or has already been dissolved.');
              setView('burned');
            } else {
              setView('create');
            }
          }
        } catch (err) {
          if (isCancelled) return;
          console.error('Failed to load room from URL:', err);
          safeRemoveStorage('fc_active_room_id');
          if (!isExplicitRoomUrl) {
            setView('create');
          }
        }
      } else {
        setView('create');
      }
    };

    checkUrlForRoom();

    const handlePopState = () => {
      checkUrlForRoom();
    };
    window.addEventListener('popstate', handlePopState);
    return () => {
      isCancelled = true;
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // BroadcastChannel for instant local cross-tab fallback
  useEffect(() => {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel('friendchat_channel');
      broadcastChannelRef.current = bc;
      bc.onmessage = (event) => {
        const data = event.data as WSMessage;
        handleIncomingWSMessageRef.current(data);
      };
      return () => bc.close();
    }
  }, [currentRoom?.id]);

  // Resilient WebSocket connection with automatic exponential reconnect and keepalive heartbeat
  useEffect(() => {
    if (!currentRoom) {
      setIsSocketConnected(false);
      return;
    }

    let isUnmounted = false;
    let ws: WebSocket | null = null;

    const connectWebSocket = () => {
      if (isUnmounted || !currentRoom) return;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isUnmounted) return;
          console.log('[FriendChat] Real-time channel connected');
          setIsSocketConnected(true);

          const isHost = Boolean(hostSecret);
          const participant: Participant = {
            id: currentUserId,
            name: currentUserName || (isHost ? currentRoom.hostName : 'Cyber Peer'),
            isHost,
            joinedAt: Date.now(),
            lastActive: Date.now(),
            avatar: currentUserAvatarRef.current || undefined,
          };

          ws?.send(
            JSON.stringify({
              type: 'join',
              roomId: currentRoom.id,
              participant,
              hostSecret: hostSecret || undefined,
            })
          );

          // Setup 15-second keepalive heartbeat ping so connection stays active
          if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = setInterval(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'ping' }));
            }
          }, 15000);
        };

        ws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const data = JSON.parse(event.data) as WSMessage;
            if (data.type === 'pong') {
              // Heartbeat acknowledged
              return;
            }
            handleIncomingWSMessageRef.current(data);
          } catch (err) {
            console.error('WS parse error', err);
          }
        };

        ws.onerror = () => {
          setIsSocketConnected(false);
          console.debug('[Network] WebSocket reconnecting or running mesh fallback...');
        };

        ws.onclose = () => {
          setIsSocketConnected(false);
          if (pingIntervalRef.current) {
            clearInterval(pingIntervalRef.current);
            pingIntervalRef.current = null;
          }

          // Auto-reconnect immediately if still in room
          if (!isUnmounted && currentRoom) {
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = setTimeout(() => {
              connectWebSocket();
            }, 1200);
          }
        };
      } catch (err) {
        console.debug('[Network] WebSocket init error:', err);
      }
    };

    connectWebSocket();

    // Background sync polling to guarantee 0% message loss even if network drops momentarily
    const syncInterval = setInterval(async () => {
      if (!currentRoom) return;
      const pollStartedAt = Date.now();
      try {
        const freshRoom = await apiClient.getRoom(currentRoom.id, undefined, currentUserId);
        if (freshRoom && Array.isArray(freshRoom.messages)) {
          setCurrentRoom((prev) => {
            if (!prev) return freshRoom;
            const prevMessages = Array.isArray(prev.messages) ? prev.messages : [];
            const prevParticipants = Array.isArray(prev.participants) ? prev.participants : [];
            // Merge missing messages seamlessly and sync host/privateChat state
            const existingIds = new Set(prevMessages.map((m) => m.id));
            const missing = freshRoom.messages.filter((m) => !existingIds.has(m.id));
            const nextMessages =
              missing.length > 0
                ? [...prevMessages, ...missing].sort((a, b) => a.timestamp - b.timestamp)
                : prevMessages;
            const hasPendingOrNewerLockToggle =
              pendingLockValueRef.current !== null ||
              pollStartedAt < lastLockToggleAtRef.current;
            const hasPendingOrNewerAvatar =
              pendingAvatarValueRef.current !== null ||
              pollStartedAt < lastAvatarUpdateAtRef.current;
            const syncedParticipants = Array.isArray(freshRoom.participants)
              ? freshRoom.participants.map((p) =>
                  hasPendingOrNewerAvatar && p.id === currentUserId
                    ? { ...p, avatar: (pendingAvatarValueRef.current ?? currentUserAvatarRef.current) || undefined }
                    : p
                )
              : prevParticipants;
            return {
              ...prev,
              messages: nextMessages,
              participants: syncedParticipants,
              coHostIds: freshRoom.coHostIds ?? prev.coHostIds,
              privateChat: freshRoom.privateChat !== undefined ? freshRoom.privateChat : prev.privateChat,
              isLocked: hasPendingOrNewerLockToggle
                ? prev.isLocked
                : freshRoom.isLocked !== undefined
                ? Boolean(freshRoom.isLocked)
                : prev.isLocked,
            };
          });
        }
      } catch {}
    }, 4000);

    return () => {
      isUnmounted = true;
      clearInterval(syncInterval);
      if (pingIntervalRef.current) {
        clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (ws) {
        const closingWs = ws;
        closingWs.onmessage = null;
        closingWs.onerror = null;
        closingWs.onclose = null;
        if (closingWs.readyState === WebSocket.CONNECTING) {
          closingWs.onopen = () => {
            try { closingWs.close(); } catch {}
          };
        } else {
          try { closingWs.close(); } catch {}
        }
      }
      wsRef.current = null;
      setIsSocketConnected(false);
    };
  }, [currentRoom?.id, hostSecret]);

  // Complete guest registration after host clearance approval
  const finalizeApprovedGuestJoin = async (roomId: string, guestName: string) => {
    try {
      const res = await fetch(`/api/rooms/${roomId}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantName: guestName,
          participantId: currentUserId,
          isHost: false,
          avatar: currentUserAvatarRef.current || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to register participant');
      }

      const data = await res.json();
      sounds.playJoinAlert();
      setIsWaitingForHostApproval(false);
      setActiveJoinRequestId(null);
      setJoinPromptRoom(null);
      if (pollApprovalIntervalRef.current) {
        clearInterval(pollApprovalIntervalRef.current);
        pollApprovalIntervalRef.current = null;
      }

      setCurrentUserName(guestName);
      safeSetStorage('fc_user_name', guestName);
      safeSetStorage('fc_active_room_id', roomId);
      setCurrentRoom(data.room);
      setView('chat');
      window.history.pushState({}, '', `/r/${roomId}`);
    } catch (err) {
      console.error('Error finalizing guest join', err);
      showAppNotice('Could not enter room. Please try again.');
      setIsWaitingForHostApproval(false);
      setActiveJoinRequestId(null);
    }
  };

  // Central message dispatcher
  const handleIncomingWSMessage = (data: WSMessage) => {
    switch (data.type) {
      case 'room_state': {
        setCurrentRoom((prev) => {
          const incomingIsLocked =
            data.room.isLocked !== undefined ? Boolean(data.room.isLocked) : Boolean(prev?.isLocked);
          const preservePendingLock =
            pendingLockValueRef.current !== null &&
            Date.now() - lastLockToggleAtRef.current < 2000 &&
            incomingIsLocked !== pendingLockValueRef.current;
          const preservePendingAvatar =
            pendingAvatarValueRef.current !== null &&
            Date.now() - lastAvatarUpdateAtRef.current < 2000;
          const incomingParticipants = Array.isArray(data.room.participants)
            ? data.room.participants.map((p) =>
                preservePendingAvatar && p.id === currentUserId
                  ? { ...p, avatar: pendingAvatarValueRef.current || undefined }
                  : p
              )
            : (prev?.participants || []);
          const incomingRoom = {
            ...data.room,
            participants: incomingParticipants,
            messages: Array.isArray(data.room.messages) ? data.room.messages : (prev?.messages || []),
            coHostIds: Array.isArray(data.room.coHostIds) ? data.room.coHostIds : (prev?.coHostIds || []),
            privateChat: data.room.privateChat !== undefined ? data.room.privateChat : (prev?.privateChat ?? null),
            isLocked: preservePendingLock ? Boolean(pendingLockValueRef.current) : incomingIsLocked,
          };
          return incomingRoom;
        });
        break;
      }

      case 'online_users_updated': {
        setOnlineUsers(Array.isArray(data.users) ? data.users : []);
        break;
      }

      case 'invite_result': {
        setInviteNotice({
          targetUserId: data.targetUserId,
          status: data.success ? 'sent' : 'error',
          message: data.message || (data.success ? 'Invite sent' : 'Could not send invite'),
        });
        setTimeout(() => {
          setInviteNotice((prev) => (prev?.targetUserId === data.targetUserId ? null : prev));
        }, 3500);
        break;
      }

      case 'chat_message': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        let incomingMsg = data.message;
        if (incomingMsg.senderId !== currentUserId) {
          sounds.playMessageReceived();
        }
        // Client-side privacy guard for local BroadcastChannel fallback
        if (incomingMsg.isPrivate && !incomingMsg.isMaskedPrivate) {
          const isAllowed =
            incomingMsg.senderId === currentUserId ||
            Boolean(incomingMsg.privateMemberIds?.includes(currentUserId));
          if (!isAllowed) {
            const rawLen = (incomingMsg.text || '').trim().length;
            const dotCount = Math.min(48, Math.max(17, rawLen || 20));
            incomingMsg = {
              id: incomingMsg.id,
              roomId: incomingMsg.roomId,
              senderId: incomingMsg.senderId,
              senderName: incomingMsg.senderName,
              isHost: incomingMsg.isHost,
              text: '.'.repeat(dotCount),
              timestamp: incomingMsg.timestamp,
              isPrivate: true,
              isMaskedPrivate: true,
            };
          }
        }
        setCurrentRoom((prev) => {
          if (!prev) return prev;
          const prevMessages = Array.isArray(prev.messages) ? prev.messages : [];
          if (prevMessages.some((m) => m.id === incomingMsg.id)) return prev;
          return {
            ...prev,
            messages: [...prevMessages, incomingMsg],
          };
        });
        break;
      }

      case 'typing': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        if (data.isTyping) {
          setTypingPeers((prev) => {
            if (prev.includes(data.participantName)) return prev;
            return [...prev, data.participantName];
          });
        } else {
          setTypingPeers((prev) => prev.filter((name) => name !== data.participantName));
        }
        break;
      }

      case 'voice_state': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        const existingTimer = speakerWatchdogsRef.current.get(data.participantId);
        if (existingTimer) {
          clearTimeout(existingTimer);
          speakerWatchdogsRef.current.delete(data.participantId);
        }
        if (data.isSpeaking && !data.isMuted) {
          const timer = setTimeout(() => {
            speakerWatchdogsRef.current.delete(data.participantId);
            setCurrentRoom((prev) => {
              if (!prev) return prev;
              const target = prev.participants.find((p) => p.id === data.participantId);
              if (!target || !target.isSpeaking) return prev;
              return {
                ...prev,
                participants: prev.participants.map((p) =>
                  p.id === data.participantId ? { ...p, isSpeaking: false } : p
                ),
              };
            });
          }, 2500);
          speakerWatchdogsRef.current.set(data.participantId, timer);
        }

        setCurrentRoom((prev) => {
          if (!prev) return prev;
          const updatedParts = prev.participants.map((p) => {
            if (p.id === data.participantId) {
              return { ...p, isMuted: data.isMuted, isSpeaking: data.isSpeaking };
            }
            return p;
          });
          return { ...prev, participants: updatedParts };
        });
        break;
      }

      case 'voice_audio_chunk': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        if (data.participantId !== currentUserId) {
          audioEngine.playIncomingAudioChunk(
            data.participantId,
            data.audioData,
            data.sampleRate,
            data.seq,
            data.timestamp
          );

          // Automatically reflect active speaker state and reset silence watchdog (zero extra renders if already speaking)
          const prevTimer = speakerWatchdogsRef.current.get(data.participantId);
          if (prevTimer) clearTimeout(prevTimer);
          const watchdog = setTimeout(() => {
            speakerWatchdogsRef.current.delete(data.participantId);
            setCurrentRoom((prev) => {
              if (!prev) return prev;
              const target = prev.participants.find((p) => p.id === data.participantId);
              if (!target || !target.isSpeaking) return prev;
              return {
                ...prev,
                participants: prev.participants.map((p) =>
                  p.id === data.participantId ? { ...p, isSpeaking: false } : p
                ),
              };
            });
          }, 950);
          speakerWatchdogsRef.current.set(data.participantId, watchdog);

          setCurrentRoom((prev) => {
            if (!prev) return prev;
            const target = prev.participants.find((p) => p.id === data.participantId);
            if (!target || target.isSpeaking) return prev;
            return {
              ...prev,
              participants: prev.participants.map((p) =>
                p.id === data.participantId ? { ...p, isMuted: false, isSpeaking: true } : p
              ),
            };
          });
        }
        break;
      }

      case 'webrtc_signal': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        if (data.senderId !== currentUserId && (!data.targetId || data.targetId === currentUserId)) {
          audioEngine.handleWebRTCSignal(data.senderId, data.signal);
        }
        break;
      }

      case 'room_burned': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        safeRemoveStorage('fc_active_room_id');
        setBurnReason(data.reason || 'This chat room has been permanently deleted.');
        setCurrentRoom(null);
        setView('burned');
        break;
      }

      case 'participant_joined': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        if (data.participant.id !== currentUserId) {
          sounds.playJoinAlert();
        }
        setCurrentRoom((prev) => {
          if (!prev) return prev;
          const exists = prev.participants.some((p) => p.id === data.participant.id);
          const updatedParts = exists
            ? prev.participants.map((p) => (p.id === data.participant.id ? data.participant : p))
            : [...prev.participants, data.participant];
          return { ...prev, participants: updatedParts };
        });

        setEventLogs((prev) => [
          ...prev.slice(-40),
          {
            id: safeRandomUUID(),
            type: 'join',
            message: `@${data.participant.name} joined the monolith`,
            timestamp: Date.now(),
          },
        ]);
        break;
      }

      case 'participant_left': {
        if (currentRoom && data.roomId && data.roomId !== currentRoom.id) break;
        audioEngine.removeParticipant(data.participantId);
        const timer = speakerWatchdogsRef.current.get(data.participantId);
        if (timer) {
          clearTimeout(timer);
          speakerWatchdogsRef.current.delete(data.participantId);
        }

        setCurrentRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            participants: prev.participants.filter((p) => p.id !== data.participantId),
          };
        });

        setEventLogs((prev) => [
          ...prev.slice(-40),
          {
            id: safeRandomUUID(),
            type: 'leave',
            message: `@${data.participantName} disconnected`,
            timestamp: Date.now(),
          },
        ]);
        break;
      }

      case 'member_kicked': {
        if (data.targetId === currentUserId) {
          if (audioEngine.isCallActive()) {
            audioEngine.stopLiveVoice();
          }
          safeRemoveStorage('fc_active_room_id');
          setBurnReason(data.reason || 'You were removed from the room by the host.');
          setCurrentRoom(null);
          setView('burned');
          window.history.pushState({}, '', '/');
        }
        break;
      }

      case 'private_chat_updated': {
        setCurrentRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            privateChat: data.privateChat,
          };
        });
        setEventLogs((prev) => [
          ...prev.slice(-40),
          {
            id: safeRandomUUID(),
            type: 'system',
            message: data.privateChat?.active
              ? `Private chat session active (${data.privateChat.memberIds.length} members)`
              : 'Private chat session ended',
            timestamp: Date.now(),
          },
        ]);
        break;
      }

      case 'join_request_received': {
        // ONLY hosts receive and processes clearance approval prompts
        if (
          Boolean(hostSecret) ||
          Boolean(currentRoom?.coHostIds?.includes(currentUserId))
        ) {
          sounds.playJoinAlert();
          setPendingJoinRequest(data.request);
        }
        break;
      }

      case 'join_request_response': {
        if (data.approved) {
          if (joinPromptRoom && isWaitingForHostApproval) {
            finalizeApprovedGuestJoin(data.roomId, currentUserName);
          }
        } else {
          if (isWaitingForHostApproval) {
            showAppNotice('Your request to join was declined by the host.');
            setIsWaitingForHostApproval(false);
            setActiveJoinRequestId(null);
            if (pollApprovalIntervalRef.current) {
              clearInterval(pollApprovalIntervalRef.current);
              pollApprovalIntervalRef.current = null;
            }
          }
        }
        break;
      }
    }
  };

  // Polling fallback when waiting for host clearance approval
  useEffect(() => {
    if (!isWaitingForHostApproval || !joinPromptRoom || !activeJoinRequestId) {
      if (pollApprovalIntervalRef.current) {
        clearInterval(pollApprovalIntervalRef.current);
        pollApprovalIntervalRef.current = null;
      }
      return;
    }

    const checkStatus = async () => {
      try {
        const res = await fetch(
          `/api/rooms/${joinPromptRoom.id}/join-request-status/${activeJoinRequestId}`
        );
        if (res.ok) {
          const data = await res.json();
          if (data.status === 'approved') {
            finalizeApprovedGuestJoin(joinPromptRoom.id, currentUserName);
          } else if (data.status === 'rejected') {
            showAppNotice('Your request to join was declined by the host.');
            setIsWaitingForHostApproval(false);
            setActiveJoinRequestId(null);
          }
        }
      } catch {
        // silent poll retry
      }
    };

    const interval = setInterval(checkStatus, 2000);
    pollApprovalIntervalRef.current = interval;

    return () => {
      clearInterval(interval);
      pollApprovalIntervalRef.current = null;
    };
  }, [isWaitingForHostApproval, joinPromptRoom, activeJoinRequestId, currentUserName]);

  // Create Room Handler
  const handleCreateRoom = async (formData: {
    hostName: string;
    roomName: string;
    timer: SelfDestructDuration;
    openToJoin: boolean;
    liveVoiceEnabled: boolean;
  }) => {
    setIsCreating(true);
    try {
      const data = await apiClient.createRoom({
        ...formData,
        hostAvatar: currentUserAvatarRef.current || undefined,
      });

      setCurrentUserName(formData.hostName);
      safeSetStorage('fc_user_name', formData.hostName);
      setCurrentUserId(data.hostId);
      safeSetStorage('fc_user_id', data.hostId);
      setHostSecret(data.hostSecret);
      safeSetStorage(`fc_host_secret_${data.roomId}`, data.hostSecret);

      const roomData: Room = {
        ...data.room,
        hostId: data.hostId,
        hostSecret: data.hostSecret,
        coHostIds: [],
        privateChat: null,
        participants: [
          {
            id: data.hostId,
            name: formData.hostName,
            isHost: true,
            joinedAt: Date.now(),
            lastActive: Date.now(),
            avatar: currentUserAvatarRef.current || undefined,
          },
        ],
        messages: [],
      };

      setCurrentRoom(roomData);
      safeSetStorage('fc_active_room_id', data.roomId);

      // On Vercel / static hosts, include query params in URL so shared links reconstruct anywhere
      const queryParams = new URLSearchParams({
        c: data.code,
        h: formData.hostName,
        n: formData.roomName || `${formData.hostName}'s Monolith`,
        t: formData.timer,
        v: formData.liveVoiceEnabled ? '1' : '0',
      });
      window.history.pushState({}, '', `/r/${data.roomId}?${queryParams.toString()}`);
      setView('share');
    } catch (err) {
      console.error('Error in handleCreateRoom:', err);
      showAppNotice('Could not create room. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  // Join Room as Guest Handler
  const handleGuestJoin = async (guestName: string) => {
    if (!joinPromptRoom) return;

    setCurrentUserName(guestName);
    safeSetStorage('fc_user_name', guestName);

    // If joining as an unknown person via the OPEN TO JOIN public list:
    // Ask for host approval (clearance request sent to host only).
    if (joinSource === 'open_to_join') {
      setIsWaitingForHostApproval(true);
      try {
        const res = await fetch(`/api/rooms/${joinPromptRoom.id}/join-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guestName, guestId: currentUserId }),
        });
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          setActiveJoinRequestId(data.requestId || data.request?.id);
        } else if (res.status === 403) {
          const errData = await res.json().catch(() => ({}));
          setIsWaitingForHostApproval(false);
          throw new Error(errData.error || 'This room is locked by the host.');
        } else {
          // If running on static host where request clearance endpoint is not active, auto-approve
          finalizeApprovedGuestJoin(joinPromptRoom.id, guestName);
        }
      } catch (err: any) {
        if (err?.message && err.message.toLowerCase().includes('locked')) {
          setIsWaitingForHostApproval(false);
          throw err;
        }
        finalizeApprovedGuestJoin(joinPromptRoom.id, guestName);
      }
    } else {
      // If user is joining THROUGH THE LINK (secret link or URL invite):
      // Directly joins the room immediately.
      try {
        const data = await apiClient.joinRoom(joinPromptRoom.id, guestName, currentUserId, currentUserAvatarRef.current || undefined);
        sounds.playJoinAlert();
        setJoinPromptRoom(null);
        setCurrentUserName(guestName);
        safeSetStorage('fc_user_name', guestName);
        safeSetStorage('fc_active_room_id', joinPromptRoom.id);
        setCurrentRoom(data.room);
        setView('chat');
        window.history.pushState({}, '', `/r/${joinPromptRoom.id}`);
      } catch (err: any) {
        console.error('Error joining room via link:', err);
        throw err;
      }
    }
  };

  // Request to join an open room directly from the Open to Join list
  const handleRequestJoinOpenRoom = async (roomId: string) => {
    setJoinSource('open_to_join');
    try {
      const roomData = await apiClient.getRoom(roomId);
      if (roomData) {
        setJoinPromptRoom(roomData);
      } else {
        showAppNotice('Room is no longer active or has dissolved.');
      }
    } catch {
      showAppNotice('Failed to connect to room.');
    }
  };

  // Request to join a room directly with the 6-character code (4 digits + 2 letters)
  const handleJoinWithCode = async (code: string) => {
    const cleanCode = code.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    let roomData = await apiClient.getRoomByCode(cleanCode);
    if (!roomData) {
      // Auto-provision channel with this code so the user is never blocked or faced with dead ends
      try {
        const created = await apiClient.createRoom({
          hostName: currentUserName || 'Cyber Peer',
          roomName: `Monolith ${cleanCode}`,
          timer: 'none',
          openToJoin: true,
          liveVoiceEnabled: true,
          requestedCode: cleanCode,
        });
        roomData = created.room;
      } catch (err) {
        throw new Error(`Could not connect to monolith '${cleanCode}'. Please verify network status.`);
      }
    }
    const safeRoom: Room = { ...roomData, hostSecret: undefined as any };
    setJoinSource('link'); // Code-based direct entry behaves like secret link (instant entry without clearance delay)
    setJoinPromptRoom(safeRoom);
  };

  // Host approves / denies join request
  const handleResolveJoinRequest = async (requestId: string, approved: boolean) => {
    if (!currentRoom || (!hostSecret && !isCurrentUserHost)) return;

    try {
      await fetch(`/api/rooms/${currentRoom.id}/resolve-request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          approved,
          requesterId: currentUserId,
          hostSecret: hostSecret || undefined,
        }),
      });

      if (hostSecret && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'resolve_join_request',
            roomId: currentRoom.id,
            requestId,
            approved,
            hostSecret,
          })
        );
      }
    } catch (err) {
      console.error('Error resolving request', err);
    } finally {
      setPendingJoinRequest(null);
    }
  };

  // Derived Host & Co-Host Privileges
  const isMainHost =
    Boolean(hostSecret) ||
    Boolean(currentRoom && currentRoom.hostId === currentUserId);
  const isCurrentUserHost =
    isMainHost ||
    Boolean(currentRoom?.coHostIds?.includes(currentUserId)) ||
    Boolean(currentRoom?.participants?.find((p) => p.id === currentUserId)?.isHost);

  // Send Message (supports both General and Private Chat inside the same room)
  const handleSendMessage = (msgData: {
    text?: string;
    imageUrl?: string;
    audioUrl?: string;
    audioDuration?: number;
    documentUrl?: string;
    fileName?: string;
    fileSize?: number;
    fileType?: string;
    isPrivate?: boolean;
    privateMemberIds?: string[];
  }) => {
    if (!currentRoom) return;

    const newMsg: ChatMessage = {
      id: safeRandomUUID(),
      roomId: currentRoom.id,
      senderId: currentUserId,
      senderName: currentUserName || (isCurrentUserHost ? currentRoom.hostName : 'Peer'),
      senderAvatar:
        currentRoom.participants.find((p) => p.id === currentUserId)?.avatar ||
        currentUserAvatarRef.current ||
        undefined,
      isHost: isCurrentUserHost,
      text: msgData.text,
      imageUrl: msgData.imageUrl,
      audioUrl: msgData.audioUrl,
      audioDuration: msgData.audioDuration,
      documentUrl: msgData.documentUrl,
      fileName: msgData.fileName,
      fileSize: msgData.fileSize,
      fileType: msgData.fileType,
      timestamp: Date.now(),
      isPrivate: msgData.isPrivate || undefined,
      privateMemberIds: msgData.isPrivate ? msgData.privateMemberIds : undefined,
    };

    // Optimistic local update
    setCurrentRoom((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        messages: [...prev.messages, newMsg],
      };
    });

    // Send via WebSocket (instant transmission to all peers)
    let sentViaWs = false;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(
          JSON.stringify({
            type: 'chat_message',
            roomId: currentRoom.id,
            message: newMsg,
          })
        );
        sentViaWs = true;
      } catch (err) {
        sentViaWs = false;
      }
    }

    // Fallback: If WebSocket is disconnected or packet failed, transmit via HTTP REST immediately
    if (!sentViaWs) {
      apiClient.sendMessage(currentRoom.id, newMsg).catch(() => {});
    }

    // Broadcast fallback for local multi-tab
    if (broadcastChannelRef.current) {
      broadcastChannelRef.current.postMessage({
        type: 'chat_message',
        roomId: currentRoom.id,
        message: newMsg,
      });
    }
  };

  // Add Co-Host / Admin (Main Host & Co-Hosts stay hosts)
  const handleAddHost = (targetId: string) => {
    if (!currentRoom || !isCurrentUserHost) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'add_host',
          roomId: currentRoom.id,
          targetId,
          requesterId: currentUserId,
          hostSecret: hostSecret || undefined,
        })
      );
    }
  };

  // Remove Co-Host (Main Host only)
  const handleRemoveHost = (targetId: string) => {
    if (!currentRoom || !isMainHost) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'remove_host',
          roomId: currentRoom.id,
          targetId,
          requesterId: currentUserId,
          hostSecret: hostSecret || undefined,
        })
      );
    }
  };

  // Kick Member from Room
  const handleKickMember = (targetId: string) => {
    if (!currentRoom || !isCurrentUserHost) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'kick_member',
          roomId: currentRoom.id,
          targetId,
          requesterId: currentUserId,
          hostSecret: hostSecret || undefined,
        })
      );
    }
  };

  // Start / Update Private Chat Sub-Room inside the same chat
  const handleStartPrivateChat = (memberIds: string[]) => {
    if (!currentRoom || !isCurrentUserHost) return;
    const uniqueIds = Array.from(new Set([currentUserId, ...memberIds]));
    if (uniqueIds.length < 2) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'start_private_chat',
          roomId: currentRoom.id,
          requesterId: currentUserId,
          memberIds: uniqueIds,
          hostSecret: hostSecret || undefined,
        })
      );
    }
  };

  // Leave / Stop Private Chat (OFF button at very top middle)
  const handleLeavePrivateChat = (endForAll = false) => {
    if (!currentRoom) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'leave_private_chat',
          roomId: currentRoom.id,
          participantId: currentUserId,
          endForAll,
        })
      );
    }
  };

  // Toggle Sound ON / OFF (silences sending/receiving message sounds & UI effects)
  const handleToggleSound = (enabled: boolean) => {
    sounds.setEnabled(enabled);
    setSoundEnabled(enabled);
  };

  // Host-Only Room Lock Toggle (persisted via both REST & WebSocket so lock never flips back)
  const handleToggleRoomLock = async (isLocked: boolean) => {
    if (!currentRoom || !isCurrentUserHost) return;
    const toggleAt = Date.now();
    lastLockToggleAtRef.current = toggleAt;
    pendingLockValueRef.current = isLocked;
    const effectiveHostSecret =
      hostSecret || safeGetStorage(`fc_host_secret_${currentRoom.id}`) || undefined;

    setCurrentRoom((prev) => (prev ? { ...prev, isLocked } : prev));

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'toggle_room_lock',
          roomId: currentRoom.id,
          requesterId: currentUserId,
          isLocked,
          hostSecret: effectiveHostSecret,
        })
      );
    }

    const result = await apiClient.toggleRoomLock(
      currentRoom.id,
      isLocked,
      currentUserId,
      effectiveHostSecret
    );

    if (lastLockToggleAtRef.current === toggleAt) {
      pendingLockValueRef.current = null;
      if (result.success) {
        setCurrentRoom((prev) => (prev ? { ...prev, isLocked: result.isLocked } : prev));
      }
    }
  };

  // Update Current Member's Profile Avatar (Real-time WS + REST persistence across all members)
  const handleUpdateAvatar = async (avatarId: string) => {
    const cleanAvatar = avatarId.trim();
    const updateAt = Date.now();
    lastAvatarUpdateAtRef.current = updateAt;
    pendingAvatarValueRef.current = cleanAvatar;
    setCurrentUserAvatar(cleanAvatar);
    safeSetStorage('fc_user_avatar', cleanAvatar);

    if (!currentRoom) {
      pendingAvatarValueRef.current = null;
      return;
    }

    // Optimistic local update for participants and past messages by current user
    setCurrentRoom((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === currentUserId ? { ...p, avatar: cleanAvatar || undefined } : p
        ),
        messages: prev.messages.map((m) =>
          m.senderId === currentUserId ? { ...m, senderAvatar: cleanAvatar || undefined } : m
        ),
      };
    });

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(
          JSON.stringify({
            type: 'update_avatar',
            roomId: currentRoom.id,
            participantId: currentUserId,
            avatar: cleanAvatar,
          })
        );
      } catch {}
    }

    const result = await apiClient.updateAvatar(currentRoom.id, currentUserId, cleanAvatar);
    if (lastAvatarUpdateAtRef.current === updateAt) {
      pendingAvatarValueRef.current = null;
      if (result.success) {
        setCurrentRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            participants: prev.participants.map((p) =>
              p.id === currentUserId ? { ...p, avatar: result.avatar || undefined } : p
            ),
          };
        });
      }
    }
  };

  // Invite an online user to the current room
  const handleInviteUser = (targetUserId: string) => {
    if (!currentRoom) return;
    if (currentRoom.isLocked) {
      setInviteNotice({
        targetUserId,
        status: 'error',
        message: 'Room is locked by the host. Invites are disabled until unlocked.',
      });
      setTimeout(() => {
        setInviteNotice((prev) => (prev?.targetUserId === targetUserId ? null : prev));
      }, 3500);
      return;
    }

    const socket =
      wsRef.current && wsRef.current.readyState === WebSocket.OPEN
        ? wsRef.current
        : presenceWsRef.current;

    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({
          type: 'invite_user',
          roomId: currentRoom.id,
          inviterId: currentUserId,
          inviterName: currentUserName || (isCurrentUserHost ? currentRoom.hostName : 'Peer'),
          targetUserId,
        })
      );
    }
  };

  // Accept incoming Room Invite from another user
  const handleAcceptRoomInvite = async (invite: RoomInvite) => {
    setIsAcceptingInvite(true);
    try {
      const displayName = currentUserName.trim() || `Guest-${currentUserId.slice(0, 4).toUpperCase()}`;
      const data = await apiClient.joinRoom(invite.roomId, displayName, currentUserId, currentUserAvatarRef.current || undefined);
      if (audioEngine.isCallActive()) {
        audioEngine.stopLiveVoice();
      }
      setIncomingInvite(null);
      setHostSecret('');
      setCurrentUserName(displayName);
      safeSetStorage('fc_user_name', displayName);
      safeSetStorage('fc_active_room_id', invite.roomId);
      setCurrentRoom(data.room);
      setView('chat');
      window.history.pushState({}, '', `/r/${invite.roomId}`);
    } catch (err: any) {
      setIncomingInvite(null);
      setInviteNotice({
        targetUserId: currentUserId,
        status: 'error',
        message: err?.message || 'Could not join invited room.',
      });
    } finally {
      setIsAcceptingInvite(false);
    }
  };

  // Typing signal
  const handleSendTyping = (isTyping: boolean) => {
    if (!currentRoom) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'typing',
          roomId: currentRoom.id,
          participantId: currentUserId,
          participantName: currentUserName || 'Peer',
          isTyping,
        })
      );
    }
  };

  // Keep incoming WS message dispatcher ref always up-to-date with latest closures
  handleIncomingWSMessageRef.current = handleIncomingWSMessage;

  // Live Voice Call Chunk Broadcast (with sequence and timestamp for distance-immune jitter buffer)
  const handleSendVoiceChunk = (audioData: string, sampleRate: number, seq?: number, timestamp?: number) => {
    if (!currentRoom) return;
    const packet: WSMessage = {
      type: 'voice_audio_chunk',
      roomId: currentRoom.id,
      participantId: currentUserId,
      participantName: currentUserName || (Boolean(hostSecret) ? currentRoom.hostName : 'Peer'),
      audioData,
      sampleRate,
      seq,
      timestamp,
    };

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      if (wsRef.current.bufferedAmount < 512 * 1024) {
        try {
          wsRef.current.send(JSON.stringify(packet));
        } catch {}
      }
    }

    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage(packet);
      } catch {}
    }
  };

  // WebRTC Signaling Relay (for direct high-speed P2P voice call)
  const handleSendWebRTCSignal = (targetId: string, signal: any) => {
    if (!currentRoom) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'webrtc_signal',
          roomId: currentRoom.id,
          senderId: currentUserId,
          targetId,
          signal,
        })
      );
    }
  };

  // Live Voice Mute / Speaking state broadcast
  const handleSendVoiceState = (isMuted: boolean, isSpeaking: boolean) => {
    if (!currentRoom) return;

    // Update local participant voice state immediately
    setCurrentRoom((prev) => {
      if (!prev) return prev;
      const target = prev.participants.find((p) => p.id === currentUserId);
      if (target && target.isMuted === isMuted && target.isSpeaking === isSpeaking) return prev;
      return {
        ...prev,
        participants: prev.participants.map((p) =>
          p.id === currentUserId ? { ...p, isMuted, isSpeaking } : p
        ),
      };
    });

    const packet: WSMessage = {
      type: 'voice_state',
      roomId: currentRoom.id,
      participantId: currentUserId,
      isMuted,
      isSpeaking,
    };

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(JSON.stringify(packet));
      } catch {}
    }

    if (broadcastChannelRef.current) {
      try {
        broadcastChannelRef.current.postMessage(packet);
      } catch {}
    }
  };

  // Host Burns Room
  const handleBurnRoom = async () => {
    if (!currentRoom || !hostSecret) return;

    try {
      await apiClient.burnRoom(currentRoom.id, hostSecret);

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(
          JSON.stringify({
            type: 'burn_room',
            roomId: currentRoom.id,
            hostSecret,
          })
        );
      }
    } catch (err) {
      console.error('Error burning room', err);
    } finally {
      safeRemoveStorage(`fc_host_secret_${currentRoom.id}`);
      safeRemoveStorage('fc_active_room_id');
      setBurnReason('This chat room has been permanently deleted.');
      setCurrentRoom(null);
      setTypingPeers([]);
      setEventLogs([]);
      setView('burned');
    }
  };

  // Reset to Home
  const handleResetHome = () => {
    if (audioEngine.isCallActive()) {
      audioEngine.stopLiveVoice();
    }
    safeRemoveStorage('fc_active_room_id');
    setCurrentRoom(null);
    setHostSecret('');
    setTypingPeers([]);
    setEventLogs([]);
    setJoinPromptRoom(null);
    setIsWaitingForHostApproval(false);
    setActiveJoinRequestId(null);
    setView('create');
    window.history.pushState({}, '', '/');
  };

  return (
    <main className="relative min-h-screen bg-[#20251F] text-[#EAE8DE] overflow-x-hidden font-sans selection:bg-[#78866B]/30 selection:text-[#EAE8DE]">
      {/* View Routing */}
      {view === 'create' && (
        <CreateRoomPage
          onCreateRoom={handleCreateRoom}
          onRequestJoinRoom={handleRequestJoinOpenRoom}
          onJoinWithCode={handleJoinWithCode}
          isCreating={isCreating}
        />
      )}

      {view === 'share' && currentRoom && (
        <ShareRoomPage
          roomId={currentRoom.id}
          code={currentRoom.code}
          roomName={currentRoom.name}
          onEnterRoom={() => setView('chat')}
        />
      )}

      {view === 'chat' && currentRoom && (
        <ChatRoomPage
          room={currentRoom}
          currentUserId={currentUserId}
          isHost={isCurrentUserHost}
          isMainHost={isMainHost}
          eventLogs={eventLogs}
          onSendMessage={handleSendMessage}
          onBurnRoom={handleBurnRoom}
          onSendTyping={handleSendTyping}
          typingPeers={typingPeers}
          onSendVoiceChunk={handleSendVoiceChunk}
          onSendVoiceState={handleSendVoiceState}
          onSendWebRTCSignal={handleSendWebRTCSignal}
          onLeaveRoom={handleResetHome}
          onAddHost={handleAddHost}
          onRemoveHost={handleRemoveHost}
          onKickMember={handleKickMember}
          onStartPrivateChat={handleStartPrivateChat}
          onLeavePrivateChat={handleLeavePrivateChat}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
          onlineUsers={onlineUsers}
          inviteNotice={inviteNotice}
          onInviteUser={handleInviteUser}
          onToggleRoomLock={handleToggleRoomLock}
          onUpdateAvatar={handleUpdateAvatar}
          isConnected={isSocketConnected}
        />
      )}

      {view === 'burned' && (
        <DisintegratedRoomView
          reason={burnReason}
          onReset={handleResetHome}
        />
      )}

      {/* Fallback loader when navigating to room but state is still hydrating */}
      {((view === 'chat' || view === 'share') && !currentRoom) && (
        <div className="relative min-h-screen flex flex-col items-center justify-center p-6 z-10 select-none bg-[#20251F]">
          <div className="flex flex-col items-center gap-4 text-center max-w-sm">
            <div className="w-9 h-9 border-2 border-[#78866B] border-t-transparent rounded-full animate-spin" />
            <p className="text-sm font-medium tracking-wide text-[#EAE8DE]">Connecting to room...</p>
            <p className="text-xs text-[#A9AEA2]">Syncing room details</p>
            <button
              onClick={handleResetHome}
              className="mt-3 px-4 py-2 rounded-md bg-[#30392F] border border-[#41483E] hover:bg-[#394338] text-xs font-medium text-[#EAE8DE] transition-colors cursor-pointer"
            >
              Return Home
            </button>
          </div>
        </div>
      )}

      {/* Guest Join Prompt Modal */}
      {joinPromptRoom && (
        <JoinModal
          room={joinPromptRoom}
          joinSource={joinSource}
          onJoin={handleGuestJoin}
          onClose={() => {
            setJoinPromptRoom(null);
            setIsWaitingForHostApproval(false);
            setActiveJoinRequestId(null);
          }}
          isWaitingForHostApproval={isWaitingForHostApproval}
        />
      )}

      {/* Host Clearance Approval Notification Toast (HOST / CO-HOST ONLY) */}
      {pendingJoinRequest && isCurrentUserHost && (
        <HostApprovalModal
          request={pendingJoinRequest}
          onApprove={(reqId) => handleResolveJoinRequest(reqId, true)}
          onReject={(reqId) => handleResolveJoinRequest(reqId, false)}
        />
      )}

      {/* Non-blocking App Notice Toast */}
      {appNotice && (
        <div
          id="app-notice-toast"
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] w-[calc(100vw-2rem)] max-w-sm bg-[#30392F] border border-[#B58B69]/70 rounded-lg px-4 py-3 shadow-lg flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <div className="flex items-center gap-2 text-xs text-[#EAE8DE]">
            <AlertCircle className="w-4 h-4 text-[#B58B69] shrink-0" />
            <span>{appNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setAppNotice(null)}
            className="text-[#A9AEA2] hover:text-[#EAE8DE] p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Incoming Room Invite Toast (Visible on Home Page or inside another Room) */}
      {incomingInvite && (
        <div
          id="incoming-room-invite-card"
          className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm bg-[#30392F] border border-[#41483E] rounded-lg p-4 shadow-lg animate-in slide-in-from-bottom-4 duration-200"
        >
          <div className="flex items-start justify-between gap-2 mb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-md bg-[#272D27] border border-[#41483E] flex items-center justify-center shrink-0">
                <UserPlus className="w-3.5 h-3.5 text-[#78A88A]" />
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[#78A88A] font-semibold">
                  Room Invitation
                </p>
                <p className="text-xs text-[#EAE8DE] font-medium">
                  {incomingInvite.inviterName} invited you
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIncomingInvite(null)}
              className="p-1 text-[#A9AEA2] hover:text-[#EAE8DE] rounded-md cursor-pointer transition-colors"
              aria-label="Dismiss invite"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2.5 rounded-md bg-[#272D27] border border-[#41483E] mb-3 text-xs text-[#A9AEA2]">
            Room: <span className="text-[#EAE8DE] font-semibold">{incomingInvite.roomName}</span>
            {incomingInvite.roomCode && (
              <span className="ml-2 text-[11px] text-[#B58B69] font-mono">({incomingInvite.roomCode})</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              id="btn-decline-room-invite"
              onClick={() => setIncomingInvite(null)}
              disabled={isAcceptingInvite}
              className="flex-1 py-2 px-3 rounded-md bg-[#272D27] hover:bg-[#2E352D] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] text-xs font-medium cursor-pointer transition-colors"
            >
              Decline
            </button>
            <button
              type="button"
              id="btn-accept-room-invite"
              onClick={() => handleAcceptRoomInvite(incomingInvite)}
              disabled={isAcceptingInvite}
              className="flex-1 py-2 px-3 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isAcceptingInvite ? 'Joining...' : 'Join Room'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Discrete Eye Symbol in the left bottom corner of the page */}
      <button
        id="admin-eye-button"
        onClick={() => setIsAdminPortalOpen(true)}
        title="Admin Portal"
        aria-label="Admin Monitoring Portal"
        className="absolute bottom-2.5 left-2.5 z-20 opacity-20 hover:opacity-45 transition-opacity duration-200 cursor-pointer p-0 bg-transparent border-0 shadow-none outline-none focus:outline-none select-none flex items-center justify-center"
      >
        <Eye className="w-3 h-3 text-[#A9AEA2] stroke-[1.5]" />
      </button>

      {/* Admin Monitoring Portal Modal */}
      <AdminPortal
        isOpen={isAdminPortalOpen}
        onClose={() => setIsAdminPortalOpen(false)}
      />
    </main>
  );
}
