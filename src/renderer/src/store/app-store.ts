import { create } from 'zustand';
import type { Step } from '../../../shared/types/steps';
import type { BrowserStatus } from '../../../shared/types/ipc-channels';

export type RecordingState = 'idle' | 'recording' | 'paused';

export interface SavedFunction {
  id: string;
  name: string;
  description?: string;
  parameters: Array<{ name: string; type: 'string' | 'number' | 'boolean'; default?: string }>;
  steps: Step[];
  returnsValue?: boolean;
}

// File system tree entry
export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  children?: FsEntry[];
}

// An open editor tab 
export type EditorTabKind = 'test' | 'function' | 'code';

export interface EditorTab {
  id: string;
  kind: EditorTabKind;
  label: string;
  /* For 'test': file path on disk. For 'function': function id. For 'code': source id. */
  ref: string;
  dirty?: boolean;
  steps: Step[];
  codeContent?: string; // For 'code' tabs 
  // Per-tab canvas state
  canvasPan?: { x: number; y: number };
  canvasZoom?: number;
  canvasConnections?: CanvasConnection[] | null;
  nodePositions?: Record<string, { x: number; y: number }>;
}

// Canvas connection (for custom wiring on the node editor)
export interface CanvasConnection {
  fromId: string;
  toId: string;
  fromPort: 'out' | 'then' | 'else' | 'loop-body';
  toPort: 'in';
}

interface AppState {
  // Browser
  browserStatus: BrowserStatus;
  setBrowserStatus: (status: BrowserStatus) => void;

  // File tree
  rootFolder: string | null;
  setRootFolder: (path: string | null) => void;
  fileTree: FsEntry[];
  setFileTree: (entries: FsEntry[]) => void;

  // Tabs / editors
  openTabs: EditorTab[];
  activeTabId: string | null;
  openTab: (tab: EditorTab) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  updateTabSteps: (tabId: string, steps: Step[]) => void;
  updateTabCode: (tabId: string, code: string) => void;
  setTabDirty: (tabId: string, dirty: boolean) => void;

  // Recording
  recordingState: RecordingState;
  setRecordingState: (state: RecordingState) => void;

  // Steps
  steps: Step[];
  setSteps: (steps: Step[]) => void;
  addStep: (step: Step) => void;
  insertStepAt: (index: number, step: Step) => void;
  removeStep: (id: string) => void;
  updateStep: (id: string, updates: Partial<Step>) => void;
  moveStep: (fromIndex: number, toIndex: number) => void;
  clearSteps: () => void;

  // Selection
  selectedStepId: string | null;
  setSelectedStepId: (id: string | null) => void;
  selectedStepIds: string[];
  setSelectedStepIds: (ids: string[]) => void;
  toggleSelectedStepId: (id: string) => void;

  // Replay
  replayingIndex: number | null;
  setReplayingIndex: (index: number | null) => void;

  // URL  
  currentUrl: string;
  setCurrentUrl: (url: string) => void;

  // Console log
  logs: LogEntry[];
  addLog: (entry: LogEntry) => void;
  clearLogs: () => void;

  // UI Panels/Dialogs
  showSettings: boolean;
  setShowSettings: (show: boolean) => void;
  showAssertionBuilder: boolean;
  setShowAssertionBuilder: (show: boolean) => void;
  showInsertStep: boolean;
  setShowInsertStep: (show: boolean) => void;
  insertStepIndex: number | null;
  setInsertStepIndex: (index: number | null) => void;
  editingStepId: string | null;
  setEditingStepId: (id: string | null) => void;
  insertAfterStepId: string | null;
  setInsertAfterStepId: (id: string | null) => void;
  pendingNodePosition: { x: number; y: number } | null;
  setPendingNodePosition: (pos: { x: number; y: number } | null) => void;
  insertStepType: string | null;
  setInsertStepType: (type: string | null) => void;
  showFunctionManager: boolean;
  setShowFunctionManager: (show: boolean) => void;
  showFunctionPicker: boolean;
  setShowFunctionPicker: (show: boolean) => void;

  // Functions
  savedFunctions: SavedFunction[];
  setSavedFunctions: (fns: SavedFunction[]) => void;
  addSavedFunction: (fn: SavedFunction) => void;
  removeSavedFunction: (id: string) => void;
  updateSavedFunction: (id: string, updates: Partial<SavedFunction>) => void;

