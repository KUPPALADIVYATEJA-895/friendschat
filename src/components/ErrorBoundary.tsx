import React, { ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { safeRemoveStorage } from '../utils/safeStorage.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[FriendChat ErrorBoundary caught an unhandled error]:', error, errorInfo);
  }

  private handleReset = () => {
    safeRemoveStorage('fc_active_room_id');
    this.setState({ hasError: false, error: null });
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#20251F] text-[#EAE8DE] flex items-center justify-center p-6 selection:bg-[#78866B]/30 selection:text-[#EAE8DE]">
          <div className="w-full max-w-md bg-[#30392F] border border-[#41483E] rounded-xl p-8 shadow-xl text-center space-y-6">
            <div className="w-14 h-14 rounded-xl bg-[#362C24] border border-[#B58B69]/60 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-[#B58B69]" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl font-semibold text-[#EAE8DE]">
                Something went wrong
              </h1>
              <p className="text-xs text-[#A9AEA2]">
                The interface encountered an unexpected error and prevented a crash.
              </p>
            </div>

            {this.state.error && (
              <div className="p-3 bg-[#272D27] border border-[#41483E] rounded-lg text-left text-xs font-mono text-[#B58B69] break-words max-h-32 overflow-y-auto">
                {this.state.error.message || 'Unknown runtime error'}
              </div>
            )}

            <button
              type="button"
              onClick={this.handleReset}
              className="w-full bg-[#78866B] hover:bg-[#869578] text-[#181C17] text-xs sm:text-sm font-semibold py-3 px-6 rounded-md flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-[#181C17]" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
