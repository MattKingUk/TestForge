import { X, FileText, Zap, Code } from 'lucide-react';
import { useAppStore, type EditorTab } from '../store/app-store';
import { cn } from '../lib/utils';

const kindIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  test: FileText,
  function: Zap,
  code: Code,
};

export function TabBar(): JSX.Element {
  const { openTabs, activeTabId, setActiveTab, closeTab } = useAppStore();

  if (openTabs.length === 0) return <></>;

  return (
    <div className="flex items-center border-b bg-secondary/20 overflow-x-auto">
      {openTabs.map((tab) => {
        const isActive = tab.id === activeTabId;
        const Icon = kindIcons[tab.kind] || FileText;

        return (
          <div
            key={tab.id}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 text-xs border-r cursor-pointer shrink-0 group',
              'hover:bg-accent/50 transition-colors',
              isActive
                ? 'bg-background border-b-2 border-b-primary text-foreground'
                : 'text-muted-foreground'
            )}
            onClick={() => setActiveTab(tab.id)}
          >
            <Icon className={cn('w-3 h-3', tab.kind === 'function' && 'text-cyan-500')} />
            <span className="max-w-[120px] truncate">{tab.label}</span>
            {tab.dirty && (
              <span className="w-1.5 h-1.5 rounded-full bg-foreground/50" title="Unsaved" />
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                closeTab(tab.id);
              }}
              className="p-0.5 rounded hover:bg-accent/80 opacity-0 group-hover:opacity-100 transition-opacity ml-1"
              title="Close"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