  // Canvas node positions
  nodePositions: Record<string, { x: number; y: number }>;
  setNodePosition: (stepId: string, x: number, y: number) => void;
  setNodePositions: (positions: Record<string, { x: number; y: number }>) => void;

  // Error tracking for replay
  errorStepIds: string[];
  addErrorStep: (stepId: string) => void;
  clearErrorSteps: () => void;

  // Canvas connections (null = auto-compute from step order)
  canvasConnections: CanvasConnection[] | null;
  setCanvasConnections: (conns: CanvasConnection[] | null) => void;

  // Undo
  undoStack: UndoSnapshot[];
  pushUndo: () => void;
  undo: () => void;

  // Batch removal
  removeSteps: (ids: string[]) => void;

  // Settings values
  settings: AppSettings;
  updateSettings: (updates: Partial<AppSettings>) => void;
}

export interface AppSettings {
  defaultBrowser: 'chromium' | 'firefox' | 'webkit';
  defaultViewport: { width: number; height: number };
  theme: 'light' | 'dark' | 'system';
  rootTestsDirectory: string;
  defaultTimeout: number;
  ollamaModel: string;
  ollamaBaseUrl: string;
  httpCredentials?: { username: string; password: string };
}

export interface UndoSnapshot {
  steps: Step[];
  canvasConnections: CanvasConnection[] | null;
  nodePositions: Record<string, { x: number; y: number }>;
  selectedStepId: string | null;
  selectedStepIds: string[];
}

const MAX_UNDO = 50;

export interface LogEntry {
  id: string;
  type: 'info' | 'error' | 'success' | 'warning';
  message: string;
  timestamp: string;
  details?: string;
}

let logCounter = 0;

const SETTINGS_STORAGE_KEY = 'testforge-settings';

function loadPersistedSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...defaultSettings, ...parsed };
    }
  } catch { /* ignore corrupt data */ }
  return defaultSettings;
}

function persistSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch { /* ignore quota errors */ }
}

const defaultSettings: AppSettings = {
  defaultBrowser: 'chromium',
  defaultViewport: { width: 1280, height: 720 },
  theme: 'system',
  rootTestsDirectory: '',
  defaultTimeout: 5000,
  ollamaModel: 'llama3',
  ollamaBaseUrl: 'http://localhost:11434',
};

/** Sync the current active tab's steps with the store's `steps` array */
function syncStepsToActiveTab(state: AppState): Partial<AppState> {
  const { activeTabId, openTabs, steps, savedFunctions, canvasConnections, nodePositions } = state;
  if (!activeTabId) return {};
  const activeTab = openTabs.find((t) => t.id === activeTabId);
  const result: Partial<AppState> = {
    openTabs: openTabs.map((t) =>
      t.id === activeTabId
        ? { ...t, steps, dirty: true, canvasConnections, nodePositions }
        : t
    ),
  };
  // If editing a function tab, sync steps back to savedFunctions
  if (activeTab?.kind === 'function' && activeTab.ref) {
    result.savedFunctions = savedFunctions.map((f) =>
      f.id === activeTab.ref ? { ...f, steps } : f
    );
  }
  return result;
}

