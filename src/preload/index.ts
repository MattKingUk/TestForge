import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '@shared/types/ipc-channels';

type IpcChannel = string;

const validChannels = new Set(Object.values(IPC_CHANNELS));

const api = {
  invoke: (channel: IpcChannel, ...args: unknown[]): Promise<unknown> => {
    if (validChannels.has(channel as typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS])) {
      return ipcRenderer.invoke(channel, ...args);
    }
    return Promise.reject(new Error(`Invalid IPC channel: ${channel}`));
  },

  send: (channel: IpcChannel, ...args: unknown[]): void => {
    if (validChannels.has(channel as typeof IPC_CHANNELS[keyof typeof IPC_CHANNELS])) {
      ipcRenderer.send(channel, ...args);
    }
  },

  on: (channel: string, callback: (...args: unknown[]) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, ...args: unknown[]): void => {
      callback(...args);
    };
    ipcRenderer.on(channel, listener);
    return () => {
      ipcRenderer.removeListener(channel, listener);
    };
  },

  once: (channel: string, callback: (...args: unknown[]) => void): void => {
    ipcRenderer.once(channel, (_event, ...args) => callback(...args));
  },

  // Typed convenience methods
  browser: {
    launch: (options?: { browser?: string; viewport?: { width: number; height: number }; httpCredentials?: { username: string; password: string } }) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_LAUNCH, options) as Promise<{ success: boolean; error?: string }>,
    close: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_CLOSE) as Promise<{ success: boolean; error?: string }>,
    navigate: (url: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_NAVIGATE, { url }) as Promise<{ success: boolean; error?: string }>,
    getStatus: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_STATUS) as Promise<{ status: string }>,
    reconnect: (options?: { browser?: string; viewport?: { width: number; height: number }; httpCredentials?: { username: string; password: string } }) =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_RESTART, options) as Promise<{ success: boolean; error?: string }>,
    pickElement: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_PICK_ELEMENT) as Promise<{
        success: boolean;
        element?: {
          tag: string;
          text: string;
          selector: string;
          id?: string;
          testId?: string;
          className?: string;
        } | null;
        cancelled?: boolean;
        error?: string;
      }>,
    cancelPick: () =>
      ipcRenderer.invoke(IPC_CHANNELS.BROWSER_CANCEL_PICK) as Promise<{ success: boolean; error?: string }>,
  },

  recording: {
    start: (url?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_START, { url }) as Promise<{ success: boolean; error?: string }>,
    pause: () =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_PAUSE) as Promise<{ success: boolean; error?: string }>,
    resume: () =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_RESUME) as Promise<{ success: boolean; error?: string }>,
    stop: () =>
      ipcRenderer.invoke(IPC_CHANNELS.RECORDING_STOP) as Promise<{ success: boolean; steps?: unknown[]; error?: string }>,
  },

  steps: {
    replay: (steps: unknown[], fromIndex?: number, toIndex?: number, savedFunctions?: unknown[]) =>
      ipcRenderer.invoke(IPC_CHANNELS.STEP_REPLAY, { steps, fromIndex, toIndex, savedFunctions }) as Promise<{ success: boolean; failedAtIndex?: number; error?: string }>,
    execute: (step: unknown) =>
      ipcRenderer.invoke(IPC_CHANNELS.STEP_EXECUTE, step) as Promise<{ success: boolean; error?: string }>,
  },

  fs: {
    openFolder: () =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_OPEN_FOLDER) as Promise<{
        success: boolean;
        path?: string;
        entries?: Array<{ name: string; path: string; isDirectory: boolean; children?: unknown[] }>;
        error?: string;
      }>,
    readDir: (dirPath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_READ_DIR, dirPath) as Promise<{
        success: boolean;
        entries?: Array<{ name: string; path: string; isDirectory: boolean; children?: unknown[] }>;
        error?: string;
      }>,
    readFile: (filePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_READ_FILE, filePath) as Promise<{
        success: boolean; content?: string; error?: string;
      }>,
    writeFile: (filePath: string, content: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_WRITE_FILE, filePath, content) as Promise<{
        success: boolean; error?: string;
      }>,
    createFile: (filePath: string, content?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_CREATE_FILE, filePath, content) as Promise<{
        success: boolean; error?: string;
      }>,
    deleteFile: (filePath: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.FS_DELETE_FILE, filePath) as Promise<{
        success: boolean; error?: string;
      }>,
  },

  ollama: {
    generate: (prompt: string, model?: string, baseUrl?: string) =>
      ipcRenderer.invoke(IPC_CHANNELS.OLLAMA_GENERATE, { prompt, model, baseUrl }) as Promise<{
        success: boolean; response?: string; error?: string;
      }>,
  },
};

contextBridge.exposeInMainWorld('testForgeApi', api);
