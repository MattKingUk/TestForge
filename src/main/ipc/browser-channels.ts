import { ipcMain, BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '@shared/types/ipc-channels';
import { browserManager } from '../browser/browser-manager';
import { actionApi } from '../browser/action-api';
import type { Step } from '@shared/types/steps';

// Store last launch options so auto-relaunch uses the same settings
let lastLaunchOptions: {
  browser?: string;
  viewport?: { width: number; height: number };
  httpCredentials?: { username: string; password: string };
} = {};

export function registerBrowserHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.BROWSER_LAUNCH, async (_event, options?: {
    browser?: string;
    viewport?: { width: number; height: number };
    httpCredentials?: { username: string; password: string };
  }) => {
    try {
      if (options) lastLaunchOptions = options;
      await browserManager.launch(options);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_CLOSE, async () => {
    try {
      await browserManager.close();
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_NAVIGATE, async (_event, request: { url: string }) => {
    try {
      await browserManager.navigate(request.url);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_STATUS, () => {
    return { status: browserManager.getStatus() };
  });

  ipcMain.handle(IPC_CHANNELS.BROWSER_RESTART, async (_event, options?: {
    browser?: string;
    viewport?: { width: number; height: number };
    httpCredentials?: { username: string; password: string };
  }) => {
    try {
      if (options) lastLaunchOptions = options;
      await browserManager.restart(options);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Replay a set of steps
  ipcMain.handle(IPC_CHANNELS.STEP_REPLAY, async (_event, request: {
    steps: Step[];
    fromIndex?: number;
    toIndex?: number;
    savedFunctions?: Array<{ id: string; steps: Step[]; parameters: Array<{ name: string }> }>;
  }) => {
    try {
      // Auto-launch browser if not connected
      if (!browserManager.isConnected()) {
        await browserManager.launch(lastLaunchOptions);
      }
      browserManager.setStatus('replaying');
      // Register any saved functions so functionCall steps can reference them
      if (request.savedFunctions) {
        actionApi.registerFunctions(request.savedFunctions);
      }
      // Set up callback to report inner function step errors
      actionApi.onFunctionStepError = (functionRef, step, index, error) => {
        const windows = BrowserWindow.getAllWindows();
        windows.forEach(w => w.webContents.send('replay:functionStepError', { functionRef, step, index, error }));
      };
      const result = await actionApi.executeSteps(request.steps, {
        fromIndex: request.fromIndex,
        toIndex: request.toIndex,
        onStepStart: (step, index) => {
          const windows = BrowserWindow.getAllWindows();
          windows.forEach(w => w.webContents.send('replay:stepStart', { step, index }));
        },
        onStepComplete: (step, index) => {
          const windows = BrowserWindow.getAllWindows();
          windows.forEach(w => w.webContents.send('replay:stepComplete', { step, index }));
        },
        onStepError: (step, index, error) => {
          const windows = BrowserWindow.getAllWindows();
          windows.forEach(w => w.webContents.send('replay:stepError', { step, index, error: error.message }));
        },
      });
      actionApi.onFunctionStepError = undefined;
      browserManager.setStatus('connected');
      return result;
    } catch (err) {
      actionApi.onFunctionStepError = undefined;
      browserManager.setStatus('connected');
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Execute a single step programmatically
  ipcMain.handle(IPC_CHANNELS.STEP_EXECUTE, async (_event, step: Step) => {
    try {
      await actionApi.executeStep(step);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Interactive element picker (injects highlight overlay, waits for user click)
  ipcMain.handle(IPC_CHANNELS.BROWSER_PICK_ELEMENT, async () => {
    try {
      const page = browserManager.getPage();
      if (!page) return { success: false, error: 'Browser not launched' };

      const element = await page.evaluate(() => {
        return new Promise<{
          tag: string;
          text: string;
          selector: string;
          id?: string;
          testId?: string;
          className?: string;
        } | null>((resolve) => {
          const doc = (globalThis as any).document;

          // Create highlight overlay
          const overlay = doc.createElement('div');
          overlay.id = '__testforge_picker_overlay';
          overlay.style.cssText =
            'position:fixed;pointer-events:none;border:2px solid #3b82f6;' +
            'background:rgba(59,130,246,0.12);z-index:2147483647;transition:all 0.05s ease;display:none;border-radius:3px;';
          doc.body.appendChild(overlay);

          // Label to show selector
          const label = doc.createElement('div');
          label.id = '__testforge_picker_label';
          label.style.cssText =
            'position:fixed;z-index:2147483647;pointer-events:none;background:#1e293b;color:#f8fafc;' +
            'font:11px/1.4 monospace;padding:3px 8px;border-radius:4px;white-space:nowrap;display:none;max-width:400px;overflow:hidden;text-overflow:ellipsis;';
          doc.body.appendChild(label);

          let currentEl: any = null;

          function getCssSelector(el: any): string {
            if (el.id && /^[a-zA-Z][\w-]*$/.test(el.id)) return '#' + el.id;
            const parts: string[] = [];
            let cur: any = el;
            while (cur && cur !== doc.body && cur !== doc.documentElement) {
              let sel = cur.tagName.toLowerCase();
              if (cur.id && /^[a-zA-Z][\w-]*$/.test(cur.id)) {
                parts.unshift('#' + cur.id);
                break;
              }
              if (cur.className && typeof cur.className === 'string') {
                const classes = cur.className.trim().split(/\s+/).filter((c: string) => c.length > 0 && c.length < 50);
                if (classes.length > 0) sel += '.' + classes.slice(0, 2).join('.');
              }
              const parent = cur.parentElement;
              if (parent) {
                const siblings = Array.from(parent.children).filter((s: any) => s.tagName === cur!.tagName);
                if (siblings.length > 1) {
                  sel += ':nth-of-type(' + (siblings.indexOf(cur) + 1) + ')';
                }
              }
              parts.unshift(sel);
              cur = cur.parentElement;
            }
            return parts.join(' > ');
          }

          function buildSelector(el: any): string {
            const testId = el.getAttribute('data-testid') || el.getAttribute('data-test-id') || el.getAttribute('data-cy');
            if (testId) return '[data-testid="' + testId + '"]';
            if (el.id && /^[a-zA-Z][\w-]*$/.test(el.id)) return '#' + el.id;
            return getCssSelector(el);
          }

          function onMouseMove(e: any) {
            const target = doc.elementFromPoint(e.clientX, e.clientY);
            if (!target || target === overlay || target === label) return;
            if (target === currentEl) return;
            currentEl = target;
            const rect = target.getBoundingClientRect();
            overlay.style.left = rect.left + 'px';
            overlay.style.top = rect.top + 'px';
            overlay.style.width = rect.width + 'px';
            overlay.style.height = rect.height + 'px';
            overlay.style.display = 'block';
            // Position label above or below element
            const sel = buildSelector(target);
            label.textContent = target.tagName.toLowerCase() + ' - ' + sel;
            label.style.display = 'block';
            const labelTop = rect.top - 26;
            label.style.left = Math.max(0, rect.left) + 'px';
            label.style.top = (labelTop > 0 ? labelTop : rect.bottom + 4) + 'px';
          }

          function onClick(e: any) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            cleanup();
            const target = currentEl || doc.elementFromPoint(e.clientX, e.clientY);
            if (!target) { resolve(null); return; }
            const tag = target.tagName.toLowerCase();
            const text = (target.textContent || '').trim().substring(0, 80);
            const id = target.id || undefined;
            const testId = target.getAttribute('data-testid') || target.getAttribute('data-test-id') || target.getAttribute('data-cy') || undefined;
            const className = target.className && typeof target.className === 'string'
              ? target.className.split(/\s+/).slice(0, 3).join('.')
              : undefined;
            resolve({ tag, text, selector: buildSelector(target), id, testId, className });
          }

          function onKeyDown(e: any) {
            if (e.key === 'Escape') {
              e.preventDefault();
              cleanup();
              resolve(null);
            }
          }

          function cleanup() {
            doc.removeEventListener('mousemove', onMouseMove, true);
            doc.removeEventListener('click', onClick, true);
            doc.removeEventListener('keydown', onKeyDown, true);
            overlay.remove();
            label.remove();
          }

          doc.addEventListener('mousemove', onMouseMove, true);
          doc.addEventListener('click', onClick, true);
          doc.addEventListener('keydown', onKeyDown, true);
        });
      });

      if (!element) return { success: true, element: null, cancelled: true };
      return { success: true, element };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Cancel an in-progress element pick by simulating Escape in the browser page
  ipcMain.handle(IPC_CHANNELS.BROWSER_CANCEL_PICK, async () => {
    try {
      const page = browserManager.getPage();
      if (!page) return { success: false, error: 'Browser not launched' };
      await page.keyboard.press('Escape');
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Forward browser status changes to all renderer windows
  browserManager.on('statusChanged', (status: string) => {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(w => w.webContents.send(IPC_CHANNELS.BROWSER_STATUS, { status }));
  });
}