export const useAppStore = create<AppState>((set, get) => ({
  // Browser
  browserStatus: 'disconnected',
  setBrowserStatus: (status) => set({ browserStatus: status }),

  // File tree
  rootFolder: null,
  setRootFolder: (path) => set({ rootFolder: path }),
  fileTree: [],
  setFileTree: (entries) => set({ fileTree: entries }),

  // Tabs
  openTabs: [],
  activeTabId: null,

  openTab: (tab) =>
    set((state) => {
      // If already open, just switch to it
      const existing = state.openTabs.find((t) => t.id === tab.id);
      if (existing) {
        return {
          activeTabId: tab.id,
          steps: existing.steps,
          selectedStepId: null,
          selectedStepIds: [],
          canvasConnections: existing.canvasConnections ?? null,
          nodePositions: existing.nodePositions ?? {},
        };
      }
      return {
        openTabs: [...state.openTabs, tab],
        activeTabId: tab.id,
        steps: tab.steps,
        selectedStepId: null,
        selectedStepIds: [],
        canvasConnections: tab.canvasConnections ?? null,
        nodePositions: tab.nodePositions ?? {},
      };
    }),

  closeTab: (tabId) =>
    set((state) => {
      const newTabs = state.openTabs.filter((t) => t.id !== tabId);
      let newActiveId = state.activeTabId;
      let newSteps = state.steps;
      let newConns = state.canvasConnections;
      let newPositions = state.nodePositions;
      if (state.activeTabId === tabId) {
        if (newTabs.length > 0) {
          const lastTab = newTabs[newTabs.length - 1];
          newActiveId = lastTab.id;
          newSteps = lastTab.steps;
          newConns = lastTab.canvasConnections ?? null;
          newPositions = lastTab.nodePositions ?? {};
        } else {
          newActiveId = null;
          newSteps = [];
          newConns = null;
          newPositions = {};
        }
      }
      return {
        openTabs: newTabs,
        activeTabId: newActiveId,
        steps: newSteps,
        selectedStepId: null,
        selectedStepIds: [],
        canvasConnections: newConns,
        nodePositions: newPositions,
      };
    }),

  setActiveTab: (tabId) =>
    set((state) => {
      // Save current tab's full state (steps + canvas)
      const updatedTabs = state.activeTabId
        ? state.openTabs.map((t) =>
            t.id === state.activeTabId
              ? {
                  ...t,
                  steps: state.steps,
                  canvasConnections: state.canvasConnections,
                  nodePositions: state.nodePositions,
                }
              : t
          )
        : state.openTabs;
      const tab = updatedTabs.find((t) => t.id === tabId);
      if (!tab) return {};
      return {
        openTabs: updatedTabs,
        activeTabId: tabId,
        steps: tab.steps,
        selectedStepId: null,
        selectedStepIds: [],
        canvasConnections: tab.canvasConnections ?? null,
        nodePositions: tab.nodePositions ?? {},
      };
    }),

  updateTabSteps: (tabId, steps) =>
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.id === tabId ? { ...t, steps, dirty: true } : t
      ),
      steps: state.activeTabId === tabId ? steps : state.steps,
    })),

  updateTabCode: (tabId, code) =>
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.id === tabId ? { ...t, codeContent: code, dirty: true } : t
      ),
    })),

  setTabDirty: (tabId, dirty) =>
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.id === tabId ? { ...t, dirty } : t
      ),
    })),

  // Recording
  recordingState: 'idle',
  setRecordingState: (state) => set({ recordingState: state }),

  // Steps
  steps: [],
  setSteps: (steps) =>
    set((state) => ({ steps, ...syncStepsToActiveTab({ ...state, steps }) })),
  addStep: (step) =>
    set((state) => {
      const steps = [...state.steps, step];
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),
  insertStepAt: (index, step) =>
    set((state) => {
      const steps = [...state.steps];
      steps.splice(index, 0, step);
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),
  removeStep: (id) =>
    set((state) => {
      const steps = state.steps.filter((s) => s.id !== id);
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),
  updateStep: (id, updates) =>
    set((state) => {
      const steps = state.steps.map((s) =>
        s.id === id ? ({ ...s, ...updates } as Step) : s
      );
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),
  moveStep: (fromIndex, toIndex) =>
    set((state) => {
      const steps = [...state.steps];
      const [moved] = steps.splice(fromIndex, 1);
      steps.splice(toIndex, 0, moved);
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),
  clearSteps: () =>
    set((state) => {
      const steps: Step[] = [];
      return { steps, ...syncStepsToActiveTab({ ...state, steps }) };
    }),

  // Selection
  selectedStepId: null,
  setSelectedStepId: (id) => set({ selectedStepId: id, selectedStepIds: id ? [id] : [] }),
  selectedStepIds: [],
  setSelectedStepIds: (ids) => set({ selectedStepIds: ids, selectedStepId: ids.length === 1 ? ids[0] : ids.length > 0 ? ids[0] : null }),
  toggleSelectedStepId: (id) =>
    set((state) => {
      const ids = state.selectedStepIds.includes(id)
        ? state.selectedStepIds.filter((i) => i !== id)
        : [...state.selectedStepIds, id];
      return { selectedStepIds: ids, selectedStepId: ids.length === 1 ? ids[0] : ids.length > 0 ? ids[0] : null };
    }),

  // Replay
  replayingIndex: null,
  setReplayingIndex: (index) => set({ replayingIndex: index }),

  // URL
  currentUrl: '',
  setCurrentUrl: (url) => set({ currentUrl: url }),

  // Console log
  logs: [],
  addLog: (entry) =>
    set((state) => ({
      logs: [...state.logs.slice(-499), { ...entry, id: `log-${++logCounter}` }],
    })),
  clearLogs: () => set({ logs: [] }),

  // UI Panels
  showSettings: false,
  setShowSettings: (show) => set({ showSettings: show }),
  showAssertionBuilder: false,
  setShowAssertionBuilder: (show) => set({ showAssertionBuilder: show }),
  showInsertStep: false,
  setShowInsertStep: (show) => set({ showInsertStep: show }),
  insertStepIndex: null,
  setInsertStepIndex: (index) => set({ insertStepIndex: index }),
  editingStepId: null,
  setEditingStepId: (id) => set({ editingStepId: id }),
  insertAfterStepId: null,
  setInsertAfterStepId: (id) => set({ insertAfterStepId: id }),
  pendingNodePosition: null,
  setPendingNodePosition: (pos) => set({ pendingNodePosition: pos }),
  insertStepType: null,
  setInsertStepType: (type) => set({ insertStepType: type }),
  showFunctionManager: false,
  setShowFunctionManager: (show) => set({ showFunctionManager: show }),
  showFunctionPicker: false,
  setShowFunctionPicker: (show) => set({ showFunctionPicker: show }),

  // Functions
  savedFunctions: [],
  setSavedFunctions: (fns) => set({ savedFunctions: fns }),
  addSavedFunction: (fn) =>
    set((state) => ({ savedFunctions: [...state.savedFunctions, fn] })),
  removeSavedFunction: (id) =>
    set((state) => ({
      savedFunctions: state.savedFunctions.filter((f) => f.id !== id),
    })),
  updateSavedFunction: (id, updates) =>
    set((state) => ({
      savedFunctions: state.savedFunctions.map((f) =>
        f.id === id ? { ...f, ...updates } : f
      ),
    })),

  // Canvas node positions
  nodePositions: {},
  setNodePosition: (stepId, x, y) =>
    set((state) => ({
      nodePositions: { ...state.nodePositions, [stepId]: { x, y } },
    })),
  setNodePositions: (positions) => set({ nodePositions: positions }),

  // Error tracking
  errorStepIds: [],
  addErrorStep: (stepId) =>
    set((state) => ({
      errorStepIds: state.errorStepIds.includes(stepId)
        ? state.errorStepIds
        : [...state.errorStepIds, stepId],
    })),
  clearErrorSteps: () => set({ errorStepIds: [] }),

  // Canvas connections
  canvasConnections: null,
  setCanvasConnections: (conns) => set({ canvasConnections: conns }),

  // Undo
  undoStack: [],
  pushUndo: () =>
    set((state) => {
      const snapshot: UndoSnapshot = {
        steps: state.steps,
        canvasConnections: state.canvasConnections,
        nodePositions: state.nodePositions,
        selectedStepId: state.selectedStepId,
        selectedStepIds: state.selectedStepIds,
      };
      return { undoStack: [...state.undoStack.slice(-(MAX_UNDO - 1)), snapshot] };
    }),
  undo: () =>
    set((state) => {
      if (state.undoStack.length === 0) return {};
      const snapshot = state.undoStack[state.undoStack.length - 1];
      const restored = {
        steps: snapshot.steps,
        canvasConnections: snapshot.canvasConnections,
        nodePositions: snapshot.nodePositions,
        selectedStepId: snapshot.selectedStepId,
        selectedStepIds: snapshot.selectedStepIds,
        undoStack: state.undoStack.slice(0, -1),
      };
      return { ...restored, ...syncStepsToActiveTab({ ...state, ...restored }) };
    }),

  // Batch removal
  removeSteps: (ids) =>
    set((state) => {
      const idSet = new Set(ids);
      const steps = state.steps.filter((s) => !idSet.has(s.id));
      const conns = state.canvasConnections
        ? state.canvasConnections.filter((c) => !idSet.has(c.fromId) && !idSet.has(c.toId))
        : null;
      const positions = { ...state.nodePositions };
      for (const id of ids) delete positions[id];
      return {
        steps,
        canvasConnections: conns,
        nodePositions: positions,
        selectedStepId: null,
        selectedStepIds: [],
        ...syncStepsToActiveTab({ ...state, steps, canvasConnections: conns, nodePositions: positions }),
      };
    }),

  // Settings
  settings: loadPersistedSettings(),
  updateSettings: (updates) =>
    set((state) => {
      const newSettings = { ...state.settings, ...updates };
      persistSettings(newSettings);
      return { settings: newSettings };
    }),
}));
