import { useCallback, useRef, useEffect, useMemo } from 'react';
import { Save, Copy } from 'lucide-react';
import { useAppStore } from '../store/app-store';

const api = window.testForgeApi;

// ==== Syntax highlighting for TypeScript / Playwright code ====

const KEYWORDS = new Set([
  'import', 'export', 'from', 'const', 'let', 'var', 'function', 'return',
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue',
  'new', 'this', 'class', 'extends', 'async', 'await', 'try', 'catch',
  'finally', 'throw', 'typeof', 'instanceof', 'in', 'of', 'default',
  'void', 'null', 'undefined', 'true', 'false', 'type', 'interface',
  'enum', 'as', 'readonly', 'private', 'public', 'protected', 'static',
  'super', 'implements', 'abstract', 'declare', 'module', 'namespace',
  'describe', 'it', 'test', 'expect', 'beforeAll', 'afterAll', 'beforeEach', 'afterEach',
]);

const BUILTINS = new Set([
  'page', 'browser', 'context', 'locator', 'console', 'document', 'window',
  'Promise', 'Array', 'Object', 'String', 'Number', 'Boolean', 'Map', 'Set',
  'JSON', 'Math', 'Date', 'RegExp', 'Error', 'setTimeout', 'setInterval',
]);

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function highlightCode(code: string): string {
  const lines = code.split('\n');
  return lines.map((line) => highlightLine(line)).join('\n');
}

function highlightLine(line: string): string {
  const result: string[] = [];
  let i = 0;

  while (i < line.length) {
    // Single-line comment
    if (line[i] === '/' && line[i + 1] === '/') {
      result.push(`<span class="hl-comment">${escapeHtml(line.substring(i))}</span>`);
      i = line.length;
      continue;
    }

    // String (double quote)
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < line.length && line[j] !== quote) {
        if (line[j] === '\\') j++; // skip escaped char
        j++;
      }
      j++; // include closing quote
      result.push(`<span class="hl-string">${escapeHtml(line.substring(i, j))}</span>`);
      i = j;
      continue;
    }

    // Number
    if (/\d/.test(line[i]) && (i === 0 || !/\w/.test(line[i - 1]))) {
      let j = i;
      while (j < line.length && /[\d.xXa-fA-F_]/.test(line[j])) j++;
      result.push(`<span class="hl-number">${escapeHtml(line.substring(i, j))}</span>`);
      i = j;
      continue;
    }

    // Word (keyword / builtin / identifier)
    if (/[a-zA-Z_$]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[\w$]/.test(line[j])) j++;
      const word = line.substring(i, j);
      if (KEYWORDS.has(word)) {
        result.push(`<span class="hl-keyword">${escapeHtml(word)}</span>`);
      } else if (BUILTINS.has(word)) {
        result.push(`<span class="hl-builtin">${escapeHtml(word)}</span>`);
      } else if (j < line.length && line[j] === '(') {
        result.push(`<span class="hl-function">${escapeHtml(word)}</span>`);
      } else {
        result.push(escapeHtml(word));
      }
      i = j;
      continue;
    }

    // Operator / punctuation
    if (/[=!<>+\-*/%&|^~?:]/.test(line[i])) {
      let j = i;
      while (j < line.length && /[=!<>+\-*/%&|^~?:]/.test(line[j])) j++;
      result.push(`<span class="hl-operator">${escapeHtml(line.substring(i, j))}</span>`);
      i = j;
      continue;
    }

    // Brackets
    if (/[()[\]{}]/.test(line[i])) {
      result.push(`<span class="hl-bracket">${escapeHtml(line[i])}</span>`);
      i++;
      continue;
    }

    // Other (whitespace, etc.)
    result.push(escapeHtml(line[i]));
    i++;
  }

  return result.join('');
}

