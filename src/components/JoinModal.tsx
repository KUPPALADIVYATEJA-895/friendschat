import React, { useState } from 'react';
import { Shield, Radio, Loader2, X, ArrowRight } from 'lucide-react';
import type { Room } from '../types.ts';
import { sounds } from '../utils/soundEffects.ts';
import { safeGetStorage, safeSetStorage } from '../utils/safeStorage.ts';

interface JoinModalProps {
  room: Room;
  onJoin: (guestName: string) => Promise<void>;
  onClose?: () => void;
  isWaitingForHostApproval?: boolean;
  joinSource?: 'link' | 'open_to_join';
}

export const JoinModal: React.FC<JoinModalProps> = ({
  room,
  onJoin,
  onClose,
  isWaitingForHostApproval = false,
  joinSource = 'link',
}) => {
  const [guestName, setGuestName] = useState(() => {
    return safeGetStorage('fc_user_name') || '';
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = guestName.trim();
    if (!trimmed) {
      setError('Please enter your name to join the room');
      return;
    }
    safeSetStorage('fc_user_name', trimmed);
    setError('');
    setSubmitting(true);
    sounds.playClick();
    try {
      await onJoin(trimmed);
    } catch (err: any) {
      setError(err?.message || 'Error joining room. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center p-4 bg-[#20251F]/85 select-none">
      <div className="w-full max-w-[440px] bg-[#30392F] border border-[#78866B]/60 rounded-xl p-6 sm:p-7 shadow-lg relative">
        {onClose && (
          <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onClose();
            }}
            className="absolute top-4 right-4 p-1.5 rounded-md bg-[#272D27] hover:bg-[#2D342D] text-[#A9AEA2] hover:text-[#EAE8DE] border border-[#41483E] transition-colors cursor-pointer"
            title="Cancel"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        <div className="mb-5 space-y-1">
          <h1 className="text-lg font-semibold text-[#EAE8DE]">
            Join Room
          </h1>
          <p className="text-xs text-[#A9AEA2]">
            {joinSource === 'open_to_join'
              ? 'Public channel · Host approval required'
              : 'Direct invite · Instant access'}
          </p>
        </div>

        {/* Room Details */}
        <div className="bg-[#272D27] border border-[#41483E] rounded-md p-3.5 mb-5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#A9AEA2]">Room</span>
            <span className="font-semibold text-[#EAE8DE] truncate">{room.name}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#A9AEA2]">Host</span>
            <span className="text-[#78A88A]">@{room.hostName}</span>
          </div>
          {room.liveVoiceEnabled && (
            <div className="flex items-center justify-between pt-2 border-t border-[#41483E]">
              <span className="text-[#B58B69] flex items-center gap-1.5">
                <Radio className="w-3 h-3" /> Live Voice Chat
              </span>
              <span className="text-[#78A88A]">Active</span>
            </div>
          )}
        </div>

        {isWaitingForHostApproval ? (
          <div className="text-center py-6 space-y-3">
            <div className="relative w-11 h-11 mx-auto flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-2 border-[#41483E] border-t-[#78866B] animate-spin" />
              <Shield className="w-4 h-4 text-[#78A88A]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#EAE8DE]">
                Waiting for host approval...
              </h2>
              <p className="text-xs text-[#A9AEA2] max-w-xs mx-auto">
                Host <strong className="text-[#EAE8DE]">@{room.hostName}</strong> received your join request. You will enter automatically once approved.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="input-guest-name"
                className="block text-xs text-[#A9AEA2]"
              >
                Your name
              </label>
              <input
                id="input-guest-name"
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                placeholder="Enter your name"
                maxLength={30}
                autoFocus
                className="w-full bg-[#272D27] border-b-2 border-[#78866B] border-t border-x border-t-[#41483E] border-x-[#41483E] text-[#EAE8DE] placeholder-[#A9AEA2]/60 text-[16px] sm:text-sm px-3.5 py-2.5 rounded-md outline-none transition-colors"
              />
            </div>

            {error && (
              <div className="p-2.5 bg-[#362C24] border border-[#B58B69] rounded-md text-[#EAE8DE] text-xs text-center">
                {error}
              </div>
            )}

            <button
              type="submit"
              id="btn-join-monolith"
              disabled={submitting}
              className="w-full bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17] text-xs sm:text-sm font-semibold py-2.5 px-6 rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{joinSource === 'open_to_join' ? 'Requesting access...' : 'Joining...'}</span>
                </>
              ) : (
                <>
                  <span>{joinSource === 'open_to_join' ? 'Request Access' : 'Join Room'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
