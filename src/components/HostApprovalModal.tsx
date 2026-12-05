import React from 'react';
import { ShieldAlert, Check, X } from 'lucide-react';
import type { JoinRequest } from '../types.ts';
import { sounds } from '../utils/soundEffects.ts';

interface HostApprovalModalProps {
  request: JoinRequest | null;
  onApprove: (requestId: string) => void;
  onReject: (requestId: string) => void;
}

export const HostApprovalModal: React.FC<HostApprovalModalProps> = ({
  request,
  onApprove,
  onReject,
}) => {
  if (!request) return null;

  return (
    <div className="fixed top-6 right-6 z-50 max-w-sm w-full bg-[#30392F] border border-[#41483E] rounded-lg p-4 shadow-lg animate-in slide-in-from-top duration-200 select-none">
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-md bg-[#272D27] text-[#78A88A] border border-[#41483E] shrink-0">
          <ShieldAlert className="w-4 h-4" />
        </div>

        <div className="space-y-1 flex-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-[#78A88A]">
              Join Request
            </span>
            <span className="text-[10px] text-[#A9AEA2]">
              Just now
            </span>
          </div>

          <div className="text-xs text-[#A9AEA2]">
            <span className="font-semibold text-[#EAE8DE]">@{request.guestName}</span> wants to join this room.
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-[#41483E]">
        <button
          type="button"
          id="btn-deny-guest-request"
          onClick={() => {
            sounds.playClick();
            onReject(request.id);
          }}
          className="w-full bg-[#362C24] hover:bg-[#43362C] text-[#EAE8DE] border border-[#B58B69]/70 text-xs font-medium py-2 px-3 rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5 text-[#B58B69]" />
          <span>Deny</span>
        </button>

        <button
          type="button"
          id="btn-grant-guest-request"
          onClick={() => {
            sounds.playClick();
            onApprove(request.id);
          }}
          className="w-full bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold py-2 px-3 rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" />
          <span>Approve</span>
        </button>
      </div>
    </div>
  );
};