export function CodeEditor({ generatedCode }: { generatedCode?: string } = {}): JSX.Element {
  const { openTabs, activeTabId, updateTabCode, setTabDirty, addLog } = useAppStore();
  const tab = openTabs.find((t) => t.id === activeTabId);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const preRef = useRef<HTMLPreElement>(null);

  // When generatedCode is given, use it directly as read-only content
  const isReadOnly = generatedCode !== undefined;
  const codeContent = isReadOnly ? generatedCode : (tab?.codeContent ?? '');

  const highlighted = useMemo(() => highlightCode(codeContent), [codeContent]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (!activeTabId) return;
      updateTabCode(activeTabId, e.target.value);
    },
    [activeTabId, updateTabCode],
  );

  // Sync scroll between textarea and pre
  const handleScroll = useCallback(() => {
    if (textareaRef.current && preRef.current) {
      preRef.current.scrollTop = textareaRef.current.scrollTop;
      preRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  }, []);

  const handleSave = useCallback(async () => {
    if (!tab) return;
    const result = await api.fs.writeFile(tab.ref, codeContent);
    if (result.success) {
      setTabDirty(tab.id, false);
      addLog({
        id: '',
        type: 'success',
        message: `Saved: ${tab.label}`,
        timestamp: new Date().toISOString(),
      });
    } else {
      addLog({
        id: '',
        type: 'error',
        message: `Failed to save: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  }, [tab, codeContent, setTabDirty, addLog]);

  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(codeContent);
    addLog({
      id: '',
      type: 'info',
      message: 'Code copied to clipboard',
      timestamp: new Date().toISOString(),
    });
  }, [codeContent, addLog]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      // Ctrl+S to save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
        return;
      }

      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;

      // Tab / Shift+Tab
      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) {
          // Shift+Tab: outdent current line
          const lineStart = codeContent.lastIndexOf('\n', start - 1) + 1;
          const linePrefix = codeContent.substring(lineStart, lineStart + 2);
          if (linePrefix === '  ') {
            const newValue = codeContent.substring(0, lineStart) + codeContent.substring(lineStart + 2);
            if (activeTabId) updateTabCode(activeTabId, newValue);
            requestAnimationFrame(() => {
              target.selectionStart = target.selectionEnd = Math.max(start - 2, lineStart);
            });
          }
        } else {
          // Tab: indent
          const newValue = codeContent.substring(0, start) + '  ' + codeContent.substring(end);
          if (activeTabId) updateTabCode(activeTabId, newValue);
          requestAnimationFrame(() => {
            target.selectionStart = target.selectionEnd = start + 2;
          });
        }
        return;
      }

      // Enter: auto-indent
      if (e.key === 'Enter') {
        e.preventDefault();
        const lineStart = codeContent.lastIndexOf('\n', start - 1) + 1;
        const line = codeContent.substring(lineStart, start);
        const indent = line.match(/^(\s*)/)?.[1] || '';
        // Extra indent after { or (
        const lastChar = codeContent[start - 1];
        const extra = lastChar === '{' || lastChar === '(' ? '  ' : '';
        const insert = '\n' + indent + extra;
        const newValue = codeContent.substring(0, start) + insert + codeContent.substring(end);
        if (activeTabId) updateTabCode(activeTabId, newValue);
        requestAnimationFrame(() => {
          target.selectionStart = target.selectionEnd = start + insert.length;
        });
        return;
      }

      // Auto-close brackets
      const pairs: Record<string, string> = { '{': '}', '(': ')', '[': ']', '"': '"', "'": "'", '`': '`' };
      if (pairs[e.key] && start === end) {
        e.preventDefault();
        const insert = e.key + pairs[e.key];
        const newValue = codeContent.substring(0, start) + insert + codeContent.substring(end);
        if (activeTabId) updateTabCode(activeTabId, newValue);
        requestAnimationFrame(() => {
          target.selectionStart = target.selectionEnd = start + 1;
        });
      }
    },
    [codeContent, activeTabId, updateTabCode, handleSave],
  );

  // Line numbers
  const lineCount = codeContent.split('\n').length;
  const lineNumbers = Array.from({ length: lineCount }, (_, i) => i + 1);

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-2 px-3 py-1.5 border-b bg-secondary/10">
        <span className="text-xs font-medium text-muted-foreground flex-1">
          {isReadOnly ? 'Generated Code' : (tab?.label || 'Code')}
        </span>
        <button
          onClick={handleCopy}
          className="p-1 rounded hover:bg-accent text-muted-foreground text-xs"
          title="Copy to clipboard"
        >
          <Copy className="w-3.5 h-3.5" />
        </button>
        {!isReadOnly && (
          <button
            onClick={handleSave}
            className="p-1 rounded hover:bg-accent text-muted-foreground text-xs"
            title="Save file"
          >
            <Save className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Code editor with syntax highlighting overlay */}
      <div className="flex-1 flex overflow-hidden">
        {/* Line numbers */}
        <div className="shrink-0 bg-secondary/20 border-r select-none py-4 px-2 text-right overflow-hidden">
          {lineNumbers.map((n) => (
            <div key={n} className="text-[11px] leading-[1.375rem] font-mono text-muted-foreground/50">
              {n}
            </div>
          ))}
        </div>

        {/* Editor area */}
        <div className="flex-1 relative overflow-auto">
          {/* Highlighted code (background) */}
          <pre
            ref={preRef}
            className="code-highlight absolute inset-0 p-4 text-sm font-mono leading-[1.375rem] whitespace-pre overflow-auto pointer-events-none m-0"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: highlighted + '\n' }}
          />
          {/* Transparent textarea */}
          <textarea
            ref={textareaRef}
            value={codeContent}
            onChange={isReadOnly ? undefined : handleChange}
            onKeyDown={isReadOnly ? undefined : handleKeyDown}
            onScroll={handleScroll}
            readOnly={isReadOnly}
            className="absolute inset-0 w-full h-full p-4 text-sm font-mono leading-[1.375rem] resize-none bg-transparent text-transparent caret-foreground focus:outline-none whitespace-pre overflow-auto"
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
          />
        </div>
      </div>
    </div>
  );
}
