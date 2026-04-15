import { ipcMain, dialog, BrowserWindow } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { IPC_CHANNELS } from '@shared/types/ipc-channels';

export interface FsEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  children?: FsEntry[];
}

function readDirRecursive(dirPath: string, depth: number, maxDepth: number): FsEntry[] {
  if (depth >= maxDepth) return [];
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    return entries
      .filter((e) => !e.name.startsWith('.'))
      .sort((a, b) => {
        // Directories first, then alphabetical
        if (a.isDirectory() && !b.isDirectory()) return -1;
        if (!a.isDirectory() && b.isDirectory()) return 1;
        return a.name.localeCompare(b.name);
      })
      .map((entry) => {
        const fullPath = path.join(dirPath, entry.name);
        const isDir = entry.isDirectory();
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: isDir,
          children: isDir ? readDirRecursive(fullPath, depth + 1, maxDepth) : undefined,
        };
      });
  } catch {
    return [];
  }
}

// Track the currently opened root folder for path validation
let currentRootFolder: string | null = null;

/** Validate that a path is within the current root folder to prevent path traversal */
function isPathWithinRoot(filePath: string): boolean {
  if (!currentRootFolder) return false;
  const resolved = path.resolve(filePath);
  const root = path.resolve(currentRootFolder);
  return resolved === root || resolved.startsWith(root + path.sep);
}

export function registerFsHandlers(): void {
  // Open folder dialog
  ipcMain.handle(IPC_CHANNELS.FS_OPEN_FOLDER, async () => {
    try {
      const win = BrowserWindow.getFocusedWindow();
      if (!win) return { success: false, error: 'No focused window' };

      const result = await dialog.showOpenDialog(win, {
        properties: ['openDirectory'],
        title: 'Select Test Folder',
      });

      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, error: 'Cancelled' };
      }

      const folderPath = result.filePaths[0];
      currentRootFolder = folderPath;
      const entries = readDirRecursive(folderPath, 0, 5);
      return { success: true, path: folderPath, entries };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Read directory tree
  ipcMain.handle(IPC_CHANNELS.FS_READ_DIR, async (_event, dirPath: string) => {
    try {
      if (!isPathWithinRoot(dirPath)) {
        return { success: false, error: 'Path outside project folder' };
      }
      const stat = fs.statSync(dirPath);
      if (!stat.isDirectory()) {
        return { success: false, error: 'Not a directory' };
      }
      const entries = readDirRecursive(dirPath, 0, 5);
      return { success: true, entries };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Read file contents
  ipcMain.handle(IPC_CHANNELS.FS_READ_FILE, async (_event, filePath: string) => {
    try {
      if (!isPathWithinRoot(filePath)) {
        return { success: false, error: 'Path outside project folder' };
      }
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) {
        return { success: false, error: 'Not a file' };
      }
      const content = fs.readFileSync(filePath, 'utf-8');
      return { success: true, content };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Write file contents
  ipcMain.handle(IPC_CHANNELS.FS_WRITE_FILE, async (_event, filePath: string, content: string) => {
    try {
      if (!isPathWithinRoot(filePath)) {
        return { success: false, error: 'Path outside project folder' };
      }
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(filePath, content, 'utf-8');
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Create new file
  ipcMain.handle(IPC_CHANNELS.FS_CREATE_FILE, async (_event, filePath: string, content?: string) => {
    try {
      if (!isPathWithinRoot(filePath)) {
        return { success: false, error: 'Path outside project folder' };
      }
      const dir = path.dirname(filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      if (fs.existsSync(filePath)) {
        return { success: false, error: 'File already exists' };
      }
      fs.writeFileSync(filePath, content || '', 'utf-8');
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });

  // Delete file
  ipcMain.handle(IPC_CHANNELS.FS_DELETE_FILE, async (_event, filePath: string) => {
    try {
      if (!isPathWithinRoot(filePath)) {
        return { success: false, error: 'Path outside project folder' };
      }
      if (!fs.existsSync(filePath)) {
        return { success: false, error: 'File does not exist' };
      }
      fs.unlinkSync(filePath);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  });
}
