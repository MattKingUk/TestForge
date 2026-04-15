import { ipcMain } from 'electron';
import { IPC_CHANNELS } from '@shared/types/ipc-channels';
import * as http from 'http';

interface OllamaRequest {
  prompt: string;
  model?: string;
  baseUrl?: string;
}

function ollamaGenerate(prompt: string, model: string, baseUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = new URL('/api/generate', baseUrl);
    const body = JSON.stringify({
      model,
      prompt,
      stream: false,
    });

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 120000,
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            const parsed = JSON.parse(data);
            resolve(parsed.response || '');
          } catch {
            reject(new Error('Failed to parse Ollama response'));
          }
        });
      }
    );

    req.on('error', (err) => reject(err));
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Ollama request timed out'));
    });
    req.write(body);
    req.end();
  });
}

export function registerOllamaHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.OLLAMA_GENERATE, async (_event, request: OllamaRequest) => {
    try {
      const model = request.model || 'llama3';
      const baseUrl = request.baseUrl || 'http://localhost:11434';

      // Validate URL scheme is http only (Ollama runs locally)
      try {
        const parsed = new URL(baseUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          return { success: false, error: 'Ollama base URL must use http or https protocol' };
        }
      } catch {
        return { success: false, error: 'Invalid Ollama base URL' };
      }

      const response = await ollamaGenerate(request.prompt, model, baseUrl);
      return { success: true, response };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });
}
