import { useState } from 'react';
import { X, Plus, Trash2, ChevronDown, ChevronRight, Loader2, Code, Crosshair } from 'lucide-react';
import { useAppStore, type EditorTab } from '../store/app-store';
import { cn } from '../lib/utils';
import type { AssertionStep, AssertionType, Selector } from '../../../shared/types/steps';

const api = window.testForgeApi;

type AssertionCategory = 'element' | 'page' | 'network' | 'custom';

interface AssertionTemplate {
  label: string;
  type: AssertionType;
  category: AssertionCategory;
  needsSelector: boolean;
  needsExpected: boolean;
  needsAttribute?: boolean;
  needsCssProperty?: boolean;
  needsUrl?: boolean;
  needsExpression?: boolean;
}

const ASSERTION_TEMPLATES: AssertionTemplate[] = [
  { label: 'Text equals', type: 'element:textEquals', category: 'element', needsSelector: true, needsExpected: true },
  { label: 'Text contains', type: 'element:textContains', category: 'element', needsSelector: true, needsExpected: true },
  { label: 'Text matches regex', type: 'element:textMatches', category: 'element', needsSelector: true, needsExpected: true },
  { label: 'Is visible', type: 'element:visible', category: 'element', needsSelector: true, needsExpected: false },
  { label: 'Is hidden', type: 'element:hidden', category: 'element', needsSelector: true, needsExpected: false },
  { label: 'Is enabled', type: 'element:enabled', category: 'element', needsSelector: true, needsExpected: false },
  { label: 'Is disabled', type: 'element:disabled', category: 'element', needsSelector: true, needsExpected: false },
  { label: 'Has attribute', type: 'element:hasAttribute', category: 'element', needsSelector: true, needsExpected: true, needsAttribute: true },
  { label: 'Has CSS property', type: 'element:hasCssProperty', category: 'element', needsSelector: true, needsExpected: true, needsCssProperty: true },
  { label: 'Element count', type: 'element:count', category: 'element', needsSelector: true, needsExpected: true },
  { label: 'Page title', type: 'page:title', category: 'page', needsSelector: false, needsExpected: true },
  { label: 'Page URL', type: 'page:url', category: 'page', needsSelector: false, needsExpected: true },
  { label: 'Network status', type: 'network:status', category: 'network', needsSelector: false, needsExpected: true, needsUrl: true },
  { label: 'JS expression', type: 'js:eval', category: 'custom', needsSelector: false, needsExpected: true, needsExpression: true },
];

let assertionIdCounter = 0;

