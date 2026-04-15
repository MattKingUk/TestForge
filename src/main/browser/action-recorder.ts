import { Page, Dialog, Download, Frame } from 'playwright';
import { EventEmitter } from 'events';
import { browserManager } from './browser-manager';
import { getRecordingScript } from './selector-generator';
import { stepFactory } from '../services/step-factory';
import type { Step } from '@shared/types/steps';

/**
 * Captures user interactions in the Playwright-controlled browser
 * and converts them to TestForge step objects.
 */
export class ActionRecorder extends EventEmitter {
  private isRecording = false;
  private recordedSteps: Step[] = [];
  private cleanupFns: Array<() => void> = [];
  private exposedFunctionSet = new WeakSet<Page>();
  private lastNavigationUrl = '';

  getSteps(): Step[] {
    return [...this.recordedSteps];
  }

  isActive(): boolean {
    return this.isRecording;
  }

  async start(url?: string): Promise<void> {
    const page = browserManager.getPage();
    if (!page) throw new Error('Browser not launched');

    this.recordedSteps = [];
    this.isRecording = true;

    await this.setupRecording(page);

    if (url) {
      await page.goto(url, { waitUntil: 'domcontentloaded' });
      const navStep = stepFactory.createStep('navigate', { url });
      this.addStep(navStep);
      this.lastNavigationUrl = url;
    }

    browserManager.setStatus('recording');
  }

  async pause(): Promise<void> {
    const page = browserManager.getPage();
    if (page) {
      try {
        await page.evaluate('window.__testforge_setRecording && window.__testforge_setRecording(false)');
      } catch { /* page may have navigated */ }
    }
    this.isRecording = false;
    browserManager.setStatus('connected');
  }

  async resume(): Promise<void> {
    const page = browserManager.getPage();
    if (!page) throw new Error('Browser not launched');

    this.isRecording = true;
    await this.setupRecording(page);
    browserManager.setStatus('recording');
  }

  async stop(): Promise<Step[]> {
    const page = browserManager.getPage();
    if (page) {
      try {
        await page.evaluate('window.__testforge_setRecording && window.__testforge_setRecording(false)');
      } catch { /* page may have navigated */ }
    }
    this.isRecording = false;
    this.cleanup();
    browserManager.setStatus('connected');
    return [...this.recordedSteps];
  }

  addStep(step: Step): void {
    this.recordedSteps.push(step);
    this.emit('stepAdded', step);
  }

  insertStepAt(index: number, step: Step): void {
    this.recordedSteps.splice(index, 0, step);
    this.emit('stepAdded', step);
  }

  clearSteps(): void {
    this.recordedSteps = [];
  }

  private async setupRecording(page: Page): Promise<void> {
    this.cleanup();

    // Expose the recording bridge function (only once per page)
    if (!this.exposedFunctionSet.has(page)) {
      try {
        await page.exposeFunction('__testforge_record', (data: Record<string, unknown>) => {
          if (!this.isRecording) return;
          this.handleRecordedAction(data);
        });
        this.exposedFunctionSet.add(page);
      } catch {
        // Function may already be exposed if page was reused
      }
    }

    // Inject the recording script into the page
    const script = getRecordingScript();
    await page.addInitScript(script);

    // Also evaluate it immediately for the current page state
    try {
      await page.evaluate(script);
      await page.evaluate('window.__testforge_setRecording(true)');
    } catch { /* page might not be ready */ }

    // Listen for navigation events
    const onFrameNavigated = (frame: Frame): void => {
      if (!this.isRecording) return;
      if (!frame.parentFrame()) {
        const url = frame.url();
        if (url && url !== 'about:blank' && url !== this.lastNavigationUrl) {
          this.lastNavigationUrl = url;
          const step = stepFactory.createStep('navigate', {
            url,
            description: `Navigate to ${url}`,
          });
          this.addStep(step);
        }
      }
    };

    // Listen for dialog events
    const onDialog = async (dialog: Dialog): Promise<void> => {
      if (!this.isRecording) return;
      const step = stepFactory.createStep('dialog', {
        dialogType: dialog.type() as 'alert' | 'confirm' | 'prompt',
        message: dialog.message(),
        description: `Handle ${dialog.type()} dialog: "${dialog.message().substring(0, 50)}"`,
      });
      this.addStep(step);
      await dialog.accept();
    };

    // Listen for download events
    const onDownload = (download: Download): void => {
      if (!this.isRecording) return;
      const step = stepFactory.createStep('download', {
        url: download.url(),
        suggestedFilename: download.suggestedFilename(),
      });
      this.addStep(step);
    };

    page.on('framenavigated', onFrameNavigated);
    page.on('dialog', onDialog);
    page.on('download', onDownload);

    this.cleanupFns.push(() => {
      page.off('framenavigated', onFrameNavigated);
      page.off('dialog', onDialog);
      page.off('download', onDownload);
    });

    // Inject recording script into new frames (for iframe support)
    const onFrameAttached = async (frame: Frame): Promise<void> => {
      try {
        await frame.evaluate(script);
        await frame.evaluate('window.__testforge_setRecording(true)');
      } catch {
        // Frame may not be ready or is cross-origin
      }
    };

    page.on('frameattached', onFrameAttached);
    this.cleanupFns.push(() => {
      page.off('frameattached', onFrameAttached);
    });

    // Re-inject script after navigations (the init script handles new pages,
    // but explicit evaluate ensures the current page is set up)
    const onLoad = async (): Promise<void> => {
      try {
        await page.evaluate(script);
        await page.evaluate('window.__testforge_setRecording(true)');
      } catch { /* ignore */ }
    };
    page.on('load', onLoad);
    this.cleanupFns.push(() => {
      page.off('load', onLoad);
    });
  }

  private handleRecordedAction(data: Record<string, unknown>): void {
    const step = stepFactory.createStepFromRecording(data);
    if (step) {
      this.addStep(step);
    }
  }

  private cleanup(): void {
    for (const fn of this.cleanupFns) {
      try { fn(); } catch { /* ignore */ }
    }
    this.cleanupFns = [];
  }
}

export const actionRecorder = new ActionRecorder();
