import React, { useState } from 'react';
import { Flame, X } from 'lucide-react';

interface BurnConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmBurn: () => Promise<void>;
  roomName: string;
}

export const BurnConfirmationModal: React.FC<BurnConfirmationModalProps> = ({
  isOpen,
  onClose,
  onConfirmBurn,
  roomName,
}) => {
  const [isBurning, setIsBurning] = useState(false);

  if (!isOpen) return null;

  const handleBurn = async () => {
    setIsBurning(true);
    await onConfirmBurn();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-150 select-none">
      <div
        id="burn-modal-panel"
        className="w-full max-w-sm bg-[#11080a]/95 border border-red-500/60 rounded-lg p-6 shadow-[0_0_45px_rgba(239,68,68,0.35)] relative overflow-hidden text-center"
      >
        <button
          type="button"
          id="btn-cancel-burn"
          onClick={onClose}
          disabled={isBurning}
          className="absolute top-3 right-3 p-1 text-white/50 hover:text-white rounded-sm transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-12 h-12 rounded-full bg-red-500/15 border border-red-500/50 mx-auto mb-4 flex items-center justify-center shadow-[0_0_25px_rgba(239,68,68,0.5)]">
          <Flame className="w-6 h-6 text-red-400" />
        </div>

        <h2 className="text-lg font-bold text-red-400 drop-shadow-[0_0_12px_rgba(239,68,68,0.75)] mb-2">
          Burn Chat?
        </h2>

        <p className="text-xs text-white/70 leading-relaxed mb-5">
          All messages in <span className="text-white font-semibold">{roomName || 'this room'}</span> will be permanently deleted for everyone.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            id="btn-abort-burn"
            onClick={onClose}
            disabled={isBurning}
            className="w-full bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-xs font-semibold py-2.5 px-4 rounded-md border border-white/15 transition-colors cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            id="btn-confirm-burn"
            onClick={handleBurn}
            disabled={isBurning}
            className="w-full bg-red-600 hover:bg-red-500 text-white text-xs font-bold py-2.5 px-4 rounded-md shadow-[0_0_20px_rgba(239,68,68,0.5)] transition-all cursor-pointer active:scale-95 disabled:opacity-60"
          >
            {isBurning ? 'Burning...' : 'Burn Chat'}
          </button>
        </div>
      </div>
    </div>
  );
};
