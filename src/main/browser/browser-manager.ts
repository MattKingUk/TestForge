import { chromium, firefox, webkit, Browser, BrowserContext, Page, BrowserType } from 'playwright';
import { EventEmitter } from 'events';
import type { BrowserStatus } from '@shared/types/ipc-channels';

export class BrowserManager extends EventEmitter {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private _status: BrowserStatus = 'disconnected';

  getStatus(): BrowserStatus {
    return this._status;
  }

  getPage(): Page | null {
    return this.page;
  }

  getContext(): BrowserContext | null {
    return this.context;
  }

  setStatus(status: BrowserStatus): void {
    this._status = status;
    this.emit('statusChanged', status);
  }

  private getBrowserType(name: string): BrowserType {
    switch (name) {
      case 'firefox':
        return firefox;
      case 'webkit':
        return webkit;
      default:
        return chromium;
    }
  }

  async launch(options?: {
    browser?: string;
    viewport?: { width: number; height: number };
    httpCredentials?: { username: string; password: string };
  }): Promise<void> {
    // Always close any existing browser first
    await this.forceClose();

    const browserType = this.getBrowserType(options?.browser || 'chromium');
    const viewport = options?.viewport || { width: 1280, height: 720 };

    this.browser = await browserType.launch({
      headless: false,
      args: ['--disable-blink-features=AutomationControlled'],
    });

    this.context = await this.browser.newContext({
      viewport,
      ignoreHTTPSErrors: true,
      httpCredentials: options?.httpCredentials || undefined,
    });

    this.page = await this.context.newPage();
    this.setStatus('connected');

    // Handle browser disconnect 
    this.browser.on('disconnected', () => {
      this.browser = null;
      this.context = null;
      this.page = null;
      this.setStatus('disconnected');
    });
  }

  async navigate(url: string): Promise<void> {
    if (!this.page) throw new Error('Browser not launched');
    await this.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  /* Force-close the browser */
  private async forceClose(): Promise<void> {
    try {
      if (this.browser) {
        await this.browser.close();
      }
    } catch {
      // Browser probably already gone 
    }
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async close(): Promise<void> {
    await this.forceClose();
    this.setStatus('disconnected');
  }

  async restart(options?: {
    browser?: string;
    viewport?: { width: number; height: number };
    httpCredentials?: { username: string; password: string };
  }): Promise<void> {
    await this.launch(options);
  }

  isConnected(): boolean {
    return this.browser?.isConnected() ?? false;
  }
}

export const browserManager = new BrowserManager();
