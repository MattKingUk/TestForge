export const IPC_CHANNELS = {
  // Browser control
  BROWSER_LAUNCH: 'browser:launch',
  BROWSER_CLOSE: 'browser:close',
  BROWSER_NAVIGATE: 'browser:navigate',
  BROWSER_STATUS: 'browser:status',
  BROWSER_RESTART: 'browser:restart',
  BROWSER_PICK_ELEMENT: 'browser:pickElement',
  BROWSER_CANCEL_PICK: 'browser:cancelPick',

  // Recording
  RECORDING_START: 'recording:start',
  RECORDING_PAUSE: 'recording:pause',
  RECORDING_RESUME: 'recording:resume',
  RECORDING_STOP: 'recording:stop',
  RECORDING_STEP_ADDED: 'recording:step-added',

  // Step operations
  STEP_REPLAY: 'step:replay',
  STEP_EXECUTE: 'step:execute',

  // Filesystem
  FS_OPEN_FOLDER: 'fs:openFolder',
  FS_READ_DIR: 'fs:readDir',
  FS_READ_FILE: 'fs:readFile',
  FS_WRITE_FILE: 'fs:writeFile',
  FS_CREATE_FILE: 'fs:createFile',
  FS_DELETE_FILE: 'fs:deleteFile',

  // Ollama
  OLLAMA_GENERATE: 'ollama:generate',
} as const;

export type BrowserStatus = 'disconnected' | 'connected' | 'recording' | 'replaying';
