import { useState } from 'react';
import { X } from 'lucide-react';
import { useAppStore, type AppSettings } from '../store/app-store';
import { cn } from '../lib/utils';

export function SettingsDialog(): JSX.Element {
  const { showSettings, setShowSettings, settings, updateSettings } = useAppStore();
  const [local, setLocal] = useState<AppSettings>({ ...settings });

  if (!showSettings) return <></>;

  const handleSave = () => {
    updateSettings(local);
    setShowSettings(false);
  };

  const handleCancel = () => {
    setLocal({ ...settings });
    setShowSettings(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg shadow-xl w-[520px] max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-sm font-semibold">Settings</h2>
          <button
            onClick={handleCancel}
            className="p-1 rounded hover:bg-accent text-muted-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Browser */}
          <SettingGroup label="Default Browser">
            <select
              value={local.defaultBrowser}
              onChange={(e) =>
                setLocal({ ...local, defaultBrowser: e.target.value as AppSettings['defaultBrowser'] })
              }
              className="w-full bg-background border rounded px-2 py-1.5 text-sm"
            >
              <option value="chromium">Chromium</option>
              <option value="firefox">Firefox</option>
              <option value="webkit">WebKit</option>
            </select>
          </SettingGroup>

          {/* Viewport */}
          <SettingGroup label="Default Viewport">
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground">Width</label>
                <input
                  type="number"
                  value={local.defaultViewport.width}
                  onChange={(e) =>
                    setLocal({
                      ...local,
                      defaultViewport: { ...local.defaultViewport, width: parseInt(e.target.value) || 1280 },
                    })
                  }
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                />
              </div>
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground">Height</label>
                <input
                  type="number"
                  value={local.defaultViewport.height}
                  onChange={(e) =>
                    setLocal({
                      ...local,
                      defaultViewport: { ...local.defaultViewport, height: parseInt(e.target.value) || 720 },
                    })
                  }
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                />
              </div>
            </div>
          </SettingGroup>

          {/* Theme */}
          <SettingGroup label="Theme">
            <select
              value={local.theme}
              onChange={(e) =>
                setLocal({ ...local, theme: e.target.value as AppSettings['theme'] })
              }
              className="w-full bg-background border rounded px-2 py-1.5 text-sm"
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </SettingGroup>

          {/* Root tests directory */}
          <SettingGroup label="Root Tests Directory">
            <input
              type="text"
              value={local.rootTestsDirectory}
              onChange={(e) => setLocal({ ...local, rootTestsDirectory: e.target.value })}
              placeholder="C:\Users\you\tests"
              className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              The root folder where test projects are stored.
            </p>
          </SettingGroup>

          {/* Default Timeout */}
          <SettingGroup label="Default Action Timeout (ms)">
            <input
              type="number"
              value={local.defaultTimeout}
              onChange={(e) => setLocal({ ...local, defaultTimeout: parseInt(e.target.value) || 5000 })}
              className="w-full bg-background border rounded px-2 py-1.5 text-sm"
            />
          </SettingGroup>

          {/* HTTP Credentials */}
          <SettingGroup label="HTTP Credentials">
            <div className="flex gap-2">
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground">Username</label>
                <input
                  type="text"
                  value={local.httpCredentials?.username || ''}
                  onChange={(e) =>
                    setLocal({
                      ...local,
                      httpCredentials: {
                        username: e.target.value,
                        password: local.httpCredentials?.password || '',
                      },
                    })
                  }
                  placeholder="username"
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  autoComplete="off"
                />
              </div>
              <div className="flex-1">
                <label className="text-[10px] text-muted-foreground">Password</label>
                <input
                  type="password"
                  value={local.httpCredentials?.password || ''}
                  onChange={(e) =>
                    setLocal({
                      ...local,
                      httpCredentials: {
                        username: local.httpCredentials?.username || '',
                        password: e.target.value,
                      },
                    })
                  }
                  placeholder="password"
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  autoComplete="off"
                />
              </div>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">
              HTTP authentication credentials passed to the browser context. Leave blank if not needed.
            </p>
          </SettingGroup>

          {/* Ollama Model */}
          <SettingGroup label="Ollama Model">
            <input
              type="text"
              value={local.ollamaModel}
              onChange={(e) => setLocal({ ...local, ollamaModel: e.target.value })}
              placeholder="llama3"
              className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              The Ollama model used for AI assertion generation.
            </p>
          </SettingGroup>

          {/* Ollama Base URL */}
          <SettingGroup label="Ollama Base URL">
            <input
              type="text"
              value={local.ollamaBaseUrl}
              onChange={(e) => setLocal({ ...local, ollamaBaseUrl: e.target.value })}
              placeholder="http://localhost:11434"
              className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
            />
            <p className="text-[10px] text-muted-foreground mt-1">
              The URL where Ollama is running locally.
            </p>
          </SettingGroup>
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 px-4 py-3 border-t">
          <button
            onClick={handleCancel}
            className="px-3 py-1.5 rounded text-sm border hover:bg-accent"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-3 py-1.5 rounded text-sm bg-primary text-primary-foreground hover:opacity-90"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-1.5">{label}</label>
      {children}
    </div>
  );
}
