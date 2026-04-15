import { useState } from 'react';
import { useAppStore, type LogEntry } from '../store/app-store';
import { cn } from '../lib/utils';
import { Trash2 } from 'lucide-react';

type ConsoleTab = 'log' | 'network' | 'errors';

export function ConsolePanel(): JSX.Element {
  const { logs, clearLogs } = useAppStore();
  const [activeTab, setActiveTab] = useState<ConsoleTab>('log');

  const filteredLogs =
    activeTab === 'errors'
      ? logs.filter((l) => l.type === 'error' || l.type === 'warning')
      : activeTab === 'network'
        ? logs.filter((l) => l.message.toLowerCase().includes('network') || l.message.toLowerCase().includes('request') || l.message.toLowerCase().includes('response') || l.message.includes('http'))
        : logs;

  return (
    <div className="h-48 border-t flex flex-col">
      {/* Tabs and controls */}
      <div className="flex items-center justify-between px-3 py-1 border-b bg-secondary/20">
        <div className="flex gap-3">
          <TabButton active={activeTab === 'log'} onClick={() => setActiveTab('log')}>
            Run Log
          </TabButton>
          <TabButton active={activeTab === 'network'} onClick={() => setActiveTab('network')}>
            Network
          </TabButton>
          <TabButton active={activeTab === 'errors'} onClick={() => setActiveTab('errors')}>
            Errors {logs.filter((l) => l.type === 'error').length > 0 && (
              <span className="ml-1 px-1 rounded-full bg-destructive text-destructive-foreground text-[9px]">
                {logs.filter((l) => l.type === 'error').length}
              </span>
            )}
          </TabButton>
        </div>
        <button
          onClick={clearLogs}
          className="p-1 rounded hover:bg-accent text-muted-foreground"
          title="Clear log"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Log entries */}
      <div className="flex-1 overflow-y-auto font-mono text-xs p-2 space-y-0.5">
        {filteredLogs.length === 0 && (
          <p className="text-muted-foreground text-center py-4">
            {activeTab === 'errors' ? 'No errors' : activeTab === 'network' ? 'No network activity' : 'No log entries yet'}
          </p>
        )}
        {filteredLogs.map((entry) => (
          <LogEntryRow key={entry.id} entry={entry} />
        ))}
      </div>
    </div>
  );
}

function LogEntryRow({ entry }: { entry: LogEntry }): JSX.Element {
  return (
    <div
      className={cn(
        'flex gap-2 px-2 py-0.5 rounded',
        entry.type === 'error' && 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300',
        entry.type === 'success' && 'text-green-700 dark:text-green-400',
        entry.type === 'warning' && 'text-yellow-700 dark:text-yellow-400',
        entry.type === 'info' && 'text-muted-foreground'
      )}
    >
      <span className="shrink-0 opacity-50">
        {new Date(entry.timestamp).toLocaleTimeString()}
      </span>
      <span className="shrink-0 w-3">
        {entry.type === 'error' && '✕'}
        {entry.type === 'success' && '✓'}
        {entry.type === 'warning' && '⚠'}
        {entry.type === 'info' && '→'}
      </span>
      <span className="break-all">{entry.message}</span>
      {entry.details && (
        <span className="opacity-60 break-all"> - {entry.details}</span>
      )}
    </div>
  );
}

function TabButton({
  children,
  active = false,
  onClick,
}: {
  children: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}): JSX.Element {
  return (
    <button
      onClick={onClick}
      className={cn(
        'text-xs py-1 px-2 rounded transition-colors',
        active
          ? 'bg-accent text-foreground font-medium'
          : 'text-muted-foreground hover:text-foreground'
      )}
    >
      {children}
    </button>
  );
}
