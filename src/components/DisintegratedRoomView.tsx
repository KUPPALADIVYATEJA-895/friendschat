import React from 'react';
import { Flame, Home } from 'lucide-react';

interface DisintegratedRoomViewProps {
  reason: string;
  onReset: () => void;
}

export const DisintegratedRoomView: React.FC<DisintegratedRoomViewProps> = ({
  reason,
  onReset,
}) => {
  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center p-4 z-10 select-none animate-in fade-in duration-200">
      <div
        id="disintegrated-room-card"
        className="w-full max-w-sm bg-[#120709]/95 backdrop-blur-xl border border-red-500/60 rounded-xl p-8 shadow-[0_0_65px_rgba(239,68,68,0.45)] text-center space-y-5 relative overflow-hidden"
      >
        <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/60 mx-auto flex items-center justify-center shadow-[0_0_30px_rgba(239,68,68,0.65)]">
          <Flame className="w-7 h-7 text-red-400 drop-shadow-[0_0_10px_rgba(239,68,68,0.9)]" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-red-400 tracking-wide drop-shadow-[0_0_18px_rgba(239,68,68,0.85)]">
            Chat has been burned
          </h1>
          <p className="text-xs text-red-200/75 leading-relaxed">
            {reason || 'This chat room has been permanently deleted.'}
          </p>
        </div>

        <button
          type="button"
          id="btn-return-home"
          onClick={onReset}
          className="w-full bg-red-600/90 hover:bg-red-500 text-white text-xs font-bold tracking-widest py-3 px-5 rounded-lg flex items-center justify-center gap-2 shadow-[0_0_24px_rgba(239,68,68,0.5)] transition-all cursor-pointer uppercase active:scale-[0.98]"
        >
          <Home className="w-4 h-4" />
          <span>RETURN HOME</span>
        </button>
      </div>
    </div>
  );
};
