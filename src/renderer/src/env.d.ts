/// <reference types="vite/client" />

interface Window {
  testForgeApi: {
    invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    send: (channel: string, ...args: unknown[]) => void;
    on: (channel: string, callback: (...args: unknown[]) => void) => () => void;
    once: (channel: string, callback: (...args: unknown[]) => void) => void;
    browser: {
      launch: (options?: {
        browser?: string;
        viewport?: { width: number; height: number };
        httpCredentials?: { username: string; password: string };
      }) => Promise<{ success: boolean; error?: string }>;
      close: () => Promise<{ success: boolean; error?: string }>;
      navigate: (url: string) => Promise<{ success: boolean; error?: string }>;
      getStatus: () => Promise<{ status: string }>;
      reconnect: (options?: {
        browser?: string;
        viewport?: { width: number; height: number };
        httpCredentials?: { username: string; password: string };
      }) => Promise<{ success: boolean; error?: string }>;
      pickElement: () => Promise<{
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
      }>;
      cancelPick: () => Promise<{ success: boolean; error?: string }>;
    };
    recording: {
      start: (url?: string) => Promise<{ success: boolean; error?: string }>;
      pause: () => Promise<{ success: boolean; error?: string }>;
      resume: () => Promise<{ success: boolean; error?: string }>;
      stop: () => Promise<{
        success: boolean;
        steps?: unknown[];
        error?: string;
      }>;
    };
    steps: {
      replay: (
        steps: unknown[],
        fromIndex?: number,
        toIndex?: number,
        savedFunctions?: unknown[]
      ) => Promise<{
        success: boolean;
        failedAtIndex?: number;
        error?: string;
      }>;
      execute: (step: unknown) => Promise<{ success: boolean; error?: string }>;
    };
    fs: {
      openFolder: () => Promise<{
        success: boolean;
        path?: string;
        entries?: Array<{ name: string; path: string; isDirectory: boolean; children?: unknown[] }>;
        error?: string;
      }>;
      readDir: (dirPath: string) => Promise<{
        success: boolean;
        entries?: Array<{ name: string; path: string; isDirectory: boolean; children?: unknown[] }>;
        error?: string;
      }>;
      readFile: (filePath: string) => Promise<{ success: boolean; content?: string; error?: string }>;
      writeFile: (filePath: string, content: string) => Promise<{ success: boolean; error?: string }>;
      createFile: (filePath: string, content?: string) => Promise<{ success: boolean; error?: string }>;
      deleteFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
    };
    ollama: {
      generate: (
        prompt: string,
        model?: string,
        baseUrl?: string
      ) => Promise<{ success: boolean; response?: string; error?: string }>;
    };
  };
}
