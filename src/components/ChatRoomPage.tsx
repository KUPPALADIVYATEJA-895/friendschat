import React, { useState, useEffect, useRef } from 'react';
import {
  Flame,
  Users,
  Image as ImageIcon,
  Mic,
  MicOff,
  Send,
  Clock,
  Play,
  Pause,
  X,
  Volume2,
  Volume1,
  VolumeX,
  Volume,
  Share2,
  LogOut,
  Copy,
  Check,
  Activity,
  ArrowRight,
  Smile,
  Sliders,
  PhoneCall,
  PhoneOff,
  Headphones,
  Zap,
  Wifi,
  FileText,
  Paperclip,
  Download,
  Eye,
  ExternalLink,
  ClipboardPaste,
  Menu,
  UserPlus,
  UserX,
  Lock,
  Power,
  Hash,
  Crown,
  Unlock,
  AlertCircle,
  Plus,
  UserCircle2,
} from 'lucide-react';
import type { Room, ChatMessage, Participant, RoomEventLog, OnlineUser } from '../types.ts';
import { sounds } from '../utils/soundEffects.ts';
import { audioEngine, type AudioSignalStats } from '../utils/audioStream.ts';
import { ParticipantDrawer } from './ParticipantDrawer.tsx';
import { BurnConfirmationModal } from './BurnConfirmationModal.tsx';
import { AVATAR_OPTIONS, AVATAR_MAP, AvatarArtwork, UserAvatar, type AvatarCategory } from './AvatarIcon.tsx';

