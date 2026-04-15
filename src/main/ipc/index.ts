import { registerBrowserHandlers } from './browser-channels';
import { registerRecordingHandlers } from './recording-channels';
import { registerFsHandlers } from './fs-channels';
import { registerOllamaHandlers } from './ollama-channels';

export function registerIpcHandlers(): void {
  registerBrowserHandlers();
  registerRecordingHandlers();
  registerFsHandlers();
  registerOllamaHandlers();
}
