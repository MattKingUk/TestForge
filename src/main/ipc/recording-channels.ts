import { ipcMain, BrowserWindow } from 'electron';
import { IPC_CHANNELS } from '@shared/types/ipc-channels';
import { actionRecorder } from '../browser/action-recorder';
import type { Step } from '@shared/types/steps';

export function registerRecordingHandlers(): void {
  ipcMain.handle(IPC_CHANNELS.RECORDING_START, async (_event, request?: { url?: string }) => {
    try {
      await actionRecorder.start(request?.url);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.RECORDING_PAUSE, async () => {
    try {
      await actionRecorder.pause();
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.RECORDING_RESUME, async () => {
    try {
      await actionRecorder.resume();
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  ipcMain.handle(IPC_CHANNELS.RECORDING_STOP, async () => {
    try {
      const steps = await actionRecorder.stop();
      return { success: true, steps };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // Forward recorded steps to all renderer windows
  actionRecorder.on('stepAdded', (step: Step) => {
    const windows = BrowserWindow.getAllWindows();
    windows.forEach(w => {
      w.webContents.send(IPC_CHANNELS.RECORDING_STEP_ADDED, step);
    });
  });
}