function formatMemberActiveDuration(joinedAt: number, now: number): string {
  const diffSec = Math.max(0, Math.floor((now - joinedAt) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  if (mins > 0) {
    return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
  }
  return `${secs}s`;
}

interface ChatRoomPageProps {
  room: Room;
  currentUserId: string;
  isHost: boolean;
  isMainHost?: boolean;
  eventLogs?: RoomEventLog[];
  onSendMessage: (msg: {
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
  }) => void;
  onBurnRoom: () => Promise<void>;
  onSendTyping: (isTyping: boolean) => void;
  typingPeers: string[];
  onSendVoiceChunk?: (audioData: string, sampleRate: number, seq?: number, timestamp?: number) => void;
  onSendVoiceState?: (isMuted: boolean, isSpeaking: boolean) => void;
  onSendWebRTCSignal?: (targetId: string, signal: any) => void;
  onLeaveRoom?: () => void;
  onAddHost?: (targetId: string) => void;
  onRemoveHost?: (targetId: string) => void;
  onKickMember?: (targetId: string) => void;
  onStartPrivateChat?: (memberIds: string[]) => void;
  onLeavePrivateChat?: (endForAll?: boolean) => void;
  isConnected?: boolean;
  soundEnabled?: boolean;
  onToggleSound?: (enabled: boolean) => void;
  onlineUsers?: OnlineUser[];
  inviteNotice?: { targetUserId: string; status: 'sent' | 'error'; message: string } | null;
  onInviteUser?: (targetUserId: string) => void;
  onToggleRoomLock?: (isLocked: boolean) => void;
  onUpdateAvatar?: (avatarId: string) => void;
}

export const ChatRoomPage: React.FC<ChatRoomPageProps> = ({
  room,
  currentUserId,
  isHost,
  isMainHost = false,
  eventLogs = [],
  onSendMessage,
  onBurnRoom,
  onSendTyping,
  typingPeers,
  onSendVoiceChunk,
  onSendVoiceState,
  onSendWebRTCSignal,
  onLeaveRoom,
  onAddHost,
  onRemoveHost,
  onKickMember,
  onStartPrivateChat,
  onLeavePrivateChat,
  soundEnabled = true,
  onToggleSound,
  onlineUsers = [],
  inviteNotice = null,
  onInviteUser,
  onToggleRoomLock,
  onUpdateAvatar,
}) => {
  const safeMessages = Array.isArray(room?.messages) ? room.messages : [];
  const safeParticipants = Array.isArray(room?.participants) ? room.participants : [];

  const [inputText, setInputText] = useState('');
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [burnModalOpen, setBurnModalOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [selectedDocument, setSelectedDocument] = useState<{
    url: string;
    name: string;
    size: number;
    type: string;
  } | null>(null);
  const [previewDocument, setPreviewDocument] = useState<{
    url: string;
    name: string;
    size?: number;
    type?: string;
  } | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [copiedRoomCode, setCopiedRoomCode] = useState(false);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [lastPastedSource, setLastPastedSource] = useState<'clipboard' | null>(null);

  // Room 3-Horizontal-Lines Menu & Panels
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [activeRoomPanel, setActiveRoomPanel] = useState<null | 'room_id' | 'members' | 'add_host' | 'private_chat' | 'avatar'>(null);
  const [avatarCategoryFilter, setAvatarCategoryFilter] = useState<'All' | AvatarCategory>('All');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [longPressTargetId, setLongPressTargetId] = useState<string | null>(null);
  const [privateMemberSelection, setPrivateMemberSelection] = useState<string[]>([]);
  const roomMenuRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Add People Panel state (opened from 3-lines menu)
  const [addPeoplePanelOpen, setAddPeoplePanelOpen] = useState(false);
  const [invitedUserIds, setInvitedUserIds] = useState<string[]>([]);

  // Voice Recording (voice note message) state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  // Live Voice Call state
  const [isLiveMicActive, setIsLiveMicActive] = useState(false);
  const [isLiveMicMuted, setIsLiveMicMuted] = useState(false);
  const [isLocalSpeaking, setIsLocalSpeaking] = useState(false);
  const [callDurationSeconds, setCallDurationSeconds] = useState(0);
  const [showVolumeControl, setShowVolumeControl] = useState(false);
  const [callVolume, setCallVolume] = useState<number>(() => {
    return Math.round(audioEngine.getCallVolume() * 100);
  });
  const [longDistanceBooster, setLongDistanceBooster] = useState<boolean>(() => {
    return audioEngine.isLongDistanceBoosterEnabled();
  });
  const [signalStats, setSignalStats] = useState<AudioSignalStats>(() => {
    return audioEngine.getSignalStats();
  });
  const [testingVolume, setTestingVolume] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [roomNotice, setRoomNotice] = useState<string | null>(null);
  const roomNoticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showRoomNotice = (message: string) => {
    setRoomNotice(message);
    if (roomNoticeTimerRef.current) clearTimeout(roomNoticeTimerRef.current);
    roomNoticeTimerRef.current = setTimeout(() => setRoomNotice(null), 4000);
  };

  // Audio Playback state for voice message notes
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Mobile virtual viewport height tracking to ensure composer stays pinned above keyboard
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const onSendVoiceChunkRef = useRef(onSendVoiceChunk);
  const onSendVoiceStateRef = useRef(onSendVoiceState);
  const onSendWebRTCSignalRef = useRef(onSendWebRTCSignal);
  const onSendTypingRef = useRef(onSendTyping);
  useEffect(() => {
    onSendVoiceChunkRef.current = onSendVoiceChunk;
    onSendVoiceStateRef.current = onSendVoiceState;
    onSendWebRTCSignalRef.current = onSendWebRTCSignal;
    onSendTypingRef.current = onSendTyping;
  }, [onSendVoiceChunk, onSendVoiceState, onSendWebRTCSignal, onSendTyping]);

  // Live 1-second clock for per-member active duration timers
  useEffect(() => {
    const tick = setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  // Close 3-line dropdown when clicking outside
  useEffect(() => {
    if (!roomMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (roomMenuRef.current && !roomMenuRef.current.contains(e.target as Node)) {
        setRoomMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [roomMenuOpen]);

  // Close composer + vertical menu when clicking outside
  useEffect(() => {
    if (!plusMenuOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [plusMenuOpen]);

  // Clear invited tracking for users who have joined or when room changes
  useEffect(() => {
    setInvitedUserIds((prev) =>
      prev.filter((uid) => !safeParticipants.some((p) => p.id === uid))
    );
  }, [safeParticipants, room.id]);

  // Close host-only panels immediately if host privileges are revoked
  useEffect(() => {
    if (!isHost && (activeRoomPanel === 'add_host' || activeRoomPanel === 'private_chat')) {
      setActiveRoomPanel(null);
    }
  }, [isHost, activeRoomPanel]);

  // Cleanup timers & audio playback on unmount
  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (roomNoticeTimerRef.current) clearTimeout(roomNoticeTimerRef.current);
      if (audioPlayerRef.current) {
        try { audioPlayerRef.current.pause(); } catch {}
        audioPlayerRef.current = null;
      }
    };
  }, []);

  // Close modals on Escape key
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewDocument) setPreviewDocument(null);
        if (lightboxImage) setLightboxImage(null);
        if (roomMenuOpen) setRoomMenuOpen(false);
        if (plusMenuOpen) setPlusMenuOpen(false);
        if (activeRoomPanel) setActiveRoomPanel(null);
        if (addPeoplePanelOpen) setAddPeoplePanelOpen(false);
        if (longPressTargetId) setLongPressTargetId(null);
        if (leaveConfirmOpen) setLeaveConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [previewDocument, lightboxImage, roomMenuOpen, plusMenuOpen, activeRoomPanel, addPeoplePanelOpen, longPressTargetId, leaveConfirmOpen]);

  // Strictly real online users outside the current room (no predefined/fake users)
  const availableOnlineUsers = onlineUsers.filter(
    (u) => u.id !== currentUserId && !safeParticipants.some((p) => p.id === u.id)
  );
  const isRoomLocked = Boolean(room.isLocked);

  // Auto-initialize incoming audio playback context on mount so user can hear others
  useEffect(() => {
    audioEngine.initPlayback();
    return () => {
      if (audioEngine.isCallActive()) {
        audioEngine.stopLiveVoice();
      }
    };
  }, []);

  // Update signal statistics periodically when live call is active
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isLiveMicActive) {
      interval = setInterval(() => {
        setSignalStats(audioEngine.getSignalStats());
      }, 1500);
    }
    return () => clearInterval(interval);
  }, [isLiveMicActive]);

  // Track call duration when live call is connected
  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (isLiveMicActive) {
      timer = setInterval(() => {
        setCallDurationSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setCallDurationSeconds(0);
    }
    return () => clearInterval(timer);
  }, [isLiveMicActive]);

  // Viewport tracking for mobile virtual keyboard
  useEffect(() => {
    const handleViewportChange = () => {
      if (window.visualViewport) {
        setViewportHeight(window.visualViewport.height);
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      }
    };

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
      handleViewportChange();
    }
    window.addEventListener('resize', handleViewportChange);

    return () => {
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
      window.removeEventListener('resize', handleViewportChange);
    };
  }, []);

  // Instant Auto-scroll on new message for rapid message flow without animation lag
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
  }, [safeMessages.length]);

  const formatCallDuration = (secs: number) => {
    const minutes = Math.floor(secs / 60);
    const seconds = secs % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // Live Voice Spectrum Visualizer Loop (Visualizes both Outgoing Mic & Incoming Peer Audio)
  useEffect(() => {
    if (!room.liveVoiceEnabled) return;

    let animId: number;
    const canvas = visualizerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawVisualizer = () => {
      const micFreq = audioEngine.getMicFrequencyData();
      const peerFreq = audioEngine.getPeerFrequencyData();

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      const barCount = 14;
      const barWidth = (canvas.width / barCount) - 2;
      let x = 1;

      for (let i = 0; i < barCount; i++) {
        // Use mic frequency if active, or peer frequency if audio is playing
        const micVal = isLiveMicActive && !isLiveMicMuted ? (micFreq[i] || 0) : 0;
        const peerVal = peerFreq[i] || 0;
        const activeVal = Math.max(micVal, peerVal);

        const barHeight = Math.max(2, (activeVal / 255) * canvas.height * 0.85);
        const y = (canvas.height - barHeight) / 2;

        if (peerVal > micVal && peerVal > 20) {
          // Incoming peer speech in natural green
          ctx.fillStyle = '#78A88A';
        } else if (isLiveMicActive && !isLiveMicMuted && micVal > 15) {
          // Outgoing mic transmission in sage green
          ctx.fillStyle = '#78866B';
        } else {
          ctx.fillStyle = 'rgba(169, 174, 162, 0.28)';
        }

        ctx.fillRect(x, y, barWidth, barHeight);
        x += barWidth + 2;
      }

      animId = requestAnimationFrame(drawVisualizer);
    };

    drawVisualizer();
    return () => cancelAnimationFrame(animId);
  }, [room.liveVoiceEnabled, isLiveMicActive, isLiveMicMuted]);

  // Voice recording timer for voice notes
  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (isRecordingVoice) {
      interval = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      setRecordingSeconds(0);
    }
    return () => clearInterval(interval);
  }, [isRecordingVoice]);

  // Handle typing input
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    onSendTyping(true);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    typingTimeoutRef.current = setTimeout(() => {
      onSendTyping(false);
    }, 1500);
  };

  // Focus the type board directly so the user can insert emojis from their native system keyboard
  const handleOpenSystemEmojiKeyboard = () => {
    sounds.playClick();
    setPlusMenuOpen(false);

    const inputEl = chatInputRef.current;
    if (inputEl) {
      inputEl.focus();
      try {
        const endPos = inputEl.value.length;
        inputEl.setSelectionRange(endPos, endPos);
      } catch {
        // Ignore selection errors on unsupported input types
      }
    }

    try {
      const navWithVK = navigator as Navigator & {
        virtualKeyboard?: { show?: () => void };
      };
      navWithVK.virtualKeyboard?.show?.();
    } catch {
      // VirtualKeyboard API is optional
    }

    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
    const isMobile = /Android|iPhone|iPad|iPod/i.test(ua) || (isTouchDevice && window.innerWidth < 1024);
    const isMac = /Macintosh|Mac OS X/i.test(ua);

    if (isMobile) {
      showRoomNotice('Keyboard ready — tap the emoji icon on your system keyboard.');
    } else if (isMac) {
      showRoomNotice('Ready for system emojis — press Ctrl + Cmd + Space (or Globe) on your keyboard.');
    } else {
      showRoomNotice('Ready for system emojis — press Win + . (or Win + ;) on your keyboard.');
    }
  };

  // Helper: Format file size into human-readable string
  const formatFileSize = (bytes?: number): string => {
    if (!bytes || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  // Helper: Get visually coded file badge & color
  const getFileBadge = (fileName?: string, fileType?: string) => {
    const ext = (fileName?.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf' || fileType?.includes('pdf')) {
      return { label: 'PDF', color: 'text-[#B58B69] bg-[#362C24] border-[#B58B69]/50' };
    }
    if (['doc', 'docx', 'odt'].includes(ext) || fileType?.includes('word')) {
      return { label: 'DOC', color: 'text-[#EAE8DE] bg-[#272D27] border-[#41483E]' };
    }
    if (['xls', 'xlsx', 'csv'].includes(ext) || fileType?.includes('sheet') || fileType?.includes('excel')) {
      return { label: 'SHEET', color: 'text-[#78A88A] bg-[#272D27] border-[#78A88A]/40' };
    }
    if (['ppt', 'pptx'].includes(ext) || fileType?.includes('presentation')) {
      return { label: 'SLIDE', color: 'text-[#B58B69] bg-[#362C24] border-[#B58B69]/40' };
    }
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || fileType?.includes('zip') || fileType?.includes('compressed')) {
      return { label: 'ZIP', color: 'text-[#A9AEA2] bg-[#272D27] border-[#41483E]' };
    }
    if (['txt', 'md', 'json', 'js', 'ts', 'html', 'css', 'py'].includes(ext) || fileType?.includes('text')) {
      return { label: ext.toUpperCase() || 'TXT', color: 'text-[#78A88A] bg-[#272D27] border-[#41483E]' };
    }
    return { label: ext.toUpperCase() || 'FILE', color: 'text-[#EAE8DE] bg-[#272D27] border-[#41483E]' };
  };

  // Trigger file download directly to client device
  const handleDownloadDocument = (docUrl: string, fileName: string = 'document') => {
    try {
      const link = document.createElement('a');
      link.href = docUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      sounds.playClick();
    } catch (err) {
      console.error('Download error:', err);
      showRoomNotice('Could not download file automatically.');
    }
  };

  // Process and stage an image (from file upload, drag-and-drop, or clipboard paste)
  const processImageFile = (file: File, source: 'upload' | 'clipboard' = 'upload') => {
    if (file.size > 15 * 1024 * 1024) {
      showRoomNotice('Image size limit is 15MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setLastPastedSource(source === 'clipboard' ? 'clipboard' : null);
      sounds.playClick();
      chatInputRef.current?.focus();
    };
    reader.readAsDataURL(file);
  };

  // Process and stage a document / PDF (from file upload or clipboard paste)
  const processDocumentFile = (file: File, source: 'upload' | 'clipboard' = 'upload') => {
    if (file.size > 25 * 1024 * 1024) {
      showRoomNotice('Document size limit is 25MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedDocument({
        url: reader.result as string,
        name: file.name || 'Pasted_Document',
        size: file.size,
        type: file.type || 'application/octet-stream',
      });
      setLastPastedSource(source === 'clipboard' ? 'clipboard' : null);
      sounds.playClick();
      chatInputRef.current?.focus();
    };
    reader.readAsDataURL(file);
  };

  // Process generic clipboard or dropped file
  const processGenericFile = (file: File, source: 'upload' | 'clipboard' = 'upload') => {
    if (file.type.startsWith('image/')) {
      processImageFile(file, source);
    } else {
      processDocumentFile(file, source);
    }
  };

  // Fast 1-Click Copy any chat message text, link, or attachment details
  const handleCopyMessage = async (msg: ChatMessage) => {
    try {
      sounds.playClick();
      let textToCopy = msg.text || '';
      if (!textToCopy && msg.fileName) {
        textToCopy = `${msg.fileName} (${formatFileSize(msg.fileSize)})`;
      }
      if (!textToCopy && msg.imageUrl) {
        textToCopy = msg.imageUrl;
      }
      if (textToCopy) {
        await navigator.clipboard.writeText(textToCopy);
        setCopiedMessageId(msg.id);
        setTimeout(() => setCopiedMessageId(null), 2000);
      }
    } catch (err) {
      console.error('Failed to copy to clipboard:', err);
    }
  };

  // Direct Paste Button Action: reads image or text from system clipboard
  const handlePasteFromClipboard = async () => {
    sounds.playClick();
    try {
      // 1. Try reading rich items (including image blobs from screenshots)
      if (navigator.clipboard && navigator.clipboard.read) {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const imgType = item.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await item.getType(imgType);
            const file = new File([blob], 'clipboard_image.png', { type: imgType });
            processImageFile(file, 'clipboard');
            return;
          }
        }
      }

      // 2. Fallback to clipboard text
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setInputText((prev) => (prev ? `${prev} ${text}` : text));
          chatInputRef.current?.focus();
          onSendTyping(true);
          return;
        }
      }

      chatInputRef.current?.focus();
    } catch (err) {
      // Browser permissions may restrict programmatic read; guide user to Ctrl+V / Cmd+V
      chatInputRef.current?.focus();
    }
  };

  // Clipboard Paste Event Handler on the Message Input
  const handleInputPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (items) {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.indexOf('image') !== -1) {
          e.preventDefault();
          const file = item.getAsFile();
          if (file) {
            processImageFile(file, 'clipboard');
            return;
          }
        }
      }
    }

    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      processGenericFile(files[0], 'clipboard');
      return;
    }

    // Default text paste handled natively; signal typing state
    onSendTyping(true);
  };

  // Global Keyboard Paste Listener: allows pressing Ctrl+V anywhere in the room to paste text or images
  useEffect(() => {
    const handleGlobalPaste = (e: ClipboardEvent) => {
      // 1. Check for clipboard images
      const items = e.clipboardData?.items;
      if (items) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.indexOf('image') !== -1) {
            e.preventDefault();
            const file = item.getAsFile();
            if (file) {
              processImageFile(file, 'clipboard');
              return;
            }
          }
        }
      }

      // 2. Check for clipboard files (e.g. copied PDF or doc)
      const files = e.clipboardData?.files;
      if (files && files.length > 0) {
        e.preventDefault();
        processGenericFile(files[0], 'clipboard');
        return;
      }

      // 3. If text is pasted and active element is NOT an input/textarea, inject into chat input
      const target = e.target as HTMLElement | null;
      const isInputFocused = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';
      if (!isInputFocused) {
        const text = e.clipboardData?.getData('text');
        if (text) {
          e.preventDefault();
          setInputText((prev) => (prev ? `${prev} ${text}` : text));
          chatInputRef.current?.focus();
          onSendTypingRef.current(true);
          sounds.playClick();
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, []);

  // Private Chat state helpers
  const activePrivateChat = room.privateChat?.active ? room.privateChat : null;
  const isInPrivateChat = Boolean(
    activePrivateChat && Array.isArray(activePrivateChat.memberIds) && activePrivateChat.memberIds.includes(currentUserId)
  );
  const privateChatPeerNames = activePrivateChat
    ? safeParticipants
        .filter((p) => activePrivateChat.memberIds.includes(p.id) && p.id !== currentUserId)
        .map((p) => p.name)
    : [];

  // Host moderation permission check for a target member
  const canManageParticipant = (target: Participant) => {
    if (!isHost) return false;
    if (target.id === currentUserId) return false;
    if (room.hostId && target.id === room.hostId) return false;
    if (!isMainHost && target.isHost) return false;
    return true;
  };

  // Long-press handlers to reveal mini horizontal (Add Admin | Kick) bar on member profile
  const handleMemberLongPressStart = (target: Participant) => {
    if (!canManageParticipant(target)) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      sounds.playClick();
      setLongPressTargetId(target.id);
    }, 350);
  };

  const handleMemberLongPressCancel = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Open a panel from the 3-horizontal-lines menu
  const openRoomMenuPanel = (panel: 'room_id' | 'members' | 'add_host' | 'private_chat' | 'avatar') => {
    if ((panel === 'add_host' || panel === 'private_chat') && !isHost) return;
    sounds.playClick();
    setRoomMenuOpen(false);
    setLongPressTargetId(null);
    if (panel === 'private_chat') {
      const existing = activePrivateChat?.memberIds.filter((id) => id !== currentUserId) || [];
      setPrivateMemberSelection(existing);
    }
    setActiveRoomPanel(panel);
  };

  const currentParticipant = safeParticipants.find((p) => p.id === currentUserId);
  const currentUserAvatarId = currentParticipant?.avatar || '';
  const currentUserDisplayName = currentParticipant?.name || (isHost ? room.hostName : 'You');

  const handleSelectProfileAvatar = (avatarId: string) => {
    sounds.playClick();
    onUpdateAvatar?.(avatarId);
    const label = avatarId && AVATAR_MAP[avatarId] ? AVATAR_MAP[avatarId].label : 'Default Initial';
    showRoomNotice(`Profile avatar updated to ${label}.`);
  };

  // Copy helpers for Room ID panel
  const handleCopyRoomId = () => {
    sounds.playClick();
    navigator.clipboard.writeText(room.id).catch(() => {});
    setCopiedRoomId(true);
    setTimeout(() => setCopiedRoomId(false), 2000);
  };

  const handleCopyRoomCode = () => {
    if (!room.code) return;
    sounds.playClick();
    navigator.clipboard.writeText(room.code).catch(() => {});
    setCopiedRoomCode(true);
    setTimeout(() => setCopiedRoomCode(false), 2000);
  };

  const handleShareRoomLink = async () => {
    sounds.playClick();
    const url = `${window.location.origin}/r/${room.id}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: room.name || 'FriendChat Room',
          text: `Join my chat room (${room.code ? `Code: ${room.code}` : room.id})`,
          url,
        });
        setShareStatus('Shared');
        setTimeout(() => setShareStatus(null), 2000);
        return;
      } catch {
        // User dismissed or share unavailable; fall back to clipboard
      }
    }
    navigator.clipboard.writeText(url).catch(() => {});
    setShareStatus('Link copied');
    setTimeout(() => setShareStatus(null), 2000);
  };

  // Submit Text/Image/Document message (automatically routes to Private Chat if user is in Private Chat)
  const handleSend = () => {
    if (!inputText.trim() && !selectedImage && !selectedDocument) return;

    sounds.playMessageSent();
    onSendMessage({
      text: inputText.trim() || undefined,
      imageUrl: selectedImage || undefined,
      documentUrl: selectedDocument?.url,
      fileName: selectedDocument?.name,
      fileSize: selectedDocument?.size,
      fileType: selectedDocument?.type,
      isPrivate: isInPrivateChat || undefined,
      privateMemberIds: isInPrivateChat ? activePrivateChat?.memberIds : undefined,
    });

    setInputText('');
    setSelectedImage(null);
    setSelectedDocument(null);
    setLastPastedSource(null);
    setPlusMenuOpen(false);
    onSendTyping(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle Image File Attachment from file picker
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processImageFile(file, 'upload');
    e.target.value = '';
  };

  // Handle Document / PDF Attachment from file picker
  const handleDocumentSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processDocumentFile(file, 'upload');
    e.target.value = '';
  };

  // Handle Voice Note Recording start/stop
  const handleToggleVoiceRecording = async () => {
    if (!isRecordingVoice) {
      try {
        await audioEngine.startRecording();
        setIsRecordingVoice(true);
        sounds.playClick();
      } catch {
        showRoomNotice('Could not access microphone for voice message.');
      }
    } else {
      try {
        const result = await audioEngine.stopRecording();
        setIsRecordingVoice(false);
        sounds.playMessageSent();
        onSendMessage({
          audioUrl: result.dataUrl,
          audioDuration: result.duration,
          isPrivate: isInPrivateChat || undefined,
          privateMemberIds: isInPrivateChat ? activePrivateChat?.memberIds : undefined,
        });
      } catch {
        setIsRecordingVoice(false);
      }
    }
  };

  // Start / Join Real-Time Live Voice Call (Distance-Immune HD Engine)
  const handleStartVoiceCall = async () => {
    try {
      sounds.playClick();
      await audioEngine.startLiveVoice(
        (chunkBase64, sampleRate, seq, timestamp) => {
          onSendVoiceChunkRef.current?.(chunkBase64, sampleRate, seq, timestamp);
        },
        (isSpeaking) => {
          const currentlyMuted = audioEngine.isMuted();
          setIsLocalSpeaking(!currentlyMuted && isSpeaking);
          onSendVoiceStateRef.current?.(currentlyMuted, !currentlyMuted && isSpeaking);
        },
        (targetId, signal) => {
          onSendWebRTCSignalRef.current?.(targetId, signal);
        }
      );

      setIsLiveMicActive(true);
      setIsLiveMicMuted(false);
      audioEngine.setMuted(false);
      sounds.playVoiceToggle(true);
      onSendVoiceStateRef.current?.(false, false);
    } catch (err) {
      console.error('Failed to start voice call:', err);
      showRoomNotice('Unable to access microphone. Please check browser permissions.');
    }
  };

  // Toggle Long-Distance Signal Booster
  const handleToggleBooster = () => {
    const next = !longDistanceBooster;
    setLongDistanceBooster(next);
    audioEngine.setLongDistanceBooster(next);
    sounds.playClick();
  };

  // Leave / Disconnect Live Voice Call
  const handleLeaveVoiceCall = () => {
    sounds.playClick();
    audioEngine.stopLiveVoice();
    setIsLiveMicActive(false);
    setIsLiveMicMuted(false);
    setIsLocalSpeaking(false);
    sounds.playVoiceToggle(false);
    if (onSendVoiceState) {
      onSendVoiceState(true, false);
    }
  };

  // Toggle Mic Mute / Unmute in live call
  const handleToggleMute = () => {
    const nextMuted = !isLiveMicMuted;
    setIsLiveMicMuted(nextMuted);
    audioEngine.setMuted(nextMuted);
    sounds.playVoiceToggle(!nextMuted);
    if (onSendVoiceState) {
      onSendVoiceState(nextMuted, false);
    }
  };

  // Adjust Call Volume (0% to 200%)
  const handleVolumeChange = (newVolPercent: number) => {
    const clamped = Math.max(0, Math.min(200, newVolPercent));
    setCallVolume(clamped);
    audioEngine.setCallVolume(clamped / 100);
  };

  // Play test chime to verify volume level
  const handleTestVolumeChime = () => {
    setTestingVolume(true);
    audioEngine.playTestTone();
    setTimeout(() => setTestingVolume(false), 500);
  };

  // Play/Pause Voice message note
  const handlePlayVoiceMessage = (msgId: string, audioUrl: string) => {
    if (playingAudioId === msgId) {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      setPlayingAudioId(null);
    } else {
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(audioUrl);
      audioPlayerRef.current = audio;
      setPlayingAudioId(msgId);
      audio.onended = () => {
        setPlayingAudioId(null);
      };
      audio.onerror = () => {
        setPlayingAudioId(null);
      };
      audio.play().catch(() => {
        setPlayingAudioId(null);
      });
    }
  };

  // Copy Room Link
  const handleCopyLink = () => {
    sounds.playClick();
    const url = `${window.location.origin}/r/${room.id}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

  // Find participants currently speaking
  const activeSpeakers = safeParticipants.filter(
    (p) => p.isSpeaking && (p.id !== currentUserId || isLocalSpeaking)
  );

  return (
    <div 
      id="fullscreen-chat-room-container"
      style={{
        height: viewportHeight ? `${viewportHeight}px` : '100dvh',
        maxHeight: viewportHeight ? `${viewportHeight}px` : '100dvh',
      }}
      className="fixed inset-0 w-full flex flex-col bg-[#20251F] text-[#EAE8DE] overflow-hidden z-20"
    >
      {/* PRIVATE CHAT TOP-MIDDLE OFF CONTROL (Only visible to private chat members) */}
      {isInPrivateChat && (
        <div
          id="private-chat-top-middle-bar"
          className="fixed top-2 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3 py-1.5 rounded-md bg-[#30392F] border border-[#B58B69]/70 shadow-lg"
        >
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#EAE8DE] whitespace-nowrap">
            <Lock className="w-3 h-3 text-[#B58B69]" />
            <span>Private Chat</span>
            <span className="hidden sm:inline text-[#A9AEA2]">
              ({activePrivateChat?.memberIds.length})
            </span>
          </span>
          <button
            type="button"
            id="btn-private-chat-off"
            onClick={() => {
              sounds.playClick();
              onLeavePrivateChat?.(false);
            }}
            className="px-2.5 py-0.5 rounded-md bg-[#B58B69] hover:bg-[#C39A79] text-[#181C17] text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-colors"
            title="Stop Private Chat and return to General Chat"
          >
            <Power className="w-3 h-3" />
            <span>OFF</span>
          </button>
        </div>
      )}

      {/* 1. TOP FULL-WIDTH HEADER */}
      <header 
        id="chat-top-header"
        className="w-full h-14 bg-[#272D27] border-b border-[#41483E] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 z-30 relative"
      >
        {/* Left: 3-Horizontal-Lines Menu + Leave button + Room Logo & Name */}
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {/* 3-Horizontal-Lines Room Menu Button */}
          <div className="relative shrink-0" ref={roomMenuRef}>
            <button
              type="button"
              id="btn-room-menu-hamburger"
              onClick={() => {
                sounds.playClick();
                setRoomMenuOpen((prev) => !prev);
              }}
              className={`w-8 h-8 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                roomMenuOpen || activeRoomPanel
                  ? 'bg-[#78866B] border-[#78866B] text-[#181C17]'
                  : 'bg-[#30392F] hover:bg-[#3A4439] border-[#41483E] text-[#EAE8DE]'
              }`}
              title="Room Menu"
              aria-label="Open Room Menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Vertical Dropdown Menu: 1. Room ID, 2. Members, 3. Add Host, 4. Private Chat, 5. Sound, 6. Add people, 7. Lock the room */}
            {roomMenuOpen && (
              <div
                id="room-menu-dropdown"
                className="absolute left-0 top-full mt-2 w-60 bg-[#30392F] border border-[#41483E] rounded-lg shadow-xl z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
              >
                <div className="px-3 py-2 bg-[#272D27] border-b border-[#41483E] text-[10px] text-[#A9AEA2] uppercase tracking-wider font-medium">
                  Room Controls
                </div>
                <div className="py-1 divide-y divide-[#41483E]/60">
                  {/* 1. Room ID */}
                  <button
                    type="button"
                    id="menu-option-room-id"
                    onClick={() => openRoomMenuPanel('room_id')}
                    className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Hash className="w-3.5 h-3.5 text-[#78A88A] shrink-0" />
                      <span className="font-medium">Room ID</span>
                    </span>
                    <ArrowRight className="w-3 h-3 text-[#A9AEA2]" />
                  </button>

                  {/* 2. Members */}
                  <button
                    type="button"
                    id="menu-option-members"
                    onClick={() => openRoomMenuPanel('members')}
                    className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Users className="w-3.5 h-3.5 text-[#78A88A] shrink-0" />
                      <span className="font-medium">Members</span>
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#272D27] border border-[#41483E] text-[#EAE8DE] tabular-nums">
                      {safeParticipants.length}
                    </span>
                  </button>

                  {/* 3. Add Host (Main Host & Added Hosts Only) */}
                  {isHost && (
                    <button
                      type="button"
                      id="menu-option-add-host"
                      onClick={() => openRoomMenuPanel('add_host')}
                      className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Crown className="w-3.5 h-3.5 text-[#B58B69] shrink-0" />
                        <span className="font-medium">Add Host</span>
                      </span>
                      <ArrowRight className="w-3 h-3 text-[#A9AEA2]" />
                    </button>
                  )}

                  {/* 4. Private Chat (Main Host & Added Hosts Only) */}
                  {isHost && (
                    <button
                      type="button"
                      id="menu-option-private-chat"
                      onClick={() => openRoomMenuPanel('private_chat')}
                      className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5">
                        <Lock className="w-3.5 h-3.5 text-[#B58B69] shrink-0" />
                        <span className="font-medium">Private Chat</span>
                      </span>
                      {isInPrivateChat ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#362C24] border border-[#B58B69]/70 text-[#B58B69] font-semibold">
                          ON
                        </span>
                      ) : (
                        <ArrowRight className="w-3 h-3 text-[#A9AEA2]" />
                      )}
                    </button>
                  )}

                  {/* 5. Sound (ON / OFF) */}
                  <div
                    id="menu-option-sound"
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-[#EAE8DE]"
                  >
                    <span className="flex items-center gap-2.5">
                      {soundEnabled ? (
                        <Volume2 className="w-3.5 h-3.5 text-[#78A88A] shrink-0" />
                      ) : (
                        <VolumeX className="w-3.5 h-3.5 text-[#B58B69] shrink-0" />
                      )}
                      <span className="font-medium">Sound</span>
                    </span>
                    <div className="flex items-center rounded-md border border-[#41483E] overflow-hidden bg-[#272D27] shrink-0">
                      <button
                        type="button"
                        id="btn-sound-on"
                        onClick={() => onToggleSound?.(true)}
                        className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          soundEnabled
                            ? 'bg-[#78866B] text-[#181C17]'
                            : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                        }`}
                      >
                        ON
                      </button>
                      <button
                        type="button"
                        id="btn-sound-off"
                        onClick={() => onToggleSound?.(false)}
                        className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                          !soundEnabled
                            ? 'bg-[#B58B69] text-[#181C17]'
                            : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                        }`}
                      >
                        OFF
                      </button>
                    </div>
                  </div>

                  {/* 6. Add people */}
                  <button
                    type="button"
                    id="menu-option-add-people"
                    onClick={() => {
                      sounds.playClick();
                      setRoomMenuOpen(false);
                      setAddPeoplePanelOpen(true);
                    }}
                    className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <UserPlus className="w-3.5 h-3.5 text-[#78A88A] shrink-0" />
                      <span className="font-medium">Add people</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {isRoomLocked ? (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#362C24] border border-[#B58B69]/70 text-[#B58B69] font-medium">
                          Locked
                        </span>
                      ) : (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#272D27] border border-[#41483E] text-[#78A88A] font-semibold tabular-nums">
                          {availableOnlineUsers.length}
                        </span>
                      )}
                      <ArrowRight className="w-3 h-3 text-[#A9AEA2]" />
                    </span>
                  </button>

                  {/* 7. Lock the room (Main Host & Added Hosts Only) */}
                  {isHost && (
                    <div
                      id="menu-option-lock-room"
                      className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-[#EAE8DE]"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="flex items-center gap-2.5">
                          {isRoomLocked ? (
                            <Lock className="w-3.5 h-3.5 text-[#B58B69] shrink-0" />
                          ) : (
                            <Unlock className="w-3.5 h-3.5 text-[#A9AEA2] shrink-0" />
                          )}
                          <span className="font-medium truncate">Lock the room</span>
                        </span>
                      </div>

                      <div className="flex items-center rounded-md border border-[#41483E] overflow-hidden bg-[#272D27] shrink-0">
                        <button
                          type="button"
                          id="btn-room-lock-on"
                          onClick={() => {
                            sounds.playClick();
                            onToggleRoomLock?.(true);
                          }}
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                            isRoomLocked
                              ? 'bg-[#B58B69] text-[#181C17]'
                              : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                          }`}
                        >
                          ON
                        </button>
                        <button
                          type="button"
                          id="btn-room-lock-off"
                          onClick={() => {
                            sounds.playClick();
                            onToggleRoomLock?.(false);
                          }}
                          className={`px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors cursor-pointer ${
                            !isRoomLocked
                              ? 'bg-[#78866B] text-[#181C17]'
                              : 'text-[#A9AEA2] hover:text-[#EAE8DE]'
                          }`}
                        >
                          OFF
                        </button>
                      </div>
                    </div>
                  )}

                  {/* 8. Avatar (Select Profile Avatar) */}
                  <button
                    type="button"
                    id="menu-option-avatar"
                    onClick={() => openRoomMenuPanel('avatar')}
                    className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      {currentUserAvatarId && AVATAR_MAP[currentUserAvatarId] ? (
                        <span className="w-4 h-4 rounded-full overflow-hidden border border-[#78A88A]/60 shrink-0 block">
                          <AvatarArtwork avatarId={currentUserAvatarId} className="w-full h-full" />
                        </span>
                      ) : (
                        <UserCircle2 className="w-3.5 h-3.5 text-[#78A88A] shrink-0" />
                      )}
                      <span className="font-medium truncate">Avatar</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0">
                      {currentUserAvatarId && AVATAR_MAP[currentUserAvatarId] && (
                        <span className="text-[10px] text-[#A9AEA2]">
                          {AVATAR_MAP[currentUserAvatarId].label}
                        </span>
                      )}
                      <ArrowRight className="w-3 h-3 text-[#A9AEA2]" />
                    </span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {onLeaveRoom && (
            <button
              type="button"
              id="btn-leave-room"
              onClick={() => {
                sounds.playClick();
                setLeaveConfirmOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-md bg-[#30392F] hover:bg-[#3A4439] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] text-[11px] font-medium transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
              title="Exit room"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Exit</span>
            </button>
          )}

          <div className="w-7 h-7 rounded-md border border-[#41483E] flex items-center justify-center bg-[#30392F] shrink-0 hidden xs:flex">
            <div className="font-semibold text-xs text-[#78A88A]">Ω</div>
          </div>

          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-2">
              <h1 
                id="room-display-name"
                className="text-sm sm:text-base font-semibold text-[#EAE8DE] truncate"
              >
                {room.name || `${room.hostName}'s Room`}
              </h1>
            </div>
          </div>
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Room Locked Status Indicator (shown when host locks the room) */}
          {isRoomLocked && (
            <span
              id="room-locked-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#362C24] border border-[#B58B69]/70 text-[#B58B69] text-[11px] font-medium"
              title="Room is locked by the host. Inviting outside users is disabled."
            >
              <Lock className="w-3 h-3" />
              <span className="hidden sm:inline">Locked</span>
            </span>
          )}

          {/* Mobile participants toggle */}
          <button
            type="button"
            id="btn-toggle-mobile-drawer"
            onClick={() => {
              sounds.playClick();
              setMobileDrawerOpen(true);
            }}
            className="md:hidden px-2.5 py-1.5 rounded-md bg-[#30392F] hover:bg-[#3A4439] text-[#EAE8DE] border border-[#41483E] text-xs flex items-center gap-1.5 cursor-pointer"
            title="View participants & logs"
          >
            <Users className="w-3.5 h-3.5 text-[#78A88A]" />
            <span className="tabular-nums">{safeParticipants.length}</span>
          </button>

          {/* Main Host Burn Room button */}
          {isMainHost && (
            <button
              type="button"
              id="btn-burn-room"
              onClick={() => {
                setBurnModalOpen(true);
              }}
              className="border border-[#B58B69]/70 bg-[#362C24] hover:bg-[#44362C] py-1.5 px-3 text-[#EAE8DE] text-[11px] font-semibold tracking-wide rounded-md transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Flame className="w-3.5 h-3.5 text-[#B58B69]" />
              <span className="hidden sm:inline">Burn</span>
            </button>
          )}
        </div>
      </header>

      {/* 2. REAL-TIME LIVE VOICE CALL & VOLUME ADJUSTABLE BAR */}
      {room.liveVoiceEnabled && (
        <div 
          id="live-voice-transmission-bar"
          className="px-3 sm:px-6 py-2.5 border-b border-[#41483E] bg-[#272D27] flex flex-wrap items-center justify-between gap-3 shrink-0 z-20 relative"
        >
          {/* Left: Call Connection & Mic Status */}
          <div className="flex items-center gap-2.5">
            {!isLiveMicActive ? (
              <button
                type="button"
                id="btn-start-live-call"
                onClick={handleStartVoiceCall}
                className="flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17] transition-colors cursor-pointer"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                <span>Start Voice Call</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                {/* Active Call Status with duration */}
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#30392F] border border-[#78A88A]/60 text-[#EAE8DE] text-xs font-medium">
                  <span className="w-2 h-2 rounded-full bg-[#78A88A]" />
                  <span>Call Live</span>
                  <span className="text-[#A9AEA2] ml-1 tabular-nums">({formatCallDuration(callDurationSeconds)})</span>
                </div>

                {/* Mic Mute Toggle */}
                <button
                  type="button"
                  id="btn-toggle-live-mic"
                  onClick={handleToggleMute}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                    isLiveMicMuted
                      ? 'bg-[#362C24] text-[#EAE8DE] border-[#B58B69]/70 hover:bg-[#43362C]'
                      : 'bg-[#30392F] text-[#EAE8DE] border-[#78A88A]/50 hover:bg-[#384337]'
                  }`}
                  title={isLiveMicMuted ? 'Unmute microphone' : 'Mute microphone'}
                >
                  {isLiveMicMuted ? (
                    <>
                      <MicOff className="w-3.5 h-3.5 text-[#B58B69]" />
                      <span>Muted</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-3.5 h-3.5 text-[#78A88A]" />
                      <span>Mic On</span>
                    </>
                  )}
                </button>

                {/* End Voice Call Button */}
                <button
                  type="button"
                  id="btn-leave-live-call"
                  onClick={handleLeaveVoiceCall}
                  className="px-2.5 py-1 rounded-md bg-[#362C24] hover:bg-[#44362C] text-[#EAE8DE] border border-[#B58B69]/70 text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Leave voice call"
                >
                  <PhoneOff className="w-3.5 h-3.5 text-[#B58B69]" />
                  <span className="hidden sm:inline">End Call</span>
                </button>
              </div>
            )}

            {/* Speaking Status & Signal Indicator */}
            <div className="hidden md:flex items-center gap-2 text-xs text-[#A9AEA2]">
              {activeSpeakers.length > 0 ? (
                <span className="flex items-center gap-1.5 text-[#EAE8DE] bg-[#30392F] px-2.5 py-0.5 rounded-md border border-[#78A88A]/50">
                  <Volume2 className="w-3.5 h-3.5 text-[#78A88A]" />
                  <span>Speaking: {activeSpeakers.map((s) => `@${s.name}`).join(', ')}</span>
                </span>
              ) : (
                <span className="text-[#A9AEA2]">
                  {isLiveMicActive ? 'Listening for voices...' : 'Voice channel ready'}
                </span>
              )}

              {/* Distance-Immune Signal Status */}
              <div 
                className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors ${
                  isLiveMicActive 
                    ? 'bg-[#30392F] border-[#78A88A]/50 text-[#78A88A]' 
                    : 'bg-[#20251F] border-[#41483E] text-[#A9AEA2]'
                }`}
                title="Adaptive Jitter Buffer & Opus In-Band FEC Active for Lossless Long Distance Calling"
              >
                <Wifi className={`w-3 h-3 ${isLiveMicActive ? 'text-[#78A88A]' : 'text-[#A9AEA2]'}`} />
                <span className="font-medium">
                  {isLiveMicActive ? `${signalStats.quality} (${signalStats.jitterMs}ms)` : 'HD Audio'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Audio Visualizer & Adjustable Call Volume Controls */}
          <div className="flex items-center gap-3">
            {/* Visualizer Waveform Canvas */}
            <div className="flex items-center gap-1.5 bg-[#20251F] px-2 py-1 rounded-md border border-[#41483E]">
              <canvas
                ref={visualizerCanvasRef}
                width={120}
                height={18}
                className="rounded-sm"
              />
            </div>

            {/* Call Volume Adjustable Trigger & Popover */}
            <div className="relative">
              <button
                type="button"
                id="btn-voice-volume-adjuster"
                onClick={() => {
                  sounds.playClick();
                  setShowVolumeControl((prev) => !prev);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer border ${
                  callVolume === 0
                    ? 'bg-[#362C24] border-[#B58B69]/70 text-[#EAE8DE]'
                    : callVolume > 100
                    ? 'bg-[#30392F] border-[#78866B] text-[#EAE8DE]'
                    : 'bg-[#30392F] border-[#41483E] text-[#EAE8DE] hover:bg-[#384337]'
                }`}
                title="Adjust Voice Call Volume & Signal Booster"
              >
                {callVolume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#B58B69]" />
                ) : callVolume < 50 ? (
                  <Volume className="w-3.5 h-3.5 text-[#A9AEA2]" />
                ) : callVolume <= 100 ? (
                  <Volume1 className="w-3.5 h-3.5 text-[#78A88A]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#78A88A]" />
                )}
                <span className="tabular-nums">Vol: {callVolume}%</span>
                {longDistanceBooster && (
                  <Zap className="w-3 h-3 text-[#B58B69]" />
                )}
                <Sliders className="w-3 h-3 text-[#A9AEA2]" />
              </button>

              {/* Volume Adjustable Popover Card */}
              {showVolumeControl && (
                <div 
                  id="voice-call-volume-popover"
                  className="absolute right-0 top-full mt-2 w-80 p-4 bg-[#30392F] border border-[#41483E] rounded-lg shadow-xl z-50 animate-in fade-in zoom-in-95 duration-150"
                >
                  <div className="flex items-center justify-between mb-3 border-b border-[#41483E] pb-2">
                    <div className="flex items-center gap-1.5">
                      <Headphones className="w-3.5 h-3.5 text-[#78A88A]" />
                      <span className="text-xs font-semibold text-[#EAE8DE]">
                        Call Audio & Signal Booster
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowVolumeControl(false)}
                      className="text-[#A9AEA2] hover:text-[#EAE8DE] p-0.5 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Long Distance Signal Booster Toggle */}
                  <div className="mb-3 p-2.5 rounded-md bg-[#272D27] border border-[#41483E]">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Zap className={`w-3.5 h-3.5 ${longDistanceBooster ? 'text-[#B58B69]' : 'text-[#A9AEA2]'}`} />
                        <div>
                          <p className="text-xs font-semibold text-[#EAE8DE]">Long-Distance Booster</p>
                          <p className="text-[10px] text-[#A9AEA2]">Adaptive jitter buffer & leveling</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleToggleBooster}
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md border transition-colors cursor-pointer ${
                          longDistanceBooster
                            ? 'bg-[#78866B] text-[#181C17] border-[#78866B]'
                            : 'bg-[#20251F] text-[#A9AEA2] border-[#41483E]'
                        }`}
                      >
                        {longDistanceBooster ? 'ACTIVE' : 'OFF'}
                      </button>
                    </div>

                    {/* Signal stats row */}
                    <div className="mt-2 pt-2 border-t border-[#41483E] grid grid-cols-3 gap-1.5 text-[10px] text-center">
                      <div className="bg-[#20251F] p-1.5 rounded-md border border-[#41483E]/60">
                        <span className="text-[#A9AEA2] block text-[9px]">LATENCY</span>
                        <span className="text-[#EAE8DE] font-semibold tabular-nums">~{signalStats.latencyMs}ms</span>
                      </div>
                      <div className="bg-[#20251F] p-1.5 rounded-md border border-[#41483E]/60">
                        <span className="text-[#A9AEA2] block text-[9px]">JITTER</span>
                        <span className="text-[#78A88A] font-semibold tabular-nums">{signalStats.jitterMs}ms</span>
                      </div>
                      <div className="bg-[#20251F] p-1.5 rounded-md border border-[#41483E]/60">
                        <span className="text-[#A9AEA2] block text-[9px]">STREAM</span>
                        <span className="text-[#EAE8DE] font-semibold">48kHz HD</span>
                      </div>
                    </div>
                  </div>

                  {/* Volume Slider Level */}
                  <div className="space-y-2 mb-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#A9AEA2]">Voice Level</span>
                      <span className={`font-semibold tabular-nums ${callVolume > 100 ? 'text-[#78A88A]' : callVolume === 0 ? 'text-[#B58B69]' : 'text-[#EAE8DE]'}`}>
                        {callVolume}% {callVolume > 100 ? '(Boost)' : callVolume === 0 ? '(Muted)' : ''}
                      </span>
                    </div>

                    <input
                      type="range"
                      id="input-voice-call-volume"
                      min={0}
                      max={200}
                      step={5}
                      value={callVolume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      className="w-full h-1.5 bg-[#20251F] rounded-lg appearance-none cursor-pointer accent-[#78866B]"
                    />
                  </div>

                  {/* Quick Preset Buttons */}
                  <div className="grid grid-cols-5 gap-1 mb-3">
                    {[
                      { label: '0%', val: 0 },
                      { label: '50%', val: 50 },
                      { label: '100%', val: 100 },
                      { label: '150%', val: 150 },
                      { label: '200%', val: 200 },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => handleVolumeChange(preset.val)}
                        className={`py-1 text-[10px] font-semibold rounded-md border transition-colors cursor-pointer ${
                          callVolume === preset.val
                            ? 'bg-[#78866B] text-[#181C17] border-[#78866B]'
                            : 'bg-[#272D27] hover:bg-[#2F372E] text-[#A9AEA2] hover:text-[#EAE8DE] border-[#41483E]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {/* Test Audio Feedback Button */}
                  <div className="pt-2 border-t border-[#41483E] flex items-center justify-between">
                    <button
                      type="button"
                      id="btn-test-call-volume"
                      onClick={handleTestVolumeChime}
                      className="px-2.5 py-1.5 bg-[#272D27] hover:bg-[#2F372E] border border-[#41483E] rounded-md text-xs text-[#EAE8DE] flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Volume2 className={`w-3.5 h-3.5 text-[#78A88A] ${testingVolume ? 'animate-bounce' : ''}`} />
                      <span>Test Audio Volume</span>
                    </button>

                    <span className="text-[10px] text-[#A9AEA2]">Auto-saved</span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. MAIN FULL-SCREEN WORKSPACE: CHAT AREA + RIGHT PARTICIPANTS SIDEBAR */}
      <div className="flex-1 min-h-0 w-full flex overflow-hidden">
        {/* LEFT / CENTER: CHAT MESSAGES & COMPOSER */}
        <div className="flex-1 min-w-0 flex flex-col h-full bg-[#20251F] relative overflow-hidden">
          {/* Scrollable Messages Area — Deep Charcoal Main Background */}
          <div 
            id="chat-messages-container"
            className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 bg-[#20251F] flex flex-col"
          >
            {safeMessages.length === 0 ? (
              <div className="flex-1" />
            ) : (
              /* Clean Flat Message Stream (Reference Pic 3) */
              <div className="space-y-4 flex-1 select-text">
                {safeMessages.map((msg) => {
                  const isMe = msg.senderId === currentUserId;
                  const isPrivateMsg = Boolean(msg.isPrivate);
                  const isMaskedForMe =
                    isPrivateMsg &&
                    (Boolean(msg.isMaskedPrivate) ||
                      (msg.senderId !== currentUserId &&
                        !msg.privateMemberIds?.includes(currentUserId)));
                  const liveSender = safeParticipants.find((p) => p.id === msg.senderId);
                  const senderAvatarId = liveSender ? liveSender.avatar : msg.senderAvatar;

                  return (
                    <div
                      key={msg.id}
                      id={`message-bubble-${msg.id}`}
                      className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : 'flex-row'} group animate-in fade-in duration-150`}
                    >
                      {/* Sender Profile Avatar */}
                      <div className="pt-0.5 shrink-0">
                        <UserAvatar
                          avatarId={senderAvatarId}
                          name={isMe ? currentUserDisplayName : msg.senderName}
                          size="sm"
                          isHost={msg.isHost}
                        />
                      </div>

                      <div className={`flex flex-col min-w-0 max-w-[82%] sm:max-w-md md:max-w-lg ${isMe ? 'items-end' : 'items-start'}`}>
                      {/* Sender Meta Info & 1-Click Copy */}
                      <div className={`flex items-center gap-2 mb-1 px-1 ${isMe ? 'flex-row-reverse' : 'justify-between'}`}>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#A9AEA2] flex-wrap">
                          <span className="font-semibold text-[#EAE8DE]">{isMe ? 'You' : msg.senderName}</span>
                          {msg.isHost && (
                            <span className="text-[10px] text-[#B58B69] font-medium">
                              Host
                            </span>
                          )}
                          {isPrivateMsg && (
                            <span
                              className={`inline-flex items-center gap-0.5 text-[10px] font-medium ${
                                isMaskedForMe ? 'text-[#A9AEA2]' : 'text-[#B58B69]'
                              }`}
                            >
                              <Lock className="w-2.5 h-2.5" />
                              <span>Private</span>
                            </span>
                          )}
                          <span>·</span>
                          <span className="tabular-nums">
                            {new Date(msg.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>

                        {/* Fast Copy Action Button (hidden for masked private messages) */}
                        {!isMaskedForMe && (
                          <button
                            type="button"
                            id={`btn-copy-msg-${msg.id}`}
                            onClick={() => handleCopyMessage(msg)}
                            className={`opacity-0 group-hover:opacity-100 transition-opacity px-1.5 py-0.5 rounded-md flex items-center gap-1 text-[10px] cursor-pointer border ${
                              copiedMessageId === msg.id
                                ? 'bg-[#30392F] text-[#78A88A] border-[#78A88A]/60 opacity-100'
                                : 'bg-[#272D27] hover:bg-[#30392F] text-[#A9AEA2] hover:text-[#EAE8DE] border-[#41483E]'
                            }`}
                            title="Copy message to clipboard [Ctrl+C]"
                          >
                            {copiedMessageId === msg.id ? (
                              <>
                                <Check className="w-2.5 h-2.5 text-[#78A88A]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-2.5 h-2.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>

                      {/* Message Bubble Box */}
                      {isMaskedForMe ? (
                        <div className="px-4 py-2.5 rounded-xl border bg-[#272D27] border-[#41483E] text-[#A9AEA2] select-none">
                          <p className="text-xs sm:text-sm font-mono tracking-[0.18em] break-all">
                            {msg.text && /^\.+$/.test(msg.text) ? msg.text : '.................'}
                          </p>
                        </div>
                      ) : (
                        <div
                          className={`px-4 py-2.5 border transition-colors ${
                            isPrivateMsg
                              ? isMe
                                ? 'bg-[#3A3229] border-[#B58B69]/70 text-[#EAE8DE] rounded-xl rounded-tr-sm'
                                : 'bg-[#352F27] border-[#B58B69]/50 text-[#EAE8DE] rounded-xl rounded-tl-sm'
                              : isMe
                              ? 'bg-[#4B5C45] border-[#78866B]/60 text-[#EAE8DE] rounded-xl rounded-tr-sm'
                              : 'bg-[#30392F] border-[#41483E] text-[#EAE8DE] rounded-xl rounded-tl-sm'
                          }`}
                        >
                          {/* 1. Attached Image */}
                          {msg.imageUrl && (
                            <div className="mb-2 relative rounded-lg overflow-hidden border border-[#41483E] bg-[#20251F]">
                              <img
                                src={msg.imageUrl}
                                alt="Attachment"
                                onClick={() => setLightboxImage(msg.imageUrl || null)}
                                className="max-h-72 w-full object-contain cursor-zoom-in hover:opacity-90 transition-opacity"
                              />
                            </div>
                          )}

                          {/* 2. Attached Voice Note Message */}
                          {msg.audioUrl && (
                            <div className="flex items-center gap-3 py-1.5 px-2.5 rounded-lg bg-[#272D27] border border-[#41483E] my-1">
                              <button
                                type="button"
                                onClick={() => handlePlayVoiceMessage(msg.id, msg.audioUrl!)}
                                className="w-8 h-8 rounded-full bg-[#78866B] hover:bg-[#869578] text-[#181C17] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                              >
                                {playingAudioId === msg.id ? (
                                  <Pause className="w-3.5 h-3.5 fill-[#181C17]" />
                                ) : (
                                  <Play className="w-3.5 h-3.5 fill-[#181C17] ml-0.5" />
                                )}
                              </button>
                              <div className="flex-1 min-w-0">
                                <div className="text-xs text-[#EAE8DE] font-medium flex items-center gap-1.5">
                                  <Volume2 className="w-3.5 h-3.5 text-[#78A88A]" />
                                  <span>Voice Memo</span>
                                </div>
                                <div className="text-[11px] text-[#A9AEA2] tabular-nums">
                                  {msg.audioDuration ? `${msg.audioDuration}s` : 'Audio clip'}
                                </div>
                              </div>
                            </div>
                          )}

                          {/* 3. Attached Document / PDF */}
                          {msg.documentUrl && (
                            <div className="my-1.5 p-3 rounded-lg bg-[#272D27] border border-[#41483E] hover:border-[#78866B] transition-colors group/doc">
                              <div className="flex items-start gap-3">
                                {/* File Badge Icon */}
                                <div className={`w-10 h-10 rounded-md border flex flex-col items-center justify-center shrink-0 ${getFileBadge(msg.fileName, msg.fileType).color}`}>
                                  <FileText className="w-4 h-4" />
                                  <span className="text-[7px] font-bold tracking-tight uppercase leading-none mt-0.5">
                                    {getFileBadge(msg.fileName, msg.fileType).label}
                                  </span>
                                </div>

                                {/* File Info */}
                                <div className="flex-1 min-w-0">
                                  <p className="text-xs font-semibold text-[#EAE8DE] truncate" title={msg.fileName || 'Document'}>
                                    {msg.fileName || 'Untitled Document'}
                                  </p>
                                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-[#A9AEA2]">
                                    <span>{formatFileSize(msg.fileSize)}</span>
                                    <span>·</span>
                                    <span className="text-[#78A88A]">Attachment</span>
                                  </div>
                                </div>
                              </div>

                              {/* Document Action Buttons */}
                              <div className="mt-2.5 pt-2 border-t border-[#41483E] flex items-center gap-2">
                                {/* Preview in App if PDF or text */}
                                {(msg.fileName?.toLowerCase().endsWith('.pdf') || msg.fileType?.includes('pdf') || msg.fileType?.includes('text')) && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDocument({
                                      url: msg.documentUrl!,
                                      name: msg.fileName || 'Document.pdf',
                                      size: msg.fileSize,
                                      type: msg.fileType,
                                    })}
                                    className="flex-1 py-1.5 px-2.5 bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] rounded-md text-xs text-[#EAE8DE] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#78A88A]" />
                                    <span>Preview</span>
                                  </button>
                                )}

                                {/* Direct Download */}
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDocument(msg.documentUrl!, msg.fileName || 'document')}
                                  className="flex-1 py-1.5 px-2.5 bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {/* 4. Text Message Content */}
                          {msg.text && (
                            <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words select-text">
                              {msg.text}
                            </p>
                          )}
                        </div>
                      )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Typing Indicator Bar */}
          {typingPeers.length > 0 && (
            <div className="px-4 py-1.5 text-xs text-[#78A88A] bg-[#272D27] border-t border-[#41483E] flex items-center gap-2 shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-[#78A88A]" />
              <span>
                {typingPeers.join(', ')} {typingPeers.length === 1 ? 'is' : 'are'} typing...
              </span>
            </div>
          )}

          {/* Image Upload Preview */}
          {selectedImage && (
            <div className="px-4 py-2.5 bg-[#272D27] border-t border-[#41483E] flex items-center gap-3 shrink-0">
              <div className="relative w-14 h-14 rounded-md overflow-hidden border border-[#78866B]">
                <img src={selectedImage} alt="Upload preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setSelectedImage(null);
                    setLastPastedSource(null);
                  }}
                  className="absolute top-0 right-0 p-0.5 bg-[#20251F]/90 text-[#EAE8DE] rounded-bl-md cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
              <div className="text-xs text-[#A9AEA2] flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[#EAE8DE]">Image attached</span>
                  {lastPastedSource === 'clipboard' && (
                    <span className="text-[10px] bg-[#30392F] border border-[#41483E] text-[#78A88A] px-1.5 py-0.5 rounded-md font-medium">
                      Pasted from Clipboard
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#A9AEA2]">Press Enter or Send to share</p>
              </div>
            </div>
          )}

          {/* Document / PDF Upload Preview */}
          {selectedDocument && (
            <div className="px-4 py-2.5 bg-[#272D27] border-t border-[#41483E] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-10 h-10 rounded-md border flex flex-col items-center justify-center shrink-0 ${getFileBadge(selectedDocument.name, selectedDocument.type).color}`}>
                  <FileText className="w-4 h-4" />
                  <span className="text-[6px] font-bold uppercase mt-0.5">
                    {getFileBadge(selectedDocument.name, selectedDocument.type).label}
                  </span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-[#EAE8DE] truncate" title={selectedDocument.name}>
                      {selectedDocument.name}
                    </p>
                    {lastPastedSource === 'clipboard' && (
                      <span className="text-[10px] bg-[#30392F] border border-[#41483E] text-[#78A88A] px-1.5 py-0.5 rounded-md font-medium shrink-0">
                        Pasted from Clipboard
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[#A9AEA2]">
                    {formatFileSize(selectedDocument.size)} · Ready to send
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedDocument(null);
                  setLastPastedSource(null);
                }}
                className="p-1.5 bg-[#30392F] hover:bg-[#3A4439] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] rounded-md cursor-pointer transition-colors"
                title="Remove attached document"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* BOTTOM COMPOSER BAR */}
          <div 
            id="chat-composer-bar"
            className="p-3 sm:p-4 bg-[#272D27] border-t border-[#41483E] shrink-0"
          >
            {isRecordingVoice ? (
              /* Voice Recording In-Progress Bar */
              <div className="flex items-center justify-between gap-3 bg-[#362C24] border border-[#B58B69]/70 px-4 py-2.5 rounded-lg">
                <div className="flex items-center gap-2 text-[#EAE8DE] text-xs font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#B58B69]" />
                  <span>Recording voice note ({recordingSeconds}s)</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.stopRecording().catch(() => {});
                      setIsRecordingVoice(false);
                    }}
                    className="px-2.5 py-1 text-xs text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVoiceRecording}
                    className="px-3 py-1 bg-[#B58B69] hover:bg-[#C39A79] text-[#181C17] text-xs font-semibold rounded-md cursor-pointer transition-colors"
                  >
                    Send Note
                  </button>
                </div>
              </div>
            ) : (
              /* Standard Text / Image / Document / System Emoji Composer */
              <div className="flex items-center gap-2">
                {/* Always-mounted hidden file inputs */}
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept="image/*"
                  className="hidden"
                />
                <input
                  type="file"
                  ref={docInputRef}
                  onChange={handleDocumentSelect}
                  accept=".pdf,.doc,.docx,.txt,.rtf,.csv,.xlsx,.xls,.ppt,.pptx,.zip,.rar,.7z,.tar,.gz,.json,.md,.xml,.epub,application/*,text/*"
                  className="hidden"
                />

                {/* 1. Left '+' Action Menu Button with Vertical Options */}
                <div ref={plusMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    id="btn-composer-plus"
                    onClick={() => {
                      sounds.playClick();
                      setPlusMenuOpen((prev) => !prev);
                    }}
                    aria-expanded={plusMenuOpen}
                    aria-haspopup="menu"
                    className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      plusMenuOpen
                        ? 'bg-[#78866B] text-[#181C17] border-[#78866B]'
                        : 'bg-[#30392F] hover:bg-[#3A4439] text-[#EAE8DE] border-[#41483E]'
                    }`}
                    title="Attach or insert"
                  >
                    <Plus
                      className={`w-4 h-4 transition-transform duration-150 ${
                        plusMenuOpen ? 'rotate-45' : ''
                      }`}
                    />
                  </button>

                  {plusMenuOpen && (
                    <div
                      id="composer-plus-menu"
                      role="menu"
                      className="absolute left-0 bottom-full mb-2 w-48 bg-[#30392F] border border-[#41483E] rounded-lg shadow-xl z-50 overflow-hidden py-1 divide-y divide-[#41483E]/60"
                    >
                      {/* 1. Photo Upload */}
                      <button
                        type="button"
                        role="menuitem"
                        id="btn-attach-image"
                        onClick={() => {
                          sounds.playClick();
                          setPlusMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className={`w-full px-3 py-2.5 text-left text-xs hover:bg-[#272D27] flex items-center gap-2.5 transition-colors cursor-pointer ${
                          selectedImage ? 'text-[#78A88A]' : 'text-[#EAE8DE]'
                        }`}
                        title="Upload Photo"
                      >
                        <ImageIcon className="w-4 h-4 shrink-0 text-[#A9AEA2]" />
                        <span className="font-medium">Photo</span>
                      </button>

                      {/* 2. Document Upload */}
                      <button
                        type="button"
                        role="menuitem"
                        id="btn-attach-document"
                        onClick={() => {
                          sounds.playClick();
                          setPlusMenuOpen(false);
                          docInputRef.current?.click();
                        }}
                        className={`w-full px-3 py-2.5 text-left text-xs hover:bg-[#272D27] flex items-center gap-2.5 transition-colors cursor-pointer ${
                          selectedDocument ? 'text-[#78A88A]' : 'text-[#EAE8DE]'
                        }`}
                        title="Upload Document or PDF"
                      >
                        <Paperclip className="w-4 h-4 shrink-0 text-[#A9AEA2]" />
                        <span className="font-medium">Document</span>
                      </button>

                      {/* 3. Copy & Paste Upload */}
                      <button
                        type="button"
                        role="menuitem"
                        id="btn-paste-clipboard"
                        onClick={() => {
                          setPlusMenuOpen(false);
                          handlePasteFromClipboard();
                        }}
                        className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center gap-2.5 transition-colors cursor-pointer"
                        title="Paste from Clipboard (Text or Image) [Ctrl+V]"
                      >
                        <ClipboardPaste className="w-4 h-4 shrink-0 text-[#A9AEA2]" />
                        <span className="font-medium">Copy &amp; Paste</span>
                      </button>

                      {/* 4. Native System Keyboard Emoji */}
                      <button
                        type="button"
                        role="menuitem"
                        id="btn-toggle-emoji"
                        onClick={handleOpenSystemEmojiKeyboard}
                        className="w-full px-3 py-2.5 text-left text-xs text-[#EAE8DE] hover:bg-[#272D27] flex items-center gap-2.5 transition-colors cursor-pointer"
                        title="Use System Keyboard Emojis"
                      >
                        <Smile className="w-4 h-4 shrink-0 text-[#A9AEA2]" />
                        <span className="font-medium">Emoji</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* 2. Message Text Input with Direct Paste Interception */}
                <div className="flex-1 relative">
                  <input
                    type="text"
                    ref={chatInputRef}
                    id="input-chat-message"
                    value={inputText}
                    onChange={handleInputChange}
                    onKeyDown={handleKeyDown}
                    onPaste={handleInputPaste}
                    placeholder={
                      isInPrivateChat
                        ? `Private chat with ${privateChatPeerNames.join(', ') || 'selected members'} (others see ....)...`
                        : selectedImage && lastPastedSource === 'clipboard'
                        ? 'Image pasted! Add a caption or press Send...'
                        : selectedDocument
                        ? `Add a message about ${selectedDocument.name}...`
                        : 'Your message...'
                    }
                    className={`w-full h-10 px-3.5 bg-[#20251F] border rounded-lg text-xs sm:text-sm text-[#EAE8DE] outline-none transition-colors ${
                      isInPrivateChat
                        ? 'border-[#B58B69]/70 focus:border-[#B58B69] placeholder-[#B58B69]/70'
                        : 'border-[#41483E] focus:border-[#78866B] placeholder-[#A9AEA2]/60'
                    }`}
                  />
                </div>

                {/* 6. Voice Note Recording Button */}
                <button
                  type="button"
                  id="btn-record-voice-note"
                  onClick={handleToggleVoiceRecording}
                  className="w-10 h-10 rounded-lg bg-[#30392F] hover:bg-[#3A4439] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                  title="Record Voice Memo"
                >
                  <Mic className="w-4 h-4" />
                </button>

                {/* 7. Send Button */}
                <button
                  type="submit"
                  id="btn-send-message"
                  onClick={handleSend}
                  disabled={!inputText.trim() && !selectedImage && !selectedDocument}
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                    isInPrivateChat
                      ? 'bg-[#B58B69] hover:bg-[#C39A79] text-[#181C17]'
                      : 'bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17]'
                  }`}
                  title={isInPrivateChat ? 'Send Private Message [Enter]' : 'Send Message [Enter]'}
                >
                  <Send className="w-4 h-4 ml-0.5 text-[#181C17]" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: PERMANENT LIVE PARTICIPANTS & ACTIVITY SIDEBAR (Desktop) */}
        <aside 
          id="chat-participants-sidebar"
          className="hidden md:flex md:w-72 lg:w-80 flex-col bg-[#272D27] border-l border-[#41483E] shrink-0 select-none h-full"
        >
          {/* Sidebar Top Header */}
          <div className="p-4 border-b border-[#41483E] flex items-center justify-between bg-[#272D27]">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#78A88A]" />
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#30392F] border border-[#41483E] text-[#78A88A] font-medium tabular-nums">
              {safeParticipants.length} online
            </span>
          </div>

          {/* Active Participants List — Subtle Member Cards with Natural Green Online Indicators */}
          <div
            className="flex-1 overflow-y-auto p-3 space-y-2"
            onClick={() => setLongPressTargetId(null)}
          >
            <div className="flex items-center justify-between text-[11px] text-[#A9AEA2] mb-1 px-1">
              <span>Members ({safeParticipants.length})</span>
              {isHost && <span className="text-[10px] text-[#A9AEA2]">Hold card</span>}
            </div>

            {safeParticipants.map((p) => {
              const isMe = p.id === currentUserId;
              const isSpeaking = p.isSpeaking || (isMe && isLocalSpeaking);
              const isTargetMainHost = Boolean(room.hostId && p.id === room.hostId);
              const isMemberInPrivate = Boolean(activePrivateChat?.memberIds.includes(p.id));
              const manageable = canManageParticipant(p);
              const showMiniActions = manageable && longPressTargetId === p.id;

              return (
                <div
                  key={p.id}
                  id={`sidebar-participant-${p.id}`}
                  onPointerDown={() => handleMemberLongPressStart(p)}
                  onPointerUp={handleMemberLongPressCancel}
                  onPointerLeave={handleMemberLongPressCancel}
                  onPointerCancel={handleMemberLongPressCancel}
                  onContextMenu={(e) => {
                    if (manageable) {
                      e.preventDefault();
                      sounds.playClick();
                      setLongPressTargetId((prev) => (prev === p.id ? null : p.id));
                    }
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className={`p-3 rounded-lg border transition-colors ${
                    manageable ? 'cursor-pointer hover:border-[#78866B]' : ''
                  } ${
                    isSpeaking
                      ? 'bg-[#30392F] border-[#78A88A] text-[#EAE8DE]'
                      : p.isHost
                      ? 'bg-[#30392F] border-[#78866B]/60 text-[#EAE8DE]'
                      : 'bg-[#30392F] border-[#41483E] text-[#EAE8DE]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <UserAvatar
                          avatarId={p.avatar}
                          name={p.name}
                          size="sm"
                          isHost={p.isHost}
                          isSpeaking={isSpeaking}
                        />
                        <span
                          className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#78A88A] border-2 border-[#30392F]"
                          title="Online"
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold text-[#EAE8DE] truncate max-w-[104px]">
                            {p.name}
                          </span>
                          {isTargetMainHost ? (
                            <span className="text-[10px] text-[#B58B69] font-medium">
                              Main
                            </span>
                          ) : p.isHost ? (
                            <span className="text-[10px] text-[#B58B69] font-medium">
                              Host
                            </span>
                          ) : null}
                          {isMe && (
                            <span className="text-[10px] text-[#A9AEA2]">
                              (You)
                            </span>
                          )}
                          {isMemberInPrivate && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B58B69]">
                              <Lock className="w-2.5 h-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#A9AEA2] flex items-center gap-1.5 tabular-nums">
                          {isSpeaking ? (
                            <span className="text-[#78A88A] font-medium">Speaking</span>
                          ) : (
                            <span>
                              {formatMemberActiveDuration(p.joinedAt, nowTick)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Mic / Voice status */}
                    <div className="shrink-0">
                      {isSpeaking ? (
                        <span className="flex items-center gap-1 text-[10px] text-[#78A88A] bg-[#272D27] border border-[#78A88A]/50 px-1.5 py-0.5 rounded-md">
                          <Volume2 className="w-3 h-3" />
                        </span>
                      ) : p.isMuted ? (
                        <MicOff className="w-3.5 h-3.5 text-[#A9AEA2]/70" />
                      ) : (
                        <span className="block w-2 h-2 rounded-full bg-[#78A88A]" title="Connected" />
                      )}
                    </div>
                  </div>

                  {/* Mini Horizontal Long-Press Action Bar (Add Admin | Kick) */}
                  {showMiniActions && (
                    <div
                      id={`sidebar-mini-actions-${p.id}`}
                      className="mt-2.5 pt-2 border-t border-[#41483E] flex items-center justify-end gap-1.5 animate-in fade-in duration-150"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {!p.isHost && onAddHost && (
                        <button
                          type="button"
                          onClick={() => {
                            sounds.playClick();
                            onAddHost(p.id);
                            setLongPressTargetId(null);
                          }}
                          className="px-2 py-1 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <UserPlus className="w-3 h-3" />
                          <span>Add Admin</span>
                        </button>
                      )}
                      {onKickMember && (
                        <button
                          type="button"
                          onClick={() => {
                            sounds.playClick();
                            onKickMember(p.id);
                            setLongPressTargetId(null);
                          }}
                          className="px-2 py-1 rounded-md bg-[#362C24] hover:bg-[#43362C] border border-[#B58B69]/70 text-[#EAE8DE] text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <UserX className="w-3 h-3 text-[#B58B69]" />
                          <span>Kick</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setLongPressTargetId(null)}
                        className="p-1 rounded-md bg-[#272D27] hover:bg-[#2F362E] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] cursor-pointer"
                        title="Close"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Real-time Join / Leave Live Activity Stream */}
          <div 
            id="chat-live-activity-stream"
            className="h-44 border-t border-[#41483E] bg-[#20251F] p-3 flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5 text-[11px] text-[#A9AEA2] font-medium">
                <Activity className="w-3.5 h-3.5 text-[#78A88A]" />
                <span>Activity</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 text-[11px] pr-1">
              {eventLogs.length === 0 ? (
                <div className="text-[#A9AEA2]/70 text-center py-4 text-[11px]">
                  No recent events
                </div>
              ) : (
                eventLogs.map((log) => (
                  <div 
                    key={log.id} 
                    className="flex items-start gap-1.5 text-[#A9AEA2] py-0.5 leading-snug"
                  >
                    <span className="text-[#A9AEA2]/70 shrink-0 tabular-nums font-mono text-[10px]">
                      [{new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}]
                    </span>
                    <span className={log.type === 'join' ? 'text-[#78A88A]' : log.type === 'leave' ? 'text-[#B58B69]' : 'text-[#EAE8DE]'}>
                      {log.message}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Drawer (Visible on small screens when triggered) */}
      <ParticipantDrawer
        isOpen={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        participants={safeParticipants}
        currentUserId={currentUserId}
        mainHostId={room.hostId}
        isHost={isHost}
        isMainHost={isMainHost}
        roomName={room.name}
        privateMemberIds={activePrivateChat?.memberIds || []}
        onAddHost={onAddHost}
        onKickMember={onKickMember}
      />

      {/* Host Burn Confirmation Modal */}
      <BurnConfirmationModal
        isOpen={burnModalOpen}
        onClose={() => setBurnModalOpen(false)}
        onConfirmBurn={onBurnRoom}
        roomName={room.name}
      />

      {/* Fullscreen Image Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/90 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <img
              src={lightboxImage}
              alt="Fullscreen attachment"
              className="max-w-full max-h-[85vh] object-contain rounded-lg border border-[#41483E]"
            />
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute top-2 right-2 p-2 bg-[#30392F] hover:bg-[#3A4439] text-[#EAE8DE] rounded-md transition-colors cursor-pointer border border-[#41483E]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* In-App Document & PDF Viewer Modal */}
      {previewDocument && (
        <div 
          className="fixed inset-0 z-50 bg-[#20251F]/90 flex flex-col items-center justify-center p-2 sm:p-6 animate-in fade-in duration-200 select-none"
          onClick={() => setPreviewDocument(null)}
        >
          <div 
            className="w-full max-w-5xl h-[90vh] bg-[#30392F] border border-[#41483E] rounded-xl flex flex-col shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Header */}
            <div className="p-3 sm:p-4 bg-[#272D27] border-b border-[#41483E] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className={`p-2 rounded-md border shrink-0 ${getFileBadge(previewDocument.name, previewDocument.type).color}`}>
                  <FileText className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-semibold text-[#EAE8DE] truncate">{previewDocument.name}</h3>
                  <p className="text-[11px] text-[#A9AEA2]">
                    {formatFileSize(previewDocument.size)} · Document Viewer
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadDocument(previewDocument.url, previewDocument.name)}
                  className="px-3 py-1.5 bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Download copy to device"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </button>
                <a
                  href={previewDocument.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#EAE8DE] text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="Open in new window"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">New Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDocument(null)}
                  className="p-1.5 bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] rounded-md cursor-pointer transition-colors"
                  title="Close viewer (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Document Body */}
            <div className="flex-1 bg-[#20251F] p-1 sm:p-2 overflow-hidden flex flex-col items-center justify-center">
              {previewDocument.name.toLowerCase().endsWith('.pdf') || previewDocument.type?.includes('pdf') ? (
                <iframe
                  src={previewDocument.url}
                  className="w-full h-full border-0 rounded-md bg-white"
                  title={previewDocument.name}
                />
              ) : (
                <div className="text-center p-8 space-y-4">
                  <FileText className="w-14 h-14 text-[#78A88A] mx-auto" />
                  <div>
                    <p className="text-[#EAE8DE] font-semibold text-sm">{previewDocument.name}</p>
                    <p className="text-[#A9AEA2] text-xs mt-1">
                      This file format is available for direct download.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadDocument(previewDocument.url, previewDocument.name)}
                    className="px-4 py-2 bg-[#78866B] hover:bg-[#869578] text-[#181C17] font-semibold text-xs rounded-md inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download File ({formatFileSize(previewDocument.size)})</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ROOM MENU PANELS (1. Room ID | 2. Members | 3. Add Host | 4. Private Chat) */}
      {activeRoomPanel && (
        <div
          id="room-menu-panel-backdrop"
          className="fixed inset-0 z-50 bg-[#20251F]/80 flex items-center justify-center p-4"
          onClick={() => {
            setActiveRoomPanel(null);
            setLongPressTargetId(null);
          }}
        >
          {/* PANEL 1: ROOM ID & LINK */}
          {activeRoomPanel === 'room_id' && (
            <div
              id="panel-room-id"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 relative"
            >
              {/* Small X button in top-right */}
              <button
                type="button"
                id="btn-close-panel-room-id"
                onClick={() => setActiveRoomPanel(null)}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] flex items-center justify-center transition-colors cursor-pointer"
                title="Close"
                aria-label="Close Room ID"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center gap-2.5 pr-12">
                <Hash className="w-4 h-4 text-[#78A88A]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#EAE8DE]">Room ID & Share Link</h3>
                  <p className="text-[11px] text-[#A9AEA2]">{room.name}</p>
                </div>
              </div>

              <div className="p-4 space-y-4">
                {/* Room ID */}
                <div className="space-y-1.5">
                  <label className="text-xs text-[#A9AEA2] block">Room ID</label>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 px-3 py-2 bg-[#272D27] border border-[#41483E] rounded-md text-xs text-[#EAE8DE] font-mono font-semibold truncate select-all">
                      {room.id}
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyRoomId}
                      className="px-3 py-2 bg-[#272D27] hover:bg-[#2F362E] border border-[#41483E] rounded-md text-xs font-medium text-[#EAE8DE] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                    >
                      {copiedRoomId ? <Check className="w-3.5 h-3.5 text-[#78A88A]" /> : <Copy className="w-3.5 h-3.5 text-[#A9AEA2]" />}
                      <span>{copiedRoomId ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Room Code (if present) */}
                {room.code && (
                  <div className="space-y-1.5">
                    <label className="text-xs text-[#A9AEA2] block">Join Code</label>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 px-3 py-2 bg-[#272D27] border-b-2 border-[#78866B] border-t border-x border-t-[#41483E] border-x-[#41483E] rounded-md text-sm text-[#EAE8DE] font-mono font-bold tracking-[0.25em] select-all">
                        {room.code}
                      </div>
                      <button
                        type="button"
                        onClick={handleCopyRoomCode}
                        className="px-3 py-2 bg-[#272D27] hover:bg-[#2F362E] border border-[#41483E] rounded-md text-xs font-medium text-[#EAE8DE] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                      >
                        {copiedRoomCode ? <Check className="w-3.5 h-3.5 text-[#78A88A]" /> : <Copy className="w-3.5 h-3.5 text-[#A9AEA2]" />}
                        <span>{copiedRoomCode ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Shareable Room Link */}
                <div className="space-y-1.5">
                  <label className="text-xs text-[#A9AEA2] block">Room Link</label>
                  <div className="px-3 py-2 bg-[#272D27] border border-[#41483E] rounded-md text-xs font-mono text-[#EAE8DE] break-all select-all">
                    {`${window.location.origin}/r/${room.id}`}
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="flex-1 py-2 px-3 bg-[#272D27] hover:bg-[#2F362E] border border-[#41483E] rounded-md text-xs font-medium text-[#EAE8DE] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedLink ? <Check className="w-3.5 h-3.5 text-[#78A88A]" /> : <Copy className="w-3.5 h-3.5 text-[#A9AEA2]" />}
                      <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleShareRoomLink}
                      className="flex-1 py-2 px-3 bg-[#78866B] hover:bg-[#869578] text-[#181C17] rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>{shareStatus || 'Share Link'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PANEL 2: MEMBERS (with live active duration timers + long-press mini horizontal Add Admin / Kick bar) */}
          {activeRoomPanel === 'members' && (
            <div
              id="panel-members"
              onClick={(e) => {
                e.stopPropagation();
                setLongPressTargetId(null);
              }}
              className="w-full max-w-md bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[82vh] animate-in fade-in zoom-in-95 duration-150 relative"
            >
              {/* Small X button in top-right */}
              <button
                type="button"
                id="btn-close-panel-members"
                onClick={() => {
                  setActiveRoomPanel(null);
                  setLongPressTargetId(null);
                }}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] flex items-center justify-center transition-colors cursor-pointer z-10"
                title="Close"
                aria-label="Close Members"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center gap-2.5 pr-12 shrink-0">
                <Users className="w-4 h-4 text-[#78A88A]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#EAE8DE]">
                    Room Members ({safeParticipants.length})
                  </h3>
                  <p className="text-[11px] text-[#A9AEA2]">
                    {isHost ? 'Hold a member card for Add Admin / Kick' : 'Live room presence & active time'}
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2 select-none">
                {safeParticipants.map((p) => {
                  const isMe = p.id === currentUserId;
                  const isTargetMainHost = Boolean(room.hostId && p.id === room.hostId);
                  const isMemberInPrivate = Boolean(activePrivateChat?.memberIds.includes(p.id));
                  const manageable = canManageParticipant(p);
                  const showMiniActions = manageable && longPressTargetId === p.id;

                  return (
                    <div
                      key={p.id}
                      id={`members-modal-item-${p.id}`}
                      onPointerDown={() => handleMemberLongPressStart(p)}
                      onPointerUp={handleMemberLongPressCancel}
                      onPointerLeave={handleMemberLongPressCancel}
                      onPointerCancel={handleMemberLongPressCancel}
                      onContextMenu={(e) => {
                        if (manageable) {
                          e.preventDefault();
                          sounds.playClick();
                          setLongPressTargetId((prev) => (prev === p.id ? null : p.id));
                        }
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className={`p-3 rounded-lg border transition-colors ${
                        manageable ? 'cursor-pointer hover:border-[#78866B]' : ''
                      } ${
                        p.isHost
                          ? 'bg-[#272D27] border-[#78866B]/60'
                          : 'bg-[#272D27] border-[#41483E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <UserAvatar
                              avatarId={p.avatar}
                              name={p.name}
                              size="sm"
                              isHost={p.isHost}
                              isSpeaking={p.isSpeaking}
                            />
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#78A88A] border-2 border-[#272D27]" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-semibold text-[#EAE8DE] truncate">{p.name}</span>
                              {isTargetMainHost ? (
                                <span className="text-[10px] text-[#B58B69] font-medium">
                                  Main Host
                                </span>
                              ) : p.isHost ? (
                                <span className="text-[10px] text-[#B58B69] font-medium">
                                  Host
                                </span>
                              ) : null}
                              {isMe && (
                                <span className="text-[10px] text-[#A9AEA2]">
                                  (You)
                                </span>
                              )}
                              {isMemberInPrivate && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B58B69]">
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>Private</span>
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#A9AEA2] mt-0.5">
                              Joined {new Date(p.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                        </div>

                        {/* Live Active Duration Timer */}
                        <div className="text-right shrink-0">
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#30392F] border border-[#41483E] text-[#78A88A] text-[11px] font-medium tabular-nums">
                            <Clock className="w-3 h-3" />
                            <span>{formatMemberActiveDuration(p.joinedAt, nowTick)}</span>
                          </div>
                        </div>
                      </div>

                      {/* Mini Horizontal Long-Press Action Bar (Add Admin | Kick) */}
                      {showMiniActions && (
                        <div
                          id={`members-mini-actions-${p.id}`}
                          className="mt-2.5 pt-2 border-t border-[#41483E] flex items-center justify-end gap-1.5 animate-in fade-in duration-150"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {!p.isHost && onAddHost && (
                            <button
                              type="button"
                              onClick={() => {
                                sounds.playClick();
                                onAddHost(p.id);
                                setLongPressTargetId(null);
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <UserPlus className="w-3 h-3" />
                              <span>Add Admin</span>
                            </button>
                          )}
                          {onKickMember && (
                            <button
                              type="button"
                              onClick={() => {
                                sounds.playClick();
                                onKickMember(p.id);
                                setLongPressTargetId(null);
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#362C24] hover:bg-[#43362C] border border-[#B58B69]/70 text-[#EAE8DE] text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                            >
                              <UserX className="w-3 h-3 text-[#B58B69]" />
                              <span>Kick</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setLongPressTargetId(null)}
                            className="p-1 rounded-md bg-[#30392F] hover:bg-[#3A4439] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] cursor-pointer"
                            title="Close options"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL 3: ADD HOST (Main Host & Added Co-Hosts Only) */}
          {activeRoomPanel === 'add_host' && isHost && (
            <div
              id="panel-add-host"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[82vh] animate-in fade-in zoom-in-95 duration-150 relative"
            >
              {/* Small X button in top-right */}
              <button
                type="button"
                id="btn-close-panel-add-host"
                onClick={() => setActiveRoomPanel(null)}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] flex items-center justify-center transition-colors cursor-pointer z-10"
                title="Close"
                aria-label="Close Add Host"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center gap-2.5 pr-12 shrink-0">
                <Crown className="w-4 h-4 text-[#B58B69]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#EAE8DE]">Add Host</h3>
                  <p className="text-[11px] text-[#A9AEA2]">
                    Main host stays host alongside added co-hosts
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
                {!isHost && (
                  <div className="p-2.5 rounded-md bg-[#362C24] border border-[#B58B69]/70 text-xs text-[#EAE8DE] mb-2">
                    Only the room host can add other members as hosts.
                  </div>
                )}

                {safeParticipants.map((p) => {
                  const isTargetMainHost = Boolean(room.hostId && p.id === room.hostId);
                  const isMe = p.id === currentUserId;

                  return (
                    <div
                      key={p.id}
                      className={`p-3 rounded-lg border flex items-center justify-between gap-2 ${
                        p.isHost
                          ? 'bg-[#272D27] border-[#78866B]/60'
                          : 'bg-[#272D27] border-[#41483E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          avatarId={p.avatar}
                          name={p.name}
                          size="sm"
                          isHost={p.isHost}
                          isSpeaking={p.isSpeaking}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#EAE8DE] truncate">{p.name}</span>
                            {isMe && (
                              <span className="text-[10px] text-[#A9AEA2]">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[#A9AEA2]">
                            {isTargetMainHost
                              ? 'Main Host (Permanent)'
                              : p.isHost
                              ? 'Co-Host / Admin'
                              : 'Room Member'}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isTargetMainHost ? (
                          <span className="px-2.5 py-1 rounded-md bg-[#362C24] border border-[#B58B69]/60 text-[#B58B69] text-[10px] font-semibold">
                            Main Host
                          </span>
                        ) : p.isHost ? (
                          isMainHost && onRemoveHost ? (
                            <button
                              type="button"
                              onClick={() => {
                                sounds.playClick();
                                onRemoveHost(p.id);
                              }}
                              className="px-2.5 py-1 rounded-md bg-[#362C24] hover:bg-[#43362C] border border-[#B58B69]/70 text-[#EAE8DE] text-[10px] font-medium cursor-pointer transition-colors"
                            >
                              Remove Host
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-md bg-[#30392F] border border-[#41483E] text-[#B58B69] text-[10px] font-semibold">
                              Host
                            </span>
                          )
                        ) : isHost && onAddHost ? (
                          <button
                            type="button"
                            id={`btn-add-host-${p.id}`}
                            onClick={() => {
                              sounds.playClick();
                              onAddHost(p.id);
                            }}
                            className="px-2.5 py-1.5 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-[11px] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <UserPlus className="w-3 h-3" />
                            <span>Add Host</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#A9AEA2]">Member</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* PANEL 4: PRIVATE CHAT (Main Host & Added Co-Hosts Only) */}
          {activeRoomPanel === 'private_chat' && isHost && (
            <div
              id="panel-private-chat"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[84vh] animate-in fade-in zoom-in-95 duration-150 relative"
            >
              {/* Small X button in top-right */}
              <button
                type="button"
                id="btn-close-panel-private-chat"
                onClick={() => setActiveRoomPanel(null)}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] flex items-center justify-center transition-colors cursor-pointer z-10"
                title="Close"
                aria-label="Close Private Chat"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center gap-2.5 pr-12 shrink-0">
                <Lock className="w-4 h-4 text-[#B58B69]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#EAE8DE]">Private Chat</h3>
                  <p className="text-[11px] text-[#A9AEA2]">
                    Chat privately in this room — others see dotted lines
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {!isHost ? (
                  <div className="space-y-3">
                    {isInPrivateChat ? (
                      <div className="p-3.5 rounded-lg bg-[#272D27] border border-[#B58B69]/60 space-y-2.5">
                        <p className="text-xs font-semibold text-[#EAE8DE]">
                          You are currently in a Private Chat session.
                        </p>
                        <p className="text-xs text-[#A9AEA2]">
                          Only selected members can read your messages. Others see dotted lines while their general messages remain visible to everyone.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            sounds.playClick();
                            onLeavePrivateChat?.(false);
                            setActiveRoomPanel(null);
                          }}
                          className="w-full py-2 px-3 rounded-md bg-[#B58B69] hover:bg-[#C39A79] text-[#181C17] text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>Turn OFF Private Chat</span>
                        </button>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-lg bg-[#272D27] border border-[#41483E] text-xs text-[#A9AEA2]">
                        Only room hosts can start and select members for a Private Chat. When the host adds you, an OFF button will appear at the top middle so you can exit anytime.
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="text-xs text-[#A9AEA2] leading-relaxed bg-[#272D27] border border-[#41483E] p-3 rounded-lg">
                      Select members below to chat privately inside this room. Selected members see real messages; other room members see <span className="text-[#EAE8DE] font-mono">(.................)</span> and can continue chatting in general chat.
                    </div>

                    <div className="space-y-2">
                      <div className="text-xs text-[#A9AEA2]">
                        Select Room Members
                      </div>

                      {safeParticipants.filter((p) => p.id !== currentUserId).length === 0 ? (
                        <div className="p-4 text-center text-xs text-[#A9AEA2] border border-dashed border-[#41483E] bg-[#272D27] rounded-lg">
                          No other members in the room yet. Share the Room ID or link first.
                        </div>
                      ) : (
                        safeParticipants
                          .filter((p) => p.id !== currentUserId)
                          .map((p) => {
                            const checked = privateMemberSelection.includes(p.id);
                            return (
                              <label
                                key={p.id}
                                className={`p-3 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-[#362C24] border-[#B58B69] text-[#EAE8DE]'
                                    : 'bg-[#272D27] border-[#41483E] text-[#EAE8DE] hover:border-[#78866B]'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      sounds.playClick();
                                      setPrivateMemberSelection((prev) =>
                                        prev.includes(p.id)
                                          ? prev.filter((id) => id !== p.id)
                                          : [...prev, p.id]
                                      );
                                    }}
                                    className="w-3.5 h-3.5 accent-[#B58B69] cursor-pointer"
                                  />
                                  <UserAvatar
                                    avatarId={p.avatar}
                                    name={p.name}
                                    size="xs"
                                    isHost={p.isHost}
                                  />
                                  <span className="text-xs font-semibold truncate">{p.name}</span>
                                  {p.isHost && (
                                    <span className="text-[10px] text-[#B58B69] font-medium">
                                      Host
                                    </span>
                                  )}
                                </div>
                                <span className="text-[11px] text-[#A9AEA2] tabular-nums">
                                  {formatMemberActiveDuration(p.joinedAt, nowTick)}
                                </span>
                              </label>
                            );
                          })
                      )}
                    </div>

                    <div className="pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        id="btn-start-private-chat"
                        disabled={privateMemberSelection.length === 0}
                        onClick={() => {
                          sounds.playClick();
                          onStartPrivateChat?.(privateMemberSelection);
                          setActiveRoomPanel(null);
                        }}
                        className="flex-1 py-2.5 px-3 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>
                          {isInPrivateChat
                            ? `Update Private Chat (${privateMemberSelection.length + 1})`
                            : `Start Private Chat (${privateMemberSelection.length + 1})`}
                        </span>
                      </button>

                      {activePrivateChat && (
                        <button
                          type="button"
                          id="btn-end-private-chat-all"
                          onClick={() => {
                            sounds.playClick();
                            onLeavePrivateChat?.(true);
                            setActiveRoomPanel(null);
                          }}
                          className="py-2.5 px-3 rounded-md bg-[#362C24] hover:bg-[#43362C] border border-[#B58B69]/70 text-[#EAE8DE] font-medium text-xs cursor-pointer transition-colors"
                          title="Stop private chat for all members"
                        >
                          End All
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* PANEL 5: AVATAR PICKER (All room members can choose their profile avatar) */}
          {activeRoomPanel === 'avatar' && (
            <div
              id="panel-avatar"
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[86vh] animate-in fade-in zoom-in-95 duration-150 relative"
            >
              {/* Close X button */}
              <button
                type="button"
                id="btn-close-panel-avatar"
                onClick={() => setActiveRoomPanel(null)}
                className="absolute top-3 right-3 w-7 h-7 rounded-md bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE] flex items-center justify-center transition-colors cursor-pointer z-10"
                title="Close"
                aria-label="Close Avatar Picker"
              >
                <X className="w-3.5 h-3.5" />
              </button>

              {/* Header */}
              <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center gap-2.5 pr-12 shrink-0">
                <UserCircle2 className="w-4 h-4 text-[#78A88A]" />
                <div>
                  <h3 className="text-sm font-semibold text-[#EAE8DE]">Choose Profile Avatar</h3>
                  <p className="text-[11px] text-[#A9AEA2]">
                    {AVATAR_OPTIONS.length} avatars available — updates in real time for all room members
                  </p>
                </div>
              </div>

              {/* Active Profile Preview Strip */}
              <div className="px-4 py-3.5 bg-[#20251F]/60 border-b border-[#41483E] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar
                    avatarId={currentUserAvatarId}
                    name={currentUserDisplayName}
                    size="lg"
                    isHost={isHost}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#EAE8DE] truncate">
                      {currentUserDisplayName}
                    </p>
                    <p className="text-[11px] text-[#A9AEA2] mt-0.5">
                      {currentUserAvatarId && AVATAR_MAP[currentUserAvatarId]
                        ? `Current avatar: ${AVATAR_MAP[currentUserAvatarId].label}`
                        : 'Using default initial'}
                    </p>
                  </div>
                </div>

                {currentUserAvatarId && (
                  <button
                    type="button"
                    id="btn-reset-avatar"
                    onClick={() => handleSelectProfileAvatar('')}
                    className="px-2.5 py-1.5 rounded-md bg-[#272D27] hover:bg-[#3A4439] border border-[#41483E] text-[11px] font-medium text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors cursor-pointer shrink-0"
                  >
                    Use Initial
                  </button>
                )}
              </div>

              {/* Category Filter Tabs */}
              <div className="px-4 pt-3 pb-2 flex items-center gap-1.5 border-b border-[#41483E]/60 shrink-0 overflow-x-auto">
                {(['All', 'Portraits', 'Animals', 'Characters', 'Nature'] as const).map((cat) => {
                  const active = avatarCategoryFilter === cat;
                  const count =
                    cat === 'All'
                      ? AVATAR_OPTIONS.length
                      : AVATAR_OPTIONS.filter((opt) => opt.category === cat).length;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setAvatarCategoryFilter(cat);
                      }}
                      className={`px-3 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 ${
                        active
                          ? 'bg-[#78866B] border-[#78866B] text-[#181C17] font-semibold'
                          : 'bg-[#272D27] border-[#41483E] text-[#A9AEA2] hover:text-[#EAE8DE]'
                      }`}
                    >
                      <span>{cat}</span>
                      <span className={`text-[10px] tabular-nums ${active ? 'text-[#181C17]/80' : 'text-[#A9AEA2]/70'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Full Avatar List Grid */}
              <div className="flex-1 overflow-y-auto p-4">
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                  {AVATAR_OPTIONS.filter(
                    (opt) => avatarCategoryFilter === 'All' || opt.category === avatarCategoryFilter
                  ).map((opt) => {
                    const isSelected = currentUserAvatarId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        id={`avatar-option-${opt.id}`}
                        onClick={() => handleSelectProfileAvatar(opt.id)}
                        className={`relative p-2.5 rounded-lg border flex flex-col items-center gap-2 transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#272D27] border-[#78866B] ring-1 ring-[#78866B]'
                            : 'bg-[#272D27]/70 hover:bg-[#272D27] border-[#41483E] hover:border-[#78866B]/60'
                        }`}
                      >
                        {isSelected && (
                          <span
                            className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[#78866B] text-[#181C17] flex items-center justify-center"
                            aria-label="Selected"
                          >
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                        <div className="w-12 h-12 rounded-full overflow-hidden border border-[#41483E]">
                          <AvatarArtwork avatarId={opt.id} className="w-full h-full" />
                        </div>
                        <span
                          className={`text-[11px] font-medium truncate max-w-full ${
                            isSelected ? 'text-[#78A88A]' : 'text-[#EAE8DE]'
                          }`}
                        >
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ADD PEOPLE PANEL MODAL */}
      {addPeoplePanelOpen && (
        <div
          id="add-people-modal-backdrop"
          className="fixed inset-0 z-50 bg-[#20251F]/80 flex items-center justify-center p-4"
          onClick={() => setAddPeoplePanelOpen(false)}
        >
          <div
            id="panel-add-people"
            className="w-full max-w-md max-h-[82vh] flex flex-col bg-[#30392F] border border-[#41483E] rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-[#41483E] bg-[#272D27] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#78A88A]" />
                <span className="text-sm font-semibold text-[#EAE8DE]">
                  Add People ({availableOnlineUsers.length} Online)
                </span>
              </div>
              <button
                type="button"
                id="btn-close-add-people"
                onClick={() => {
                  sounds.playClick();
                  setAddPeoplePanelOpen(false);
                }}
                className="p-1.5 rounded-md bg-[#30392F] hover:bg-[#3A4439] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] transition-colors cursor-pointer"
                title="Close"
                aria-label="Close Add People panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {/* Locked Room Banner */}
              {isRoomLocked && (
                <div
                  id="add-people-locked-banner"
                  className="p-3.5 rounded-lg bg-[#362C24] border border-[#B58B69]/70 text-[#EAE8DE] text-xs flex items-start gap-2.5"
                >
                  <Lock className="w-4 h-4 text-[#B58B69] shrink-0 mt-0.5" />
                  <div className="space-y-1.5 flex-1">
                    <p className="font-semibold text-[#EAE8DE]">Room is locked by the host</p>
                    <p className="text-xs text-[#A9AEA2] leading-relaxed">
                      No members in this room can invite people from outside until the host turns off the lock option.
                    </p>
                    {isHost && (
                      <button
                        type="button"
                        id="btn-unlock-from-add-people"
                        onClick={() => {
                          sounds.playClick();
                          onToggleRoomLock?.(false);
                        }}
                        className="mt-1 px-3 py-1.5 rounded-md bg-[#B58B69] hover:bg-[#C39A79] text-[#181C17] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock Room</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Invite Feedback Banner */}
              {inviteNotice && (
                <div
                  className={`px-3 py-2 rounded-md text-xs border ${
                    inviteNotice.status === 'sent'
                      ? 'bg-[#272D27] border-[#78A88A]/60 text-[#78A88A]'
                      : 'bg-[#362C24] border-[#B58B69]/70 text-[#EAE8DE]'
                  }`}
                >
                  {inviteNotice.message}
                </div>
              )}

              {/* Strictly Live Online Users List (no predefined/mock entries) */}
              {availableOnlineUsers.length === 0 ? (
                <div
                  id="add-people-empty-state"
                  className="py-10 px-4 text-center border border-dashed border-[#41483E] bg-[#272D27] rounded-lg space-y-1.5"
                >
                  <p className="text-xs text-[#EAE8DE]">No other users are online right now.</p>
                  <p className="text-[11px] text-[#A9AEA2]">
                    Online users appear here automatically as soon as they connect.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-xs text-[#A9AEA2] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#78A88A]" />
                    <span>Available Online Users</span>
                  </div>
                  {availableOnlineUsers.map((user) => {
                    const alreadyInvited = invitedUserIds.includes(user.id);
                    return (
                      <div
                        key={user.id}
                        className="p-3 rounded-lg bg-[#272D27] border border-[#41483E] hover:border-[#78866B] flex items-center justify-between gap-2.5 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <div className="w-8 h-8 rounded-full bg-[#30392F] border border-[#41483E] flex items-center justify-center text-xs font-semibold text-[#EAE8DE]">
                              {user.name.charAt(0).toUpperCase()}
                            </div>
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#78A88A] border-2 border-[#272D27]" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#EAE8DE] truncate">
                              {user.name}
                            </div>
                            <div className="text-[11px] text-[#A9AEA2] truncate">
                              {user.status === 'in_room' ? 'Online · In another room' : 'Online · Home'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isRoomLocked || alreadyInvited}
                          onClick={() => {
                            if (isRoomLocked || alreadyInvited) return;
                            sounds.playClick();
                            setInvitedUserIds((prev) =>
                              prev.includes(user.id) ? prev : [...prev, user.id]
                            );
                            onInviteUser?.(user.id);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1 shrink-0 transition-colors ${
                            isRoomLocked
                              ? 'bg-[#30392F] border border-[#41483E] text-[#A9AEA2]/50 cursor-not-allowed'
                              : alreadyInvited
                              ? 'bg-[#30392F] border border-[#78A88A]/60 text-[#78A88A] cursor-default'
                              : 'bg-[#78866B] hover:bg-[#869578] text-[#181C17] cursor-pointer'
                          }`}
                        >
                          {alreadyInvited ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Invited</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Invite</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Non-blocking In-Room Notice Toast */}
      {roomNotice && (
        <div
          id="room-notice-toast"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] w-[calc(100vw-2rem)] max-w-sm bg-[#30392F] border border-[#B58B69]/70 rounded-lg px-4 py-2.5 shadow-lg flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-2 duration-150"
        >
          <div className="flex items-center gap-2 text-xs text-[#EAE8DE]">
            <AlertCircle className="w-4 h-4 text-[#B58B69] shrink-0" />
            <span>{roomNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRoomNotice(null)}
            className="text-[#A9AEA2] hover:text-[#EAE8DE] p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Leave Room Confirmation Modal (replaces blocking window.confirm) */}
      {leaveConfirmOpen && onLeaveRoom && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#20251F]/80 p-4 select-none"
          onClick={() => setLeaveConfirmOpen(false)}
        >
          <div
            id="modal-leave-room-confirm"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xs bg-[#30392F] border border-[#41483E] rounded-lg p-5 shadow-xl space-y-4 animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-[#EAE8DE]">Leave room?</h3>
              <p className="text-xs text-[#A9AEA2]">
                You will disconnect from this chat room and return to the home page.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLeaveConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-md bg-[#272D27] hover:bg-[#2F362E] border border-[#41483E] text-xs text-[#EAE8DE] cursor-pointer transition-colors"
              >
                Stay
              </button>
              <button
                type="button"
                id="btn-confirm-leave-room"
                onClick={() => {
                  setLeaveConfirmOpen(false);
                  onLeaveRoom();
                }}
                className="px-3.5 py-1.5 rounded-md bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold cursor-pointer transition-colors"
              >
                Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
