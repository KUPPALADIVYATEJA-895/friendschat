import React, { useState, useEffect } from 'react';
import { Sparkles, Radio, Clock, Users, ArrowRight, ShieldCheck, RefreshCw, Globe, KeyRound, ClipboardPaste, AlertCircle } from 'lucide-react';
import type { SelfDestructDuration, RoomSummary } from '../types.ts';
import { sounds } from '../utils/soundEffects.ts';
import { apiClient } from '../utils/apiClient.ts';
import { safeGetStorage } from '../utils/safeStorage.ts';

interface CreateRoomPageProps {
  onCreateRoom: (data: {
    hostName: string;
    roomName: string;
    timer: SelfDestructDuration;
    openToJoin: boolean;
    liveVoiceEnabled: boolean;
  }) => Promise<void>;
  onRequestJoinRoom?: (roomId: string) => void;
  onJoinWithCode?: (code: string) => Promise<void>;
  isCreating: boolean;
}

export const CreateRoomPage: React.FC<CreateRoomPageProps> = ({
  onCreateRoom,
  onRequestJoinRoom,
  onJoinWithCode,
  isCreating,
}) => {
  const [activeTab, setActiveTab] = useState<'create' | 'join_code'>('create');
  const [hostName, setHostName] = useState(() => {
    return safeGetStorage('fc_user_name') || '';
  });
  const [roomName, setRoomName] = useState('');
  const [timer, setTimer] = useState<SelfDestructDuration>('none');
  const [liveVoiceEnabled, setLiveVoiceEnabled] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Join by Code state
  const [inputCode, setInputCode] = useState('');
  const [isJoiningByCode, setIsJoiningByCode] = useState(false);
  const [codeErrorMessage, setCodeErrorMessage] = useState('');

  // Live active rooms state (strictly live rooms, no predefined entries)
  const [liveOpenRooms, setLiveOpenRooms] = useState<RoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);

  const fetchLiveRooms = async () => {
    setLoadingRooms(true);
    try {
      const data = await apiClient.getOpenRooms();
      const seen = new Set<string>();
      const unique = data.filter((r) => {
        if (!r.id || seen.has(r.id) || r.participantCount <= 0 || r.id === 'room_0249be') return false;
        seen.add(r.id);
        return true;
      });
      setLiveOpenRooms(unique);
    } catch (err) {
      console.error('Failed to fetch live rooms', err);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    fetchLiveRooms();
    const interval = setInterval(fetchLiveRooms, 4000);
    return () => clearInterval(interval);
  }, []);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostName.trim()) {
      setErrorMessage('Please enter your name to create a room');
      return;
    }
    setErrorMessage('');
    sounds.playClick();
    await onCreateRoom({
      hostName: hostName.trim(),
      roomName: roomName.trim(),
      timer,
      openToJoin: true,
      liveVoiceEnabled,
    });
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const cleaned = text.trim().replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
      if (cleaned) {
        setInputCode(cleaned);
        sounds.playClick();
      }
    } catch {
      setCodeErrorMessage('Could not read from clipboard. Please paste manually.');
    }
  };

  const handleJoinByCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = inputCode.trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (!cleanCode) {
      setCodeErrorMessage('Please enter the 6-character room code');
      return;
    }
    if (cleanCode.length < 4) {
      setCodeErrorMessage('Room code is too short. It should be 4 digits + 2 letters (e.g. 4829XK).');
      return;
    }

    setCodeErrorMessage('');
    setIsJoiningByCode(true);
    sounds.playClick();

    try {
      if (onJoinWithCode) {
        await onJoinWithCode(cleanCode);
      } else if (onRequestJoinRoom) {
        onRequestJoinRoom(cleanCode);
      }
    } catch (err: any) {
      setCodeErrorMessage(err.message || 'Room code not found or room has expired.');
    } finally {
      setIsJoiningByCode(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#20251F] text-[#EAE8DE] flex flex-col justify-between p-4 sm:p-6 z-10 select-none">
      {/* Top Header Centered */}
      <div className="w-full flex flex-col justify-center items-center text-center mb-4 sm:mb-6 border-b border-[#41483E] pb-4">
        <h1 className="font-handwritten text-4xl sm:text-5xl font-semibold tracking-wide text-[#EAE8DE] leading-none">
          FriendChat
        </h1>
      </div>

      {/* Main Workspace: 2-Column Responsive Grid */}
      <div className="w-full max-w-5xl mx-auto my-auto py-4 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Create / Join Room Card — Dark Forest Grey Surface & Sage Accents */}
        <div
          id="create-room-card"
          className="lg:col-span-7 w-full p-5 sm:p-7 border border-[#41483E] bg-[#30392F] rounded-lg relative"
        >
          {/* Mode Switcher Tabs */}
          <div className="flex border-b border-[#41483E] mb-6 gap-2">
            <button
              type="button"
              id="tab-mode-create"
              onClick={() => {
                sounds.playClick();
                setActiveTab('create');
                setErrorMessage('');
              }}
              className={`flex-1 pb-2.5 text-xs font-medium tracking-wide transition-colors flex items-center justify-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'create'
                  ? 'border-[#78866B] text-[#EAE8DE]'
                  : 'border-transparent text-[#A9AEA2] hover:text-[#EAE8DE]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#78A88A]" />
              <span>Generate Code & Link</span>
            </button>

            <button
              type="button"
              id="tab-mode-paste-code"
              onClick={() => {
                sounds.playClick();
                setActiveTab('join_code');
                setCodeErrorMessage('');
              }}
              className={`flex-1 pb-2.5 text-xs font-medium tracking-wide transition-colors flex items-center justify-center gap-2 border-b-2 cursor-pointer ${
                activeTab === 'join_code'
                  ? 'border-[#78866B] text-[#EAE8DE]'
                  : 'border-transparent text-[#A9AEA2] hover:text-[#EAE8DE]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5 text-[#78A88A]" />
              <span>Paste Code to Join</span>
            </button>
          </div>

          {/* TAB 1: CREATE ROOM FORM */}
          {activeTab === 'create' && (
            <form onSubmit={handleCreateSubmit} className="space-y-4">
              {/* Host Name Input */}
              <div>
                <label
                  htmlFor="input-hostname"
                  className="text-xs text-[#A9AEA2] block mb-1.5"
                >
                  Your name <span className="text-[#B58B69]">*</span>
                </label>
                <input
                  id="input-hostname"
                  type="text"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  placeholder="Enter your name"
                  maxLength={30}
                  className="w-full bg-[#272D27] border border-[#41483E] py-2.5 px-3.5 text-[16px] sm:text-sm text-[#EAE8DE] placeholder-[#A9AEA2]/60 focus:outline-none focus:border-[#78866B] rounded-md transition-colors"
                  autoFocus
                />
              </div>

              {/* Room Name Input (Optional) */}
              <div>
                <label
                  htmlFor="input-roomname"
                  className="text-xs text-[#A9AEA2] block mb-1.5"
                >
                  Room name (optional)
                </label>
                <input
                  id="input-roomname"
                  type="text"
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="Enter a room name"
                  maxLength={40}
                  className="w-full bg-[#272D27] border border-[#41483E] py-2.5 px-3.5 text-[16px] sm:text-sm text-[#EAE8DE] placeholder-[#A9AEA2]/60 focus:outline-none focus:border-[#78866B] rounded-md transition-colors"
                />
              </div>

              {/* Self-Destruct Timer */}
              <div>
                <label
                  htmlFor="select-timer"
                  className="text-xs text-[#A9AEA2] block mb-1.5"
                >
                  Self-destruct timer
                </label>
                <div className="relative">
                  <select
                    id="select-timer"
                    value={timer}
                    onChange={(e) => {
                      sounds.playClick();
                      setTimer(e.target.value as SelfDestructDuration);
                    }}
                    className="w-full bg-[#272D27] border border-[#41483E] py-2.5 px-3.5 text-xs sm:text-sm text-[#EAE8DE] appearance-none focus:outline-none focus:border-[#78866B] rounded-md cursor-pointer pr-9 transition-colors"
                  >
                    <option value="none" className="bg-[#272D27] text-[#EAE8DE]">No timer — chat lives forever</option>
                    <option value="5m" className="bg-[#272D27] text-[#EAE8DE]">5 minutes — auto destruct</option>
                    <option value="10m" className="bg-[#272D27] text-[#EAE8DE]">10 minutes — auto destruct</option>
                    <option value="30m" className="bg-[#272D27] text-[#EAE8DE]">30 minutes — auto destruct</option>
                    <option value="1h" className="bg-[#272D27] text-[#EAE8DE]">1 hour — auto destruct</option>
                    <option value="3h" className="bg-[#272D27] text-[#EAE8DE]">3 hours — auto destruct</option>
                    <option value="24h" className="bg-[#272D27] text-[#EAE8DE]">24 hours — auto destruct</option>
                  </select>
                  <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-[10px] text-[#A9AEA2]">▼</div>
                </div>
              </div>

              {/* Live Voice Chat Toggle */}
              <div className="pt-2 border-t border-[#41483E]">
                <div className="flex items-center justify-between py-1">
                  <span className="text-xs text-[#EAE8DE]">
                    Live Voice Chat
                  </span>

                  <button
                    type="button"
                    id="toggle-live-voice"
                    role="switch"
                    aria-checked={liveVoiceEnabled}
                    onClick={() => {
                      sounds.playClick();
                      setLiveVoiceEnabled(!liveVoiceEnabled);
                    }}
                    className={`w-10 h-5 rounded-full border p-[2px] cursor-pointer transition-colors ${
                      liveVoiceEnabled
                        ? 'bg-[#78866B] border-[#78866B]'
                        : 'bg-[#272D27] border-[#41483E]'
                    }`}
                  >
                    <div
                      className={`w-3.5 h-3.5 rounded-full transition-transform ${
                        liveVoiceEnabled
                          ? 'translate-x-5 bg-[#20251F]'
                          : 'translate-x-0 bg-[#A9AEA2]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* Error Message */}
              {errorMessage && (
                <div className="p-2.5 bg-[#362C24] border border-[#B58B69] rounded-md text-[#EAE8DE] text-xs text-center">
                  {errorMessage}
                </div>
              )}

              {/* Sage-Green Primary Action Button */}
              <button
                type="submit"
                id="btn-create-secret-link"
                disabled={isCreating}
                className="w-full py-3 px-6 bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17] text-xs sm:text-sm font-semibold tracking-wide rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4 text-[#181C17]" />
                <span>
                  {isCreating ? 'Creating Code & Link...' : 'Create Code & Link'}
                </span>
              </button>

              {/* Quick switch to paste code */}
              <div className="text-center pt-2 border-t border-[#41483E]">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setActiveTab('join_code');
                  }}
                  className="text-xs text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#78A88A]" />
                  <span>Have a code? Paste code to join →</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: PASTE THE CODE TO JOIN */}
          {activeTab === 'join_code' && (
            <form onSubmit={handleJoinByCodeSubmit} className="space-y-4">
              <div className="bg-[#272D27] border border-[#41483E] rounded-md p-4 space-y-3">
                <div className="flex items-center gap-1.5 text-[#A9AEA2] text-xs font-medium">
                  <KeyRound className="w-3.5 h-3.5 text-[#78A88A]" />
                  <span>Enter room code</span>
                </div>

                <div className="relative">
                  <input
                    id="input-room-code"
                    type="text"
                    value={inputCode}
                    onChange={(e) => {
                      const cleaned = e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase();
                      setInputCode(cleaned);
                      if (codeErrorMessage) setCodeErrorMessage('');
                    }}
                    placeholder="4829XK"
                    maxLength={6}
                    autoFocus
                    className="w-full bg-[#20251F] border border-[#41483E] focus:border-[#78866B] py-3 px-4 text-xl sm:text-2xl font-mono font-bold text-center tracking-[0.35em] text-[#EAE8DE] placeholder-[#A9AEA2]/45 focus:outline-none rounded-md transition-colors uppercase"
                  />

                  <button
                    type="button"
                    id="btn-paste-code"
                    onClick={handlePasteFromClipboard}
                    title="Paste code from clipboard"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 px-2.5 py-1.5 bg-[#30392F] hover:bg-[#3A4439] border border-[#41483E] text-[#EAE8DE] rounded-md text-[11px] flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 text-[#78A88A]" />
                    <span className="hidden sm:inline">Paste</span>
                  </button>
                </div>
              </div>

              {/* Error Alert */}
              {codeErrorMessage && (
                <div className="p-3 bg-[#362C24] border border-[#B58B69] rounded-md text-[#EAE8DE] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#B58B69] shrink-0" />
                  <span>{codeErrorMessage}</span>
                </div>
              )}

              {/* Sage-Green Join Button */}
              <button
                type="submit"
                id="btn-submit-room-code"
                disabled={isJoiningByCode || !inputCode.trim()}
                className="w-full py-3 px-6 bg-[#78866B] hover:bg-[#869578] active:bg-[#6A775E] text-[#181C17] text-xs sm:text-sm font-semibold tracking-wide rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isJoiningByCode ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-[#181C17]" />
                    <span>Joining room...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-[#181C17]" />
                    <span>Join Room</span>
                    <ArrowRight className="w-4 h-4 text-[#181C17]" />
                  </>
                )}
              </button>

              {/* Switch back to create */}
              <div className="text-center pt-2 border-t border-[#41483E]">
                <button
                  type="button"
                  onClick={() => {
                    sounds.playClick();
                    setActiveTab('create');
                  }}
                  className="text-xs text-[#A9AEA2] hover:text-[#EAE8DE] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#78A88A]" />
                  <span>Want to host a new room? Generate code & link →</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Live Channels Panel (Dark Forest Grey Card, Strictly Real Live Rooms) */}
        <div
          id="live-open-monoliths-card"
          className="lg:col-span-5 w-full p-5 sm:p-6 border border-[#41483E] bg-[#30392F] rounded-lg"
        >
          <div className="flex items-center justify-between mb-4 border-b border-[#41483E] pb-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-[#78A88A]" />
              <h3 className="text-sm text-[#EAE8DE] font-semibold">
                Live Channels ({liveOpenRooms.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                fetchLiveRooms();
              }}
              className="p-1.5 text-[#A9AEA2] hover:text-[#EAE8DE] rounded-md border border-[#41483E] bg-[#272D27] hover:bg-[#2F362E] transition-colors cursor-pointer"
              title="Refresh active rooms"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingRooms ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
            {liveOpenRooms.length === 0 ? (
              <div className="py-12 px-4 text-center border border-dashed border-[#41483E] rounded-md bg-[#272D27] flex flex-col items-center justify-center min-h-[160px] space-y-2">
                <Globe className="w-5 h-5 text-[#A9AEA2]/60 mx-auto" />
                <p className="text-xs text-[#A9AEA2]">
                  No live channels right now
                </p>
              </div>
            ) : (
              liveOpenRooms.map((room) => (
                <div
                  key={room.id}
                  id={`home-open-room-${room.id}`}
                  className="p-3.5 bg-[#272D27] hover:bg-[#2B322B] border border-[#41483E] hover:border-[#78866B] rounded-md transition-colors flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#EAE8DE] truncate">
                        {room.name}
                      </div>
                      <div className="text-xs text-[#A9AEA2] mt-0.5 flex items-center gap-2 flex-wrap">
                        <span>Host: <span className="text-[#EAE8DE]">@{room.hostName}</span></span>
                        {room.code && (
                          <span className="text-[#B58B69] font-mono text-[11px]">
                            · {room.code}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      id={`btn-home-join-${room.id}`}
                      onClick={() => {
                        sounds.playClick();
                        if (onRequestJoinRoom) {
                          onRequestJoinRoom(room.id);
                        }
                      }}
                      className="px-3 py-1.5 bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs font-semibold rounded-md flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                    >
                      <span>Join</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#A9AEA2] pt-2 border-t border-[#41483E]">
                    <span className="inline-flex items-center gap-1.5 text-[#78A88A]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#78A88A]" />
                      <Users className="w-3 h-3" />
                      <span className="tabular-nums">{room.participantCount} online</span>
                    </span>

                    {room.liveVoiceEnabled && (
                      <span className="inline-flex items-center gap-1 text-[#B58B69]">
                        <Radio className="w-3 h-3" />
                        <span>Voice</span>
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-[#A9AEA2] ml-auto">
                      <Clock className="w-3 h-3" />
                      <span>{room.timer}</span>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
