import { useCallback } from 'react';
import { useAppStore } from '../store/app-store';
import {
  Circle,
  Pause,
  Square,
  Play,
  Globe,
  CheckCircle,
  RotateCcw,
  Zap,
  Library,
} from 'lucide-react';
import { cn } from '../lib/utils';

const api = window.testForgeApi;

export function Toolbar(): JSX.Element {
  const {
    browserStatus,
    recordingState,
    setRecordingState,
    steps,
    currentUrl,
    setCurrentUrl,
    addLog,
    setShowAssertionBuilder,
    setShowFunctionManager,
    setShowFunctionPicker,
    savedFunctions,
    settings,
  } = useAppStore();

  const handleLaunchBrowser = useCallback(async () => {
    addLog({
      id: '',
      type: 'info',
      message: 'Launching browser...',
      timestamp: new Date().toISOString(),
    });
    const result = await api.browser.launch({
      browser: settings.defaultBrowser,
      viewport: settings.defaultViewport,
      httpCredentials: settings.httpCredentials?.username ? settings.httpCredentials : undefined,
    });
    if (result.success) {
      addLog({
        id: '',
        type: 'success',
        message: 'Browser launched',
        timestamp: new Date().toISOString(),
      });
    } else {
      addLog({
        id: '',
        type: 'error',
        message: `Failed to launch browser: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [addLog]);

  const handleStartRecording = useCallback(async () => {
    const url = currentUrl || undefined;
    const result = await api.recording.start(url);
    if (result.success) {
      setRecordingState('recording');
      addLog({
        id: '',
        type: 'success',
        message: url ? `Recording started at ${url}` : 'Recording started',
        timestamp: new Date().toISOString(),
      });
    } else {
      addLog({
        id: '',
        type: 'error',
        message: `Failed to start recording: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [currentUrl, setRecordingState, addLog]);

  const handlePauseRecording = useCallback(async () => {
    const result = await api.recording.pause();
    if (result.success) {
      setRecordingState('paused');
      addLog({
        id: '',
        type: 'info',
        message: 'Recording paused',
        timestamp: new Date().toISOString(),
      });
    }
  }, [setRecordingState, addLog]);

  const handleResumeRecording = useCallback(async () => {
    const result = await api.recording.resume();
    if (result.success) {
      setRecordingState('recording');
      addLog({
        id: '',
        type: 'success',
        message: 'Recording resumed',
        timestamp: new Date().toISOString(),
      });
    }
  }, [setRecordingState, addLog]);

  const handleStopRecording = useCallback(async () => {
    const result = await api.recording.stop();
    if (result.success) {
      setRecordingState('idle');
      addLog({
        id: '',
        type: 'success',
        message: `Recording stopped. ${steps.length} steps recorded.`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [setRecordingState, addLog, steps.length]);

  const handleReplay = useCallback(async () => {
    if (steps.length === 0) return;
    addLog({
      id: '',
      type: 'info',
      message: `Replaying ${steps.length} steps...`,
      timestamp: new Date().toISOString(),
    });
    const result = await api.steps.replay(steps, undefined, undefined, savedFunctions);
    if (result.success) {
      addLog({
        id: '',
        type: 'success',
        message: 'Replay completed successfully',
        timestamp: new Date().toISOString(),
      });
    } else {
      addLog({
        id: '',
        type: 'error',
        message: `Replay failed at step ${(result.failedAtIndex ?? 0) + 1}: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [steps, addLog, savedFunctions]);

  const isDisconnected = browserStatus === 'disconnected';
  const isRecording = recordingState === 'recording';
  const isPaused = recordingState === 'paused';
  const isIdle = recordingState === 'idle';

  return (
    <div className="flex items-center gap-2 px-4 py-2 border-b bg-secondary/30">
      {/* App title */}
      <div className="flex items-center gap-2 mr-4">
        <div className="w-6 h-6 rounded bg-primary flex items-center justify-center">
          <span className="text-primary-foreground text-xs font-bold">TF</span>
        </div>
        <span className="font-semibold text-sm">TestForge</span>
      </div>

      {/* Divider */}
      <div className="w-px h-6 bg-border" />

      {/* URL bar */}
      <div className="flex items-center gap-2 flex-1 max-w-xl">
        <Globe className="w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          value={currentUrl}
          onChange={(e) => setCurrentUrl(e.target.value)}
          placeholder="Enter URL to record..."
          className="flex-1 bg-background border rounded px-2 py-1 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && currentUrl) {
              if (isDisconnected) {
                handleLaunchBrowser().then(() => handleStartRecording());
              } else if (isIdle) {
                handleStartRecording();
              }
            }
          }}
        />
      </div>

      {/* Divider */}
      <div className="w-px h-6 bg-border" />

      {/* Browser launch */}
      {isDisconnected && (
        <ToolbarButton onClick={handleLaunchBrowser} title="Launch Browser">
          <Globe className="w-4 h-4" />
          <span>Launch</span>
        </ToolbarButton>
      )}

      {/* Recording controls */}
      {!isDisconnected && isIdle && (
        <ToolbarButton
          onClick={handleStartRecording}
          title="Start Recording"
          variant="danger"
        >
          <Circle className="w-4 h-4 fill-current" />
          <span>Record</span>
        </ToolbarButton>
      )}

      {isRecording && (
        <>
          <ToolbarButton onClick={handlePauseRecording} title="Pause Recording">
            <Pause className="w-4 h-4" />
            <span>Pause</span>
          </ToolbarButton>
          <ToolbarButton
            onClick={handleStopRecording}
            title="Stop Recording"
            variant="danger"
          >
            <Square className="w-4 h-4 fill-current" />
            <span>Stop</span>
          </ToolbarButton>
        </>
      )}

      {isPaused && (
        <>
          <ToolbarButton
            onClick={handleResumeRecording}
            title="Resume Recording"
            variant="danger"
          >
            <Circle className="w-4 h-4 fill-current" />
            <span>Resume</span>
          </ToolbarButton>
          <ToolbarButton
            onClick={handleStopRecording}
            title="Stop Recording"
          >
            <Square className="w-4 h-4" />
            <span>Stop</span>
          </ToolbarButton>
        </>
      )}

      {/* Replay */}
      {steps.length > 0 && !isRecording && (
        <ToolbarButton onClick={handleReplay} title="Replay All Steps" variant="success">
          <Play className="w-4 h-4 fill-current" />
          <span>Replay</span>
        </ToolbarButton>
      )}

      {/* Assert */}
      {!isDisconnected && !isIdle && (
        <ToolbarButton onClick={() => setShowAssertionBuilder(true)} title="Add Assertion" variant="accent">
          <CheckCircle className="w-4 h-4" />
          <span>Assert</span>
        </ToolbarButton>
      )}

      {/* Function buttons */}
      {!isDisconnected && (
        <>
          <ToolbarButton onClick={() => setShowFunctionPicker(true)} title="Insert Function Call" variant="accent">
            <Zap className="w-4 h-4" />
            <span>Function</span>
          </ToolbarButton>
          <ToolbarButton onClick={() => setShowFunctionManager(true)} title="Manage Functions">
            <Library className="w-4 h-4" />
            <span>Functions</span>
          </ToolbarButton>
        </>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Status indicator */}
      <StatusIndicator status={browserStatus} recordingState={recordingState} />

      {/* Restart browser */}
      {!isDisconnected && isIdle && (
        <ToolbarButton
          onClick={async () => {
            addLog({
              id: '',
              type: 'info',
              message: 'Restarting browser...',
              timestamp: new Date().toISOString(),
            });
            const res = await api.browser.reconnect({
              browser: settings.defaultBrowser,
              viewport: settings.defaultViewport,
              httpCredentials: settings.httpCredentials?.username ? settings.httpCredentials : undefined,
            });
            if (res.success) {
              addLog({
                id: '',
                type: 'success',
                message: 'Browser restarted',
                timestamp: new Date().toISOString(),
              });
            } else {
              addLog({
                id: '',
                type: 'error',
                message: `Failed to restart browser: ${res.error}`,
                timestamp: new Date().toISOString(),
              });
            }
          }}
          title="Restart Browser"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Restart</span>
        </ToolbarButton>
      )}
    </div>
  );
}

function ToolbarButton({
  children,
  onClick,
  title,
  variant = 'default',
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
  variant?: 'default' | 'danger' | 'success' | 'accent';
  disabled?: boolean;
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={cn(
        'flex items-center gap-1.5 px-3 py-1.5 rounded text-sm font-medium transition-colors',
        'hover:bg-accent focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50',
        variant === 'danger' && 'text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950',
        variant === 'success' && 'text-green-600 hover:bg-green-50 dark:text-green-400 dark:hover:bg-green-950',
        variant === 'accent' && 'text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950',
        variant === 'default' && 'text-foreground',
      )}
    >
      {children}
    </button>
  );
}

function StatusIndicator({
  status,
  recordingState,
}: {
  status: string;
  recordingState: string;
}): JSX.Element {
  const isRecording = recordingState === 'recording';

  const getColor = (): string => {
    if (isRecording) return 'bg-red-500';
    if (status === 'connected') return 'bg-green-500';
    if (status === 'replaying') return 'bg-blue-500';
    return 'bg-gray-400';
  };

  const getLabel = (): string => {
    if (isRecording) return 'Recording';
    if (recordingState === 'paused') return 'Paused';
    if (status === 'replaying') return 'Replaying';
    if (status === 'connected') return 'Connected';
    return 'Disconnected';
  };

  return (
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <div className={cn('w-2 h-2 rounded-full', getColor(), isRecording && 'animate-pulse')} />
      <span>{getLabel()}</span>
    </div>
  );
}
