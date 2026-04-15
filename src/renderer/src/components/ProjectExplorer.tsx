import { useCallback, useState } from 'react';
import {
  FolderOpen,
  FolderClosed,
  File,
  Plus,
  Settings,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  Zap,
  Trash2,
} from 'lucide-react';
import { useAppStore, type FsEntry, type EditorTab, type SavedFunction } from '../store/app-store';
import { cn } from '../lib/utils';

const api = window.testForgeApi;

export function ProjectExplorer(): JSX.Element {
  const {
    setShowSettings,
    rootFolder,
    setRootFolder,
    fileTree,
    setFileTree,
    openTab,
    savedFunctions,
    addSavedFunction,
    removeSavedFunction,
    addLog,
  } = useAppStore();

  const handleOpenFolder = useCallback(async () => {
    const result = await api.fs.openFolder();
    if (result.success && result.path && result.entries) {
      setRootFolder(result.path);
      setFileTree(result.entries as FsEntry[]);
      addLog({
        id: '', type: 'success',
        message: `Opened folder: ${result.path}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [setRootFolder, setFileTree, addLog]);

  const handleRefresh = useCallback(async () => {
    if (!rootFolder) return;
    const result = await api.fs.readDir(rootFolder);
    if (result.success && result.entries) {
      setFileTree(result.entries as FsEntry[]);
    }
  }, [rootFolder, setFileTree]);

  const handleFileClick = useCallback(
    async (entry: FsEntry) => {
      if (entry.isDirectory) return;
      // Read file contents
      const result = await api.fs.readFile(entry.path);
      if (!result.success) {
        addLog({
          id: '', type: 'error',
          message: `Failed to read file: ${result.error}`,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const isJson = entry.name.endsWith('.json');
      const isFnJson = entry.name.endsWith('.fn.json');

      // Try to parse as JSON test/function file
      let steps: import('../../../shared/types/steps').Step[] = [];
      let savedNodePositions: Record<string, { x: number; y: number }> | undefined;
      let savedCanvasConnections: import('../store/app-store').CanvasConnection[] | null | undefined;
      let isTestJson = false;
      let parsedFn: { id?: string; name?: string; steps?: unknown[]; parameters?: unknown[] } | null = null;

      if (isJson) {
        try {
          const parsed = JSON.parse(result.content || '');
          if (isFnJson && parsed.name && Array.isArray(parsed.steps)) {
            // It's an .fn.json function file 
            parsedFn = parsed;
            steps = parsed.steps || [];
          } else if (Array.isArray(parsed)) {
            steps = parsed;
            isTestJson = true;
          } else if (parsed.steps && Array.isArray(parsed.steps)) {
            steps = parsed.steps;
            isTestJson = true;
            // Load persisted canvas layout
            if (parsed.nodePositions) savedNodePositions = parsed.nodePositions;
            if (parsed.canvasConnections) savedCanvasConnections = parsed.canvasConnections;
          } else {
            // JSON but not a test format 
            isTestJson = true;
          }
        } catch {
          // Not valid JSON 
        }
      }

      if (parsedFn) {
        // Open as function tab 
        const fnId = parsedFn.id || `fn-${Date.now()}`;
        const existing = savedFunctions.find((f) => f.id === fnId || f.name === parsedFn!.name);
        if (!existing) {
          addSavedFunction({
            id: fnId,
            name: parsedFn.name || entry.name.replace('.fn.json', ''),
            steps: steps,
            parameters: (parsedFn.parameters || []) as SavedFunction['parameters'],
          });
        }
        const tab: EditorTab = {
          id: `fn:${fnId}`,
          kind: 'function',
          label: `⚡ ${parsedFn.name || entry.name.replace('.fn.json', '')}`,
          ref: fnId,
          steps,
        };
        openTab(tab);
      } else if (isJson || isTestJson) {
        const tab: EditorTab = {
          id: `file:${entry.path}`,
          kind: 'test',
          label: entry.name,
          ref: entry.path,
          steps,
          nodePositions: savedNodePositions,
          canvasConnections: savedCanvasConnections ?? null,
        };
        openTab(tab);
      } else {
        // Non-JSON file 
        const tab: EditorTab = {
          id: `file:${entry.path}`,
          kind: 'code',
          label: entry.name,
          ref: entry.path,
          steps: [],
          codeContent: result.content || '',
        };
        openTab(tab);
      }
    },
    [openTab, addLog, savedFunctions, addSavedFunction]
  );

  const handleOpenFunction = useCallback(
    (fn: { id: string; name: string; steps: import('../../../shared/types/steps').Step[] }) => {
      const tab: EditorTab = {
        id: `fn:${fn.id}`,
        kind: 'function',
        label: `⚡ ${fn.name}`,
        ref: fn.id,
        steps: fn.steps,
      };
      openTab(tab);
    },
    [openTab]
  );

  const handleDeleteFile = useCallback(async (entry: FsEntry) => {
    const result = await api.fs.deleteFile(entry.path);
    if (result.success) {
      addLog({ id: '', type: 'success', message: `Deleted: ${entry.name}`, timestamp: new Date().toISOString() });
      handleRefresh();
    } else {
      addLog({ id: '', type: 'error', message: `Delete failed: ${result.error}`, timestamp: new Date().toISOString() });
    }
  }, [addLog, handleRefresh]);

  const handleDeleteFunction = useCallback((fnId: string, fnName: string) => {
    removeSavedFunction(fnId);
    addLog({ id: '', type: 'success', message: `Deleted function: ${fnName}`, timestamp: new Date().toISOString() });
  }, [removeSavedFunction, addLog]);

  const handleNewFile = useCallback(async () => {
    if (!rootFolder) {
      // No folder open 
      handleOpenFolder();
      return;
    }
    const fileName = `test-${Date.now()}.json`;
    const filePath = `${rootFolder}${rootFolder.endsWith('/') || rootFolder.endsWith('\\') ? '' : '/'}${fileName}`;
    const startStep = {
      id: `start-${Date.now()}`,
      type: 'start',
      timestamp: new Date().toISOString(),
      description: 'Start',
      createdBy: 'user',
    };
    const content = JSON.stringify({ steps: [startStep] }, null, 2);
    const result = await api.fs.createFile(filePath, content);
    if (result.success) {
      addLog({
        id: '', type: 'success',
        message: `Created new test: ${fileName}`,
        timestamp: new Date().toISOString(),
      });
      handleRefresh();
      // Open it
      const tab: EditorTab = {
        id: `file:${filePath}`,
        kind: 'test',
        label: fileName,
        ref: filePath,
        steps: [startStep as any],
      };
      openTab(tab);
    } else {
      addLog({
        id: '', type: 'error',
        message: `Failed to create file: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [rootFolder, handleOpenFolder, handleRefresh, openTab, addLog]);

  const folderName = rootFolder
    ? rootFolder.split(/[\\/]/).filter(Boolean).pop() || rootFolder
    : null;

  return (
    <div className="w-56 border-r bg-secondary/10 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Explorer
        </span>
        <div className="flex gap-1">
          <button
            className="p-1 rounded hover:bg-accent text-muted-foreground"
            title="New Test File"
            onClick={handleNewFile}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {rootFolder && (
            <button
              className="p-1 rounded hover:bg-accent text-muted-foreground"
              title="Refresh"
              onClick={handleRefresh}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            className="p-1 rounded hover:bg-accent text-muted-foreground"
            title="Settings"
            onClick={() => setShowSettings(true)}
          >
            <Settings className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto p-2">
        {!rootFolder ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <FolderOpen className="w-10 h-10 text-muted-foreground/30 mb-3" />
            <p className="text-xs text-muted-foreground mb-3">No folder open</p>
            <button
              onClick={handleOpenFolder}
              className="px-3 py-1.5 rounded text-xs bg-primary text-primary-foreground hover:opacity-90"
            >
              Open Folder
            </button>
          </div>
        ) : (
          <div className="text-xs">
            {/* Root folder */}
            <div className="flex items-center gap-1.5 px-2 py-1 font-medium text-foreground mb-1">
              <FolderOpen className="w-3.5 h-3.5 text-yellow-600" />
              <span className="truncate" title={rootFolder}>{folderName}</span>
            </div>
            {/* File tree */}
            <div className="ml-1">
              {fileTree.map((entry) => (
                <TreeNode
                  key={entry.path}
                  entry={entry}
                  depth={0}
                  onFileClick={handleFileClick}
                  onDeleteFile={handleDeleteFile}
                />
              ))}
            </div>

            {/* Functions section */}
            {savedFunctions.length > 0 && (
              <div className="mt-4 pt-3 border-t">
                <p className="px-2 py-1 text-[10px] font-semibold uppercase text-muted-foreground tracking-wider">
                  Functions
                </p>
                {savedFunctions.map((fn) => (
                  <div
                    key={fn.id}
                    className="flex items-center gap-1.5 px-2 py-1 w-full rounded hover:bg-accent cursor-pointer group"
                  >
                    <button
                      onClick={() => handleOpenFunction(fn)}
                      className="flex items-center gap-1.5 flex-1 text-left min-w-0"
                    >
                      <Zap className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                      <span className="truncate">{fn.name}</span>
                      <span className="text-muted-foreground ml-auto text-[10px] shrink-0">
                        {fn.steps.length}
                      </span>
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDeleteFunction(fn.id, fn.name); }}
                      className="p-0.5 rounded hover:bg-red-200 dark:hover:bg-red-900 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      title="Delete function"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      {rootFolder && (
        <div className="p-2 border-t">
          <button
            onClick={handleOpenFolder}
            className="text-[10px] text-muted-foreground hover:text-foreground text-center w-full"
          >
            Change folder...
          </button>
        </div>
      )}
    </div>
  );
}

function TreeNode({
  entry,
  depth,
  onFileClick,
  onDeleteFile,
}: {
  entry: FsEntry;
  depth: number;
  onFileClick: (entry: FsEntry) => void;
  onDeleteFile: (entry: FsEntry) => void;
}): JSX.Element {
  const [expanded, setExpanded] = useState(depth < 1);
  const activeTabId = useAppStore((s) => s.activeTabId);
  const isActive = activeTabId === `file:${entry.path}`;

  if (entry.isDirectory) {
    return (
      <div>
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 w-full px-2 py-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground"
          style={{ paddingLeft: `${depth * 12 + 8}px` }}
        >
          {expanded ? (
            <ChevronDown className="w-3 h-3 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0" />
          )}
          {expanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-yellow-600 shrink-0" />
          ) : (
            <FolderClosed className="w-3.5 h-3.5 text-yellow-600 shrink-0" />
          )}
          <span className="truncate">{entry.name}</span>
        </button>
        {expanded && entry.children && (
          <div>
            {entry.children.map((child) => (
              <TreeNode
                key={child.path}
                entry={child}
                depth={depth + 1}
                onFileClick={onFileClick}
                onDeleteFile={onDeleteFile}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex items-center gap-1.5 w-full px-2 py-1 rounded hover:bg-accent group',
        isActive && 'bg-accent font-medium'
      )}
      style={{ paddingLeft: `${depth * 12 + 20}px` }}
    >
      <button
        onClick={() => onFileClick(entry)}
        className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer"
      >
        <File className="w-3.5 h-3.5 text-blue-500 shrink-0" />
        <span className="truncate">{entry.name}</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onDeleteFile(entry); }}
        className="p-0.5 rounded hover:bg-red-200 dark:hover:bg-red-900 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
        title="Delete file"
      >
        <Trash2 className="w-3 h-3" />
      </button>
    </div>
  );
}
