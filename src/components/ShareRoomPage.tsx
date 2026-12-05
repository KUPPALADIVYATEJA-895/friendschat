import React, { useState } from 'react';
import { Link as LinkIcon, Copy, Check, Send, KeyRound, ArrowRight } from 'lucide-react';
import { sounds } from '../utils/soundEffects.ts';
import confetti from 'canvas-confetti';

interface ShareRoomPageProps {
  roomId: string;
  code?: string;
  roomName: string;
  onEnterRoom: () => void;
}

export const ShareRoomPage: React.FC<ShareRoomPageProps> = ({
  roomId,
  code,
  roomName,
  onEnterRoom,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const shareUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/r/${roomId}${window.location.search || ''}`
    : `https://friendchat.app/r/${roomId}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      sounds.playClick();
      confetti({
        particleCount: 28,
        spread: 55,
        origin: { y: 0.6 },
        colors: ['#EAE8DE', '#78866B', '#78A88A', '#B58B69'],
      });
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      const input = document.createElement('input');
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleCopyCode = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      sounds.playClick();
      confetti({
        particleCount: 28,
        spread: 50,
        origin: { y: 0.5 },
        colors: ['#EAE8DE', '#78866B', '#78A88A', '#B58B69'],
      });
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      const input = document.createElement('input');
      input.value = code;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const handleSendToFriend = async () => {
    sounds.playClick();
    const shareText = code
      ? `Join my FriendChat room!\nRoom Code: ${code}\nOr join directly via link:`
      : `Join my FriendChat room:`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: `FriendChat - Join ${roomName || 'Room'}`,
          text: shareText,
          url: shareUrl,
        });
        return;
      } catch {
        // fallback to copy link
      }
    }
    handleCopyLink();
  };

  return (
    <div className="relative min-h-screen bg-[#20251F] text-[#EAE8DE] flex flex-col justify-between p-4 sm:p-6 z-10 select-none">
      {/* Top Header Centered */}
      <div className="w-full flex flex-col justify-center items-center text-center mb-4 sm:mb-6 border-b border-[#41483E] pb-4">
        <h1 className="font-handwritten text-4xl sm:text-5xl font-semibold tracking-wide text-[#EAE8DE] leading-none">
          FriendChat
        </h1>
      </div>

      {/* Main Center Card — Simple Flat Elevated Card with Subtle Sage Border (Reference Pic 2) */}
      <div className="w-full max-w-[540px] mx-auto my-auto flex flex-col items-center py-4">
        <div
          id="share-link-card"
          className="w-full p-6 sm:p-8 bg-[#30392F] border border-[#78866B]/60 rounded-xl shadow-lg space-y-6"
        >
          {/* Card Heading */}
          <div className="space-y-1">
            <h2 className="text-lg sm:text-xl font-semibold text-[#EAE8DE]">
              Room Generated
            </h2>
            {roomName && (
              <p className="text-xs text-[#A9AEA2]">
                {roomName}
              </p>
            )}
          </div>

          {/* Room Code Section — Clean Flat Surface with Subtle Sage Bottom Line */}
          {code && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-[#A9AEA2]">
                <KeyRound className="w-3.5 h-3.5 text-[#78A88A]" />
                <span>Invitation Code</span>
              </div>

              <div
                id="generated-room-code-display"
                onClick={handleCopyCode}
                className="bg-[#272D27] hover:bg-[#2B322B] border-b-2 border-[#78866B] py-3.5 px-4 rounded-t-md flex items-center justify-between gap-3 cursor-pointer transition-colors"
                title="Click to copy room code"
              >
                <span className="text-2xl sm:text-3xl font-mono font-bold tracking-[0.32em] text-[#EAE8DE] uppercase">
                  {code}
                </span>
                <span className="px-2.5 py-1 bg-[#30392F] border border-[#41483E] rounded-md text-xs text-[#EAE8DE] flex items-center gap-1.5 shrink-0">
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#78A88A]" />
                      <span className="text-[#78A88A]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#A9AEA2]" />
                      <span>Copy</span>
                    </>
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Share Link Display Box */}
          <div className="space-y-2">
            <div className="text-xs text-[#A9AEA2]">Room Link</div>
            <div
              id="secret-link-display-box"
              onClick={handleCopyLink}
              className="bg-[#272D27] hover:bg-[#2B322B] border border-[#41483E] rounded-md p-3 flex items-center gap-3 cursor-pointer transition-colors"
            >
              <LinkIcon className="w-4 h-4 text-[#78A88A] shrink-0" />
              <span
                id="text-secret-link-url"
                className="text-xs font-mono text-[#EAE8DE] truncate flex-1 select-all"
              >
                {shareUrl}
              </span>
              <div className="shrink-0 text-[#A9AEA2]">
                {copiedLink ? (
                  <Check className="w-4 h-4 text-[#78A88A]" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
              </div>
            </div>
          </div>

          {/* Action Row: Copy Link, Share Invite & Enter Chat Room */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="button"
              id="btn-copy-link"
              onClick={handleCopyLink}
              className="px-4 py-2.5 bg-[#272D27] hover:bg-[#2D342D] text-[#EAE8DE] border border-[#41483E] text-xs font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#78A88A]" />
                  <span className="text-[#78A88A]">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#A9AEA2]" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              id="btn-send-to-friend"
              onClick={handleSendToFriend}
              className="px-4 py-2.5 bg-[#272D27] hover:bg-[#2D342D] text-[#EAE8DE] border border-[#41483E] text-xs font-medium rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5 text-[#B58B69]" />
              <span>Share Invite</span>
            </button>

            <button
              type="button"
              id="btn-open-chat-room"
              onClick={() => {
                sounds.playClick();
                onEnterRoom();
              }}
              className="px-5 py-2.5 bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17] text-xs font-semibold rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Enter Chat Room</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <div />
    </div>
  );
};