export function AssertionBuilder(): JSX.Element {
  const { showAssertionBuilder, setShowAssertionBuilder, addStep, steps, insertStepIndex, addLog, settings, openTab } =
    useAppStore();
  const [selectedTemplate, setSelectedTemplate] = useState<AssertionTemplate | null>(null);
  const [selectorValue, setSelectorValue] = useState('');
  const [selectorStrategy, setSelectorStrategy] = useState<'css' | 'testId' | 'text' | 'xpath'>('css');
  const [expectedValue, setExpectedValue] = useState('');
  const [attributeName, setAttributeName] = useState('');
  const [cssProperty, setCssProperty] = useState('');
  const [urlPattern, setUrlPattern] = useState('');
  const [jsExpression, setJsExpression] = useState('');
  const [operator, setOperator] = useState<'equals' | 'contains' | 'greaterThan' | 'lessThan' | 'matches' | 'notEmpty'>('equals');
  const [expandedCategory, setExpandedCategory] = useState<AssertionCategory | null>('element');
  const [textInput, setTextInput] = useState('');
  const [mode, setMode] = useState<'structured' | 'text'>('structured');
  const [generating, setGenerating] = useState(false);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [pickingElements, setPickingElements] = useState(false);

  if (!showAssertionBuilder) return <></>;

  const resetForm = () => {
    setSelectedTemplate(null);
    setSelectorValue('');
    setSelectorStrategy('css');
    setExpectedValue('');
    setAttributeName('');
    setCssProperty('');
    setUrlPattern('');
    setJsExpression('');
    setOperator('equals');
    setTextInput('');
    setGeneratedCode(null);
  };

  const handleClose = () => {
    resetForm();
    setShowAssertionBuilder(false);
  };

  const handlePickFromBrowser = async () => {
    setPickingElements(true);
    try {
      const result = await api.browser.pickElement();
      if (result.success && result.element) {
        if (result.element.testId) {
          setSelectorStrategy('testId');
          setSelectorValue(result.element.testId);
        } else {
          setSelectorStrategy('css');
          setSelectorValue(result.element.selector);
        }
        // Pre-fill expected with text content if available
        if (result.element.text && !expectedValue) {
          setExpectedValue(result.element.text.substring(0, 100));
        }
      } else if (!result.success) {
        addLog({
          id: '', type: 'error',
          message: `Could not pick element: ${result.error || 'Browser not connected'}`,
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      addLog({
        id: '', type: 'error',
        message: `Element picker error: ${err}`,
        timestamp: new Date().toISOString(),
      });
    } finally {
      setPickingElements(false);
    }
  };

  const handleGenerateWithOllama = async () => {
    if (!textInput.trim()) return;
    setGenerating(true);
    setGeneratedCode(null);

    const prompt = `You are a test automation assertion generator. Given the following natural language description of an assertion, generate a JSON assertion step AND a Playwright TypeScript code snippet.

User description: "${textInput}"

Return ONLY valid JSON in this format (no markdown, no code fences):
{
  "assertion": {
    "assertionType": "element:textEquals|element:textContains|element:visible|element:hidden|element:enabled|element:disabled|page:title|page:url|js:eval|element:count|network:status",
    "selector": { "strategy": "css|testId|text|xpath", "value": "..." },
    "expected": "expected value",
    "operator": "equals|contains|greaterThan|lessThan|matches|notEmpty",
    "description": "human readable description"
  },
  "code": "// Playwright TypeScript code\\nawait expect(page.locator('...')).toHaveText('...');"
}

If no selector is needed (page-level assertion), omit the selector field.`;

    try {
      const result = await api.ollama.generate(
        prompt,
        settings.ollamaModel,
        settings.ollamaBaseUrl
      );

      if (!result.success) {
        addLog({
          id: '', type: 'error',
          message: `Ollama error: ${result.error}`,
          timestamp: new Date().toISOString(),
        });
        // Fall back to regex parsing
        handleAddAssertionFallback();
        return;
      }

      // Try to parse Ollama response as JSON
      try {
        // Extract JSON from response (handle markdown code fences if present)
        const responseText = result.response || '';
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (!jsonMatch) throw new Error('No JSON found in response');
        
        const parsed = JSON.parse(jsonMatch[0]);
        const a = parsed.assertion;
        const code = parsed.code || '';

        const id = `assertion-${++assertionIdCounter}-${Date.now()}`;
        const assertion: AssertionStep = {
          id,
          type: 'assertion',
          assertionType: a.assertionType as AssertionType,
          selector: a.selector ? { strategy: a.selector.strategy, value: a.selector.value } : undefined,
          expected: a.expected,
          operator: a.operator || 'equals',
          createdVia: 'text-input',
          originalInput: textInput,
          timestamp: new Date().toISOString(),
          description: a.description || textInput.substring(0, 60),
        };

        if (insertStepIndex !== null) {
          useAppStore.getState().insertStepAt(insertStepIndex, assertion);
        } else {
          addStep(assertion);
        }

        setGeneratedCode(code);
        addLog({
          id: '', type: 'success',
          message: `Assertion generated: ${assertion.description}`,
          timestamp: new Date().toISOString(),
        });
      } catch {
        addLog({
          id: '', type: 'warning',
          message: 'Could not parse Ollama response, falling back to pattern matching',
          timestamp: new Date().toISOString(),
        });
        handleAddAssertionFallback();
      }
    } catch (err) {
      addLog({
        id: '', type: 'error',
        message: `Ollama connection failed: ${err}. Using fallback parser.`,
        timestamp: new Date().toISOString(),
      });
      handleAddAssertionFallback();
    } finally {
      setGenerating(false);
    }
  };

  const handleAddAssertionFallback = () => {
    const id = `assertion-${++assertionIdCounter}-${Date.now()}`;
    const assertion = parseTextAssertion(textInput, id);
    if (assertion) {
      if (insertStepIndex !== null) {
        useAppStore.getState().insertStepAt(insertStepIndex, assertion);
      } else {
        addStep(assertion);
      }
      addLog({
        id: '', type: 'success',
        message: `Assertion added (pattern match): ${assertion.description}`,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const handleViewCode = () => {
    if (!generatedCode) return;
    const tab: EditorTab = {
      id: `code:assertion-${Date.now()}`,
      kind: 'code',
      label: 'Assertion Code',
      ref: '',
      steps: [],
      codeContent: generatedCode,
    };
    openTab(tab);
    handleClose();
  };

  const handleAddAssertion = () => {
    if (mode === 'text') {
      handleGenerateWithOllama();
      return;
    }

    if (!selectedTemplate) return;

    const selector: Selector | undefined = selectedTemplate.needsSelector && selectorValue
      ? { strategy: selectorStrategy, value: selectorValue }
      : undefined;

    const assertion: AssertionStep = {
      id: `assertion-${++assertionIdCounter}-${Date.now()}`,
      type: 'assertion',
      assertionType: selectedTemplate.type,
      selector,
      expected: expectedValue || undefined,
      operator,
      attribute: attributeName || undefined,
      cssProperty: cssProperty || undefined,
      urlPattern: urlPattern || undefined,
      jsExpression: jsExpression || undefined,
      createdVia: 'text-input',
      timestamp: new Date().toISOString(),
      description: buildDescription(selectedTemplate, selectorValue, expectedValue, operator),
    };

    if (insertStepIndex !== null) {
      useAppStore.getState().insertStepAt(insertStepIndex, assertion);
    } else {
      addStep(assertion);
    }
    addLog({
      id: '',
      type: 'success',
      message: `Assertion added: ${assertion.description}`,
      timestamp: new Date().toISOString(),
    });
    resetForm();
  };

  const categories: AssertionCategory[] = ['element', 'page', 'network', 'custom'];
  const categoryLabels: Record<AssertionCategory, string> = {
    element: 'Element Assertions',
    page: 'Page Assertions',
    network: 'Network Assertions',
    custom: 'Custom / JS',
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg shadow-xl w-[600px] max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-sm font-semibold">Assertion Builder</h2>
          <div className="flex items-center gap-2">
            <div className="flex bg-secondary rounded text-xs">
              <button
                onClick={() => setMode('structured')}
                className={cn(
                  'px-2 py-1 rounded',
                  mode === 'structured' && 'bg-primary text-primary-foreground'
                )}
              >
                Structured
              </button>
              <button
                onClick={() => setMode('text')}
                className={cn(
                  'px-2 py-1 rounded',
                  mode === 'text' && 'bg-primary text-primary-foreground'
                )}
              >
                Text Input
              </button>
            </div>
            <button onClick={handleClose} className="p-1 rounded hover:bg-accent text-muted-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto">
          {mode === 'text' ? (
            <div className="p-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Describe the assertion in natural language. Uses Ollama AI to generate the assertion
                (falls back to pattern matching if Ollama is unavailable).
              </p>
              <textarea
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`Examples:\n• the page title should be "Dashboard"\n• #user-count text equals "42"\n• table rows > 5\n• the login button should be visible\n• response status for /api/users is 200`}
                className="w-full h-32 bg-background border rounded px-3 py-2 text-sm font-mono resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                disabled={generating}
              />

              <div className="flex gap-2">
                <button
                  onClick={handleAddAssertion}
                  disabled={!textInput.trim() || generating}
                  className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded text-sm bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
                >
                  {generating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Generating...
                    </>
                  ) : (
                    'Generate Assertion'
                  )}
                </button>
              </div>

              {/* Generated code preview */}
              {generatedCode && (
                <div className="border rounded overflow-hidden">
                  <div className="flex items-center justify-between px-3 py-1.5 bg-secondary/30 border-b">
                    <span className="text-[10px] font-medium text-muted-foreground uppercase">
                      Generated Code
                    </span>
                    <button
                      onClick={handleViewCode}
                      className="flex items-center gap-1 text-[10px] text-primary hover:underline"
                    >
                      <Code className="w-3 h-3" />
                      Edit in Code View
                    </button>
                  </div>
                  <pre className="px-3 py-2 text-xs font-mono overflow-x-auto max-h-32 overflow-y-auto bg-background">
                    {generatedCode}
                  </pre>
                </div>
              )}

              <p className="text-[10px] text-muted-foreground">
                Configure Ollama model and URL in Settings. Currently: {settings.ollamaModel} @ {settings.ollamaBaseUrl}
              </p>
            </div>
          ) : (
            <div className="flex">
              {/* Left: template picker */}
              <div className="w-52 border-r overflow-y-auto p-2">
                {categories.map((cat) => (
                  <div key={cat}>
                    <button
                      onClick={() =>
                        setExpandedCategory(expandedCategory === cat ? null : cat)
                      }
                      className="flex items-center gap-1 w-full px-2 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      {expandedCategory === cat ? (
                        <ChevronDown className="w-3 h-3" />
                      ) : (
                        <ChevronRight className="w-3 h-3" />
                      )}
                      {categoryLabels[cat]}
                    </button>
                    {expandedCategory === cat &&
                      ASSERTION_TEMPLATES.filter((t) => t.category === cat).map((t) => (
                        <button
                          key={t.type}
                          onClick={() => setSelectedTemplate(t)}
                          className={cn(
                            'w-full text-left px-4 py-1.5 text-xs rounded hover:bg-accent',
                            selectedTemplate?.type === t.type && 'bg-accent font-medium'
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                  </div>
                ))}
              </div>

              {/* Right: config form */}
              <div className="flex-1 p-4 space-y-3">
                {!selectedTemplate ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Select an assertion type from the left panel
                  </p>
                ) : (
                  <>
                    <h3 className="text-sm font-medium">{selectedTemplate.label}</h3>

                    {selectedTemplate.needsSelector && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          Target Selector
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={selectorStrategy}
                            onChange={(e) => setSelectorStrategy(e.target.value as typeof selectorStrategy)}
                            className="bg-background border rounded px-2 py-1.5 text-xs w-20"
                          >
                            <option value="css">CSS</option>
                            <option value="testId">TestID</option>
                            <option value="text">Text</option>
                            <option value="xpath">XPath</option>
                          </select>
                          <input
                            type="text"
                            value={selectorValue}
                            onChange={(e) => setSelectorValue(e.target.value)}
                            placeholder="#my-element or .my-class"
                            className="flex-1 bg-background border rounded px-2 py-1.5 text-sm font-mono"
                          />
                          <button
                            onClick={handlePickFromBrowser}
                            disabled={pickingElements}
                            className="flex items-center gap-1 px-2 py-1.5 rounded border text-xs hover:bg-accent disabled:opacity-50"
                            title={pickingElements ? 'Click an element in the browser...' : 'Pick element from browser'}
                          >
                            {pickingElements ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Crosshair className="w-3.5 h-3.5" />
                            )}
                            {pickingElements && <span className="text-[10px]">Pick...</span>}
                          </button>
                        </div>
                      </div>
                    )}

                    {selectedTemplate.needsAttribute && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          Attribute Name
                        </label>
                        <input
                          type="text"
                          value={attributeName}
                          onChange={(e) => setAttributeName(e.target.value)}
                          placeholder="data-value, aria-label, etc."
                          className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                        />
                      </div>
                    )}

                    {selectedTemplate.needsCssProperty && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          CSS Property
                        </label>
                        <input
                          type="text"
                          value={cssProperty}
                          onChange={(e) => setCssProperty(e.target.value)}
                          placeholder="color, display, font-size, etc."
                          className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                        />
                      </div>
                    )}

                    {selectedTemplate.needsUrl && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          URL Pattern
                        </label>
                        <input
                          type="text"
                          value={urlPattern}
                          onChange={(e) => setUrlPattern(e.target.value)}
                          placeholder="/api/users or **/login"
                          className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                        />
                      </div>
                    )}

                    {selectedTemplate.needsExpression && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">
                          JavaScript Expression
                        </label>
                        <textarea
                          value={jsExpression}
                          onChange={(e) => setJsExpression(e.target.value)}
                          placeholder="document.title === 'Dashboard' || localStorage.getItem('token')"
                          className="w-full h-20 bg-background border rounded px-2 py-1.5 text-sm font-mono resize-none"
                        />
                      </div>
                    )}

                    {selectedTemplate.needsExpected && (
                      <>
                        <div>
                          <label className="text-xs font-medium text-muted-foreground block mb-1">
                            Operator
                          </label>
                          <select
                            value={operator}
                            onChange={(e) => setOperator(e.target.value as typeof operator)}
                            className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                          >
                            <option value="equals">Equals</option>
                            <option value="contains">Contains</option>
                            <option value="greaterThan">Greater Than</option>
                            <option value="lessThan">Less Than</option>
                            <option value="matches">Matches (regex)</option>
                            <option value="notEmpty">Not Empty</option>
                          </select>
                        </div>
                        {operator !== 'notEmpty' && (
                          <div>
                            <label className="text-xs font-medium text-muted-foreground block mb-1">
                              Expected Value
                            </label>
                            <input
                              type="text"
                              value={expectedValue}
                              onChange={(e) => setExpectedValue(e.target.value)}
                              placeholder="Expected value..."
                              className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                            />
                          </div>
                        )}
                      </>
                    )}

                    <button
                      onClick={handleAddAssertion}
                      className="w-full px-3 py-2 rounded text-sm bg-primary text-primary-foreground hover:opacity-90 mt-4"
                    >
                      Add Assertion
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function buildDescription(
  template: AssertionTemplate,
  selector: string,
  expected: string,
  operator: string
): string {
  const sel = selector ? `"${selector}"` : 'page';
  switch (template.type) {
    case 'element:textEquals':
      return `Assert ${sel} text equals "${expected}"`;
    case 'element:textContains':
      return `Assert ${sel} text contains "${expected}"`;
    case 'element:textMatches':
      return `Assert ${sel} text matches /${expected}/`;
    case 'element:visible':
      return `Assert ${sel} is visible`;
    case 'element:hidden':
      return `Assert ${sel} is hidden`;
    case 'element:enabled':
      return `Assert ${sel} is enabled`;
    case 'element:disabled':
      return `Assert ${sel} is disabled`;
    case 'element:hasAttribute':
      return `Assert ${sel} has attribute ${operator} "${expected}"`;
    case 'element:hasCssProperty':
      return `Assert ${sel} CSS property ${operator} "${expected}"`;
    case 'element:count':
      return `Assert ${sel} count ${operator} ${expected}`;
    case 'page:title':
      return `Assert page title ${operator} "${expected}"`;
    case 'page:url':
      return `Assert page URL ${operator} "${expected}"`;
    case 'network:status':
      return `Assert network response status ${operator} ${expected}`;
    case 'js:eval':
      return `Assert JS expression evaluates to "${expected}"`;
    default:
      return `Assert ${template.label}`;
  }
}

function parseTextAssertion(text: string, id: string): AssertionStep | null {
  const t = text.trim().toLowerCase();

  // "the page title should be "X""
  const titleMatch = text.match(/page\s+title\s+(?:should\s+be|equals?|is)\s+["'](.+?)["']/i);
  if (titleMatch) {
    return {
      id, type: 'assertion', assertionType: 'page:title',
      expected: titleMatch[1], operator: 'equals', createdVia: 'text-input',
      originalInput: text, timestamp: new Date().toISOString(),
      description: `Assert page title equals "${titleMatch[1]}"`,
    };
  }

  // "#selector text equals/contains "value""
  const textMatch = text.match(/(#[\w-]+|\.[\w-]+)\s+text\s+(equals?|contains?)\s+["'](.+?)["']/i);
  if (textMatch) {
    const op = textMatch[2].startsWith('contain') ? 'contains' : 'equals';
    const aType = op === 'contains' ? 'element:textContains' : 'element:textEquals';
    return {
      id, type: 'assertion', assertionType: aType as AssertionType,
      selector: { strategy: 'css', value: textMatch[1] },
      expected: textMatch[3], operator: op, createdVia: 'text-input',
      originalInput: text, timestamp: new Date().toISOString(),
      description: `Assert "${textMatch[1]}" text ${op} "${textMatch[3]}"`,
    };
  }

  // "#selector is visible/hidden/enabled/disabled"
  const stateMatch = text.match(/(#[\w-]+|\.[\w-]+)\s+(?:should\s+be|is)\s+(visible|hidden|enabled|disabled)/i);
  if (stateMatch) {
    const state = stateMatch[2].toLowerCase() as 'visible' | 'hidden' | 'enabled' | 'disabled';
    return {
      id, type: 'assertion', assertionType: `element:${state}` as AssertionType,
      selector: { strategy: 'css', value: stateMatch[1] },
      createdVia: 'text-input', originalInput: text,
      timestamp: new Date().toISOString(),
      description: `Assert "${stateMatch[1]}" is ${state}`,
    };
  }

  // "selector > N" or "selector rows > N" (count assertion)
  const countMatch = text.match(/(#[\w-]+|\.[\w-]+|[\w\s]+)\s+(?:rows?\s+)?([><=]+)\s*(\d+)/i);
  if (countMatch) {
    const op = countMatch[2].includes('>') ? 'greaterThan' : 'lessThan';
    return {
      id, type: 'assertion', assertionType: 'element:count',
      selector: { strategy: 'css', value: countMatch[1].trim() },
      expected: countMatch[3], operator: op as 'greaterThan' | 'lessThan',
      createdVia: 'text-input', originalInput: text,
      timestamp: new Date().toISOString(),
      description: `Assert "${countMatch[1].trim()}" count ${op === 'greaterThan' ? '>' : '<'} ${countMatch[3]}`,
    };
  }

  // "response status for /path is N"
  const networkMatch = text.match(/response\s+status\s+for\s+(\/\S+)\s+is\s+(\d+)/i);
  if (networkMatch) {
    return {
      id, type: 'assertion', assertionType: 'network:status',
      urlPattern: networkMatch[1], expected: networkMatch[2],
      operator: 'equals', createdVia: 'text-input', originalInput: text,
      timestamp: new Date().toISOString(),
      description: `Assert response status for ${networkMatch[1]} is ${networkMatch[2]}`,
    };
  }

  // "localStorage key "X" is not empty"
  const localStorageMatch = text.match(/localStorage\s+key\s+["'](.+?)["']\s+is\s+not\s+empty/i);
  if (localStorageMatch) {
    return {
      id, type: 'assertion', assertionType: 'js:eval',
      jsExpression: `localStorage.getItem("${localStorageMatch[1]}")`,
      operator: 'notEmpty', createdVia: 'text-input', originalInput: text,
      timestamp: new Date().toISOString(),
      description: `Assert localStorage key "${localStorageMatch[1]}" is not empty`,
    };
  }

  // Fallback: treat as JS expression assertion
  return {
    id, type: 'assertion', assertionType: 'js:eval',
    jsExpression: text, operator: 'equals', expected: 'true',
    createdVia: 'text-input', originalInput: text,
    timestamp: new Date().toISOString(),
    description: `Assert: ${text.substring(0, 60)}`,
  };
}
