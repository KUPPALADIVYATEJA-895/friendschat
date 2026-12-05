import React, { useState, useEffect, useRef } from 'react';
import { Users, Shield, Clock, Mic, MicOff, Volume2, X, UserPlus, UserX, Lock } from 'lucide-react';
import type { Participant } from '../types.ts';
import { UserAvatar } from './AvatarIcon.tsx';

interface ParticipantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  participants: Participant[];
  currentUserId: string;
  mainHostId?: string;
  isHost: boolean;
  isMainHost?: boolean;
  roomName: string;
  privateMemberIds?: string[];
  onAddHost?: (targetId: string) => void;
  onKickMember?: (targetId: string) => void;
}

function formatActiveDuration(joinedAt: number, now: number): string {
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

export const ParticipantDrawer: React.FC<ParticipantDrawerProps> = ({
  isOpen,
  onClose,
  participants,
  currentUserId,
  mainHostId,
  isHost,
  isMainHost = false,
  privateMemberIds = [],
  onAddHost,
  onKickMember,
}) => {
  const [now, setNow] = useState(() => Date.now());
  const [actionTargetId, setActionTargetId] = useState<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setActionTargetId(null);
      return;
    }
    setNow(Date.now());
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  if (!isOpen) return null;

  const canManageTarget = (p: Participant) => {
    if (!isHost) return false;
    if (p.id === currentUserId) return false;
    if (mainHostId && p.id === mainHostId) return false;
    if (!isMainHost && p.isHost) return false;
    return true;
  };

  const startLongPress = (p: Participant) => {
    if (!canManageTarget(p)) return;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      setActionTargetId(p.id);
    }, 350);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-[#20251F]/80 p-4 select-none"
      onClick={() => setActionTargetId(null)}
    >
      <div
        id="participant-drawer-panel"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm bg-[#272D27] border border-[#41483E] rounded-lg shadow-xl overflow-hidden flex flex-col h-[85vh] max-h-[600px] animate-in slide-in-from-right duration-200"
      >
        {/* Header */}
        <div className="p-4 border-b border-[#41483E] flex items-center justify-between bg-[#20251F]">
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#78A88A]" />
            <div>
              <h2 className="text-xs font-semibold text-[#EAE8DE]">
                Members ({participants.length})
              </h2>
              <span className="text-[11px] text-[#A9AEA2]">
                {participants.length} online
              </span>
            </div>
          </div>
          <button
            type="button"
            id="btn-close-participants-drawer"
            onClick={onClose}
            className="p-1.5 rounded-md bg-[#272D27] hover:bg-[#30392F] text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors cursor-pointer border border-[#41483E]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Participant List */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
          {isHost && (
            <div className="text-[11px] text-[#A9AEA2] px-1 mb-1">
              Hold a member card for admin or kick options
            </div>
          )}

          {participants.map((p) => {
            const isMe = p.id === currentUserId;
            const isTargetMainHost = Boolean(mainHostId && p.id === mainHostId);
            const isInPrivate = privateMemberIds.includes(p.id);
            const manageable = canManageTarget(p);
            const showMiniBar = manageable && actionTargetId === p.id;

            return (
              <div
                key={p.id}
                id={`participant-item-${p.id}`}
                onPointerDown={() => startLongPress(p)}
                onPointerUp={cancelLongPress}
                onPointerLeave={cancelLongPress}
                onPointerCancel={cancelLongPress}
                onContextMenu={(e) => {
                  if (manageable) {
                    e.preventDefault();
                    setActionTargetId((prev) => (prev === p.id ? null : p.id));
                  }
                }}
                className={`p-3 rounded-lg border transition-colors relative ${
                  manageable ? 'cursor-pointer' : ''
                } ${
                  p.isHost
                    ? 'bg-[#30392F] border-[#78866B]/60 text-[#EAE8DE]'
                    : 'bg-[#30392F] border-[#41483E] text-[#EAE8DE]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Avatar with natural green online dot */}
                    <div className="relative shrink-0">
                      <UserAvatar
                        avatarId={p.avatar}
                        name={p.name}
                        size="sm"
                        isHost={p.isHost}
                        isSpeaking={p.isSpeaking}
                      />
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#78A88A] border-2 border-[#30392F]" />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[#EAE8DE] truncate">
                          {p.name}
                        </span>
                        {isTargetMainHost ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B58B69]">
                            <Shield className="w-2.5 h-2.5" />
                            <span>Main Host</span>
                          </span>
                        ) : p.isHost ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B58B69]">
                            <Shield className="w-2.5 h-2.5" />
                            <span>Host</span>
                          </span>
                        ) : null}
                        {isMe && (
                          <span className="text-[10px] text-[#A9AEA2]">(You)</span>
                        )}
                        {isInPrivate && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-[#B58B69]">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Private</span>
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 text-[11px] text-[#A9AEA2] mt-0.5 tabular-nums">
                        <Clock className="w-2.5 h-2.5 text-[#A9AEA2]" />
                        <span>Active {formatActiveDuration(p.joinedAt, now)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Voice status icon */}
                  <div className="flex items-center gap-1 shrink-0">
                    {p.isSpeaking ? (
                      <span className="flex items-center gap-1 text-[10px] text-[#78A88A]">
                        <Volume2 className="w-3.5 h-3.5" />
                      </span>
                    ) : p.isMuted ? (
                      <span className="text-[#A9AEA2]/70" title="Muted">
                        <MicOff className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      <span className="text-[#78A88A]" title="Mic Active">
                        <Mic className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </div>

                {/* Mini Horizontal Long-Press Action Bar (Add Admin | Kick) */}
                {showMiniBar && (
                  <div
                    id={`drawer-mini-actions-${p.id}`}
                    className="mt-2.5 pt-2 border-t border-[#41483E] flex items-center justify-end gap-1.5 animate-in fade-in duration-150"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {!p.isHost && onAddHost && (
                      <button
                        type="button"
                        onClick={() => {
                          onAddHost(p.id);
                          setActionTargetId(null);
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
                          onKickMember(p.id);
                          setActionTargetId(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-[#362C24] hover:bg-[#43362C] border border-[#B58B69]/70 text-[#EAE8DE] text-[10px] font-medium flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <UserX className="w-3 h-3 text-[#B58B69]" />
                        <span>Kick</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setActionTargetId(null)}
                      className="p-1 rounded-md bg-[#272D27] hover:bg-[#2F362E] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] cursor-pointer"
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
    </div>
  );
};
