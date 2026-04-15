import { useState, useEffect } from 'react';
import { X, Navigation, MousePointer, Type, Clock, CheckCircle, Zap, GitBranch, Repeat, Crosshair, Loader2, Variable, CornerDownLeft, Camera, Video } from 'lucide-react';
import { useAppStore } from '../store/app-store';
import { cn } from '../lib/utils';
import type { Step, NavigateStep, ClickStep, FillStep, WaitStep, ConditionalStep, LoopStep, DefineVariableStep, ReturnValueStep, FunctionCallStep, ScreenshotStep, ScreenRecordStep, EndScreenRecordStep } from '../../../shared/types/steps';

const api = window.testForgeApi;

/** Reusable selector input with interactive browser element picker */
function SelectorPickerInput({
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}): JSX.Element {
  const [picking, setPicking] = useState(false);

  const handlePick = async () => {
    if (picking) {
      // Cancel the active pick
      await api.browser.cancelPick().catch(() => {});
      setPicking(false);
      return;
    }
    setPicking(true);
    try {
      const result = await api.browser.pickElement();
      if (result.success && result.element) {
        onChange(result.element.testId ? `[data-testid="${result.element.testId}"]` : result.element.selector);
      }
    } catch { /* ignore */ } finally {
      setPicking(false);
    }
  };

  return (
    <div className="flex gap-1.5">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder || '#submit-btn, .login-form input, etc.'}
        className="flex-1 bg-background border rounded px-2 py-1.5 text-sm font-mono"
        autoFocus={autoFocus}
      />
      <button
        onClick={handlePick}
        className={cn(
          "flex items-center gap-1 px-2 py-1.5 rounded border text-xs hover:bg-accent",
          picking && "bg-red-100 dark:bg-red-950 border-red-300 dark:border-red-700"
        )}
        title={picking ? 'Cancel picking' : 'Pick element from browser'}
      >
        {picking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
        {picking && <span className="text-[10px]">Cancel</span>}
      </button>
    </div>
  );
}

let insertCounter = 0;

type QuickStepType = 'navigate' | 'click' | 'fill' | 'wait' | 'assertion' | 'functionCall' | 'conditional' | 'loop' | 'defineVariable' | 'returnValue' | 'screenshot' | 'screenRecord';

interface QuickStepOption {
  type: QuickStepType;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const QUICK_STEP_OPTIONS: QuickStepOption[] = [
  { type: 'navigate', label: 'Navigate', icon: Navigation, color: 'text-blue-500' },
  { type: 'click', label: 'Click', icon: MousePointer, color: 'text-orange-500' },
  { type: 'fill', label: 'Fill / Type', icon: Type, color: 'text-purple-500' },
  { type: 'wait', label: 'Wait', icon: Clock, color: 'text-yellow-600' },
  { type: 'assertion', label: 'Assertion', icon: CheckCircle, color: 'text-green-500' },
  { type: 'functionCall', label: 'Run Function', icon: Zap, color: 'text-cyan-500' },
  { type: 'conditional', label: 'If / Else', icon: GitBranch, color: 'text-amber-500' },
  { type: 'loop', label: 'Loop', icon: Repeat, color: 'text-rose-500' },
  { type: 'screenshot', label: 'Screenshot', icon: Camera, color: 'text-fuchsia-500' },
  { type: 'screenRecord', label: 'Screen Record', icon: Video, color: 'text-pink-500' },
  { type: 'defineVariable', label: 'Define Variable', icon: Variable, color: 'text-sky-500' },
  { type: 'returnValue', label: 'Return Value', icon: CornerDownLeft, color: 'text-yellow-600' },
];

export function InsertStepDialog(): JSX.Element {
  const {
    showInsertStep,
    setShowInsertStep,
    insertStepIndex,
    setInsertStepIndex,
    editingStepId,
    setEditingStepId,
    insertAfterStepId,
    setInsertAfterStepId,
    insertStepAt,
    addStep,
    updateStep,
    steps,
    setShowAssertionBuilder,
    setShowFunctionPicker,
    savedFunctions,
    addLog,
    canvasConnections,
    setCanvasConnections,
    nodePositions,
    setNodePosition,
    pendingNodePosition,
    setPendingNodePosition,
    insertStepType,
    setInsertStepType,
  } = useAppStore();

  const editingStep = editingStepId ? steps.find((s) => s.id === editingStepId) || useAppStore.getState().steps.find((s) => s.id === editingStepId) : null;
  const isEditing = !!editingStep;

  const [selectedType, setSelectedType] = useState<QuickStepType | null>(null);
  const [url, setUrl] = useState('');
  const [selector, setSelector] = useState('');
  const [fillValue, setFillValue] = useState('');
  const [waitMs, setWaitMs] = useState('1000');
  const [conditionType, setConditionType] = useState<'elementVisible' | 'jsExpression'>('elementVisible');
  const [conditionSelector, setConditionSelector] = useState('');
  const [conditionExpression, setConditionExpression] = useState('');
  const [loopType, setLoopType] = useState<'count' | 'condition'>('count');
  const [loopCount, setLoopCount] = useState('3');
  const [varName, setVarName] = useState('myVar');
  const [varValueType, setVarValueType] = useState<'static' | 'expression' | 'elementText' | 'elementAttribute' | 'jsEval'>('static');
  const [varValue, setVarValue] = useState('');
  const [returnExpression, setReturnExpression] = useState('');
  const [selectedFnId, setSelectedFnId] = useState<string | null>(null);
  const [fnParamValues, setFnParamValues] = useState<Record<string, string>>({});
  const [fnAssignTo, setFnAssignTo] = useState('');
  const [screenshotFullPage, setScreenshotFullPage] = useState(false);
  const [screenshotPath, setScreenshotPath] = useState('');
  const [screenRecordPath, setScreenRecordPath] = useState('');

  // Pre-select type from canvas context menu
  useEffect(() => {
    if (insertStepType && !editingStep) {
      setSelectedType(insertStepType as QuickStepType);
    }
  }, [insertStepType, editingStep]);

  // Pre-populate fields when editing an existing step
  useEffect(() => {
    if (!editingStep) return;
    const t = editingStep.type as QuickStepType;
    setSelectedType(t);
    switch (t) {
      case 'navigate':
        setUrl((editingStep as NavigateStep).url || '');
        break;
      case 'click':
        setSelector((editingStep as ClickStep).selectors?.[0]?.value || '');
        break;
      case 'fill':
        setSelector((editingStep as FillStep).selectors?.[0]?.value || '');
        setFillValue((editingStep as FillStep).value || '');
        break;
      case 'wait':
        setWaitMs(String((editingStep as WaitStep).timeout || 1000));
        break;
      case 'conditional': {
        const cond = (editingStep as ConditionalStep).condition;
        setConditionType(cond.type === 'elementVisible' ? 'elementVisible' : 'jsExpression');
        setConditionSelector(cond.selector?.value || '');
        setConditionExpression(cond.expression || '');
        break;
      }
      case 'loop': {
        const loop = editingStep as LoopStep;
        setLoopType(loop.loopType || 'count');
        setLoopCount(String(loop.count || 3));
        if (loop.condition) {
          setConditionType(loop.condition.type === 'elementVisible' ? 'elementVisible' : 'jsExpression');
          setConditionSelector(loop.condition.selector?.value || '');
          setConditionExpression(loop.condition.expression || '');
        }
        break;
      }
      case 'defineVariable': {
        const dv = editingStep as DefineVariableStep;
        setVarName(dv.variableName || 'myVar');
        setVarValueType(dv.valueType || 'static');
        setVarValue(dv.value || '');
        setSelector(dv.selector?.value || '');
        setFillValue(dv.attribute || '');
        break;
      }
      case 'returnValue':
        setReturnExpression((editingStep as ReturnValueStep).expression || '');
        break;
      case 'functionCall': {
        const fc = editingStep as FunctionCallStep;
        setSelectedFnId(fc.functionRef || null);
        setFnParamValues(fc.parameters ? { ...fc.parameters } as Record<string, string> : {});
        setFnAssignTo(fc.assignTo || '');
        break;
      }
      case 'screenshot': {
        const ss = editingStep as ScreenshotStep;
        setScreenshotFullPage(ss.fullPage || false);
        setScreenshotPath(ss.path || '');
        break;
      }
      case 'screenRecord': {
        const sr = editingStep as ScreenRecordStep;
        setScreenRecordPath(sr.path || '');
        break;
      }
    }
  }, [editingStep]);

  if (!showInsertStep) return <></>;

  const resetForm = () => {
    setSelectedType(null);
    setUrl('');
    setSelector('');
    setFillValue('');
    setWaitMs('1000');
    setConditionType('elementVisible');
    setConditionSelector('');
    setConditionExpression('');
    setLoopType('count');
    setLoopCount('3');
    setVarName('myVar');
    setVarValueType('static');
    setVarValue('');
    setReturnExpression('');
  };

  const handleClose = () => {
    // Cancel any active element picker
    api.browser.cancelPick().catch(() => {});
    resetForm();
    setShowInsertStep(false);
    setInsertStepIndex(null);
    setEditingStepId(null);
    setInsertAfterStepId(null);
    setPendingNodePosition(null);
    setInsertStepType(null);
  };

  const insertOrAdd = (step: Step) => {
    if (isEditing) {
      // Update the existing step
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { id: _id, timestamp: _ts, ...updates } = step;
      updateStep(editingStep!.id, updates as Partial<Step>);
      addLog({
        id: '',
        type: 'success',
        message: `Step updated: ${step.description || step.type}`,
        timestamp: new Date().toISOString(),
      });
      handleClose();
      return;
    }

    if (insertStepIndex !== null) {
      insertStepAt(insertStepIndex, step);
    } else {
      addStep(step);
    }

    // If inserting after a specific step, create connections
    if (insertAfterStepId) {
      const afterPos = nodePositions[insertAfterStepId];
      if (afterPos) {
        setNodePosition(step.id, afterPos.x, afterPos.y + 120);
      }
      const currentConns = canvasConnections ?? [];
      // Find existing connections from afterStep's 'out' port
      const existingOut = currentConns.find(
        (c) => c.fromId === insertAfterStepId && c.fromPort === 'out'
      );
      const newConns = existingOut
        ? currentConns.filter((c) => c !== existingOut)
        : [...currentConns];
      // Connect afterStep → new step
      newConns.push({ fromId: insertAfterStepId, toId: step.id, fromPort: 'out', toPort: 'in' });
      // If there was an existing next step, connect new step → that step
      if (existingOut) {
        newConns.push({ fromId: step.id, toId: existingOut.toId, fromPort: 'out', toPort: 'in' });
      }
      setCanvasConnections(newConns);
    } else if (pendingNodePosition) {
      // Position the step at the canvas right-click location
      setNodePosition(step.id, pendingNodePosition.x, pendingNodePosition.y);
      // Ensure it's detached
      const store = useAppStore.getState();
      const curConns = store.canvasConnections ?? [];
      setCanvasConnections(curConns.filter((c) => c.fromId !== step.id && c.toId !== step.id));

      // Auto-create endLoop for loop steps
      if (step.type === 'loop') {
        const endLoopId = `canvas-endLoop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const endLoopStep = {
          id: endLoopId, type: 'endLoop' as const, loopStepId: step.id,
          timestamp: step.timestamp, description: 'End Loop', createdBy: 'user' as const,
        } as Step;
        addStep(endLoopStep);
        setNodePosition(endLoopId, pendingNodePosition.x, pendingNodePosition.y + 120);
        const conns = useAppStore.getState().canvasConnections ?? [];
        setCanvasConnections([
          ...conns.filter((c) => c.fromId !== endLoopId && c.toId !== endLoopId),
          { fromId: step.id, toId: endLoopId, fromPort: 'out', toPort: 'in' },
        ]);
      }
    }

    addLog({
      id: '',
      type: 'success',
      message: `Step inserted: ${step.description || step.type}`,
      timestamp: new Date().toISOString(),
    });
    handleClose();
  };

  const handleAddStep = () => {
    if (!selectedType) return;
    const id = `manual-${++insertCounter}-${Date.now()}`;
    const ts = new Date().toISOString();

    switch (selectedType) {
      case 'navigate': {
        if (!url.trim()) return;
        const step: NavigateStep = {
          id, type: 'navigate', url: url.trim(),
          timestamp: ts, description: `Navigate to ${url.trim()}`, createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'click': {
        if (!selector.trim()) return;
        const step: ClickStep = {
          id, type: 'click',
          selectors: [{ strategy: 'css', value: selector.trim() }],
          timestamp: ts, description: `Click "${selector.trim()}"`, createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'fill': {
        if (!selector.trim()) return;
        const step: FillStep = {
          id, type: 'fill',
          selectors: [{ strategy: 'css', value: selector.trim() }],
          value: fillValue,
          timestamp: ts, description: `Fill "${selector.trim()}" with "${fillValue.substring(0, 30)}"`,
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'wait': {
        const step: WaitStep = {
          id, type: 'wait', waitType: 'timeout',
          timeout: parseInt(waitMs) || 1000,
          timestamp: ts, description: `Wait ${waitMs}ms`, createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'conditional': {
        const step: ConditionalStep = {
          id, type: 'conditional',
          condition: conditionType === 'elementVisible'
            ? { type: 'elementVisible', selector: { strategy: 'css', value: conditionSelector.trim() || 'body' } }
            : { type: 'jsExpression', expression: conditionExpression.trim() || 'true' },
          thenSteps: [],
          elseSteps: [],
          timestamp: ts,
          description: conditionType === 'elementVisible'
            ? `If "${conditionSelector}" is visible`
            : `If ${conditionExpression}`,
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'loop': {
        const step: LoopStep = {
          id, type: 'loop',
          loopType,
          count: loopType === 'count' ? parseInt(loopCount) || 3 : undefined,
          condition: loopType === 'condition'
            ? (conditionType === 'elementVisible'
              ? { type: 'elementVisible', selector: { strategy: 'css', value: conditionSelector.trim() || 'body' } }
              : { type: 'jsExpression', expression: conditionExpression.trim() || 'true' })
            : undefined,
          maxIterations: 100,
          steps: [],
          timestamp: ts,
          description: loopType === 'count'
            ? `Repeat ${loopCount} times`
            : `Loop while condition`,
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'assertion': {
        if (!isEditing) {
          // Delegate to assertion builder for new assertions
          handleClose();
          setShowAssertionBuilder(true);
        }
        break;
      }
      case 'functionCall': {
        if (isEditing) {
          // Update function call in-place
          if (!selectedFnId) return;
          const fn = savedFunctions.find((f) => f.id === selectedFnId);
          const step: FunctionCallStep = {
            id, type: 'functionCall',
            functionRef: selectedFnId,
            parameters: { ...fnParamValues },
            assignTo: fnAssignTo || undefined,
            timestamp: ts,
            description: `Run function: ${fn?.name || selectedFnId}`,
          };
          insertOrAdd(step);
        } else if (!selectedFnId) {
          // No function selected yet in new mode 
          // The inline function picker is shown in the form below
          return;
        } else {
          // Insert new function call with selected function
          const fn = savedFunctions.find((f) => f.id === selectedFnId);
          const step: FunctionCallStep = {
            id, type: 'functionCall',
            functionRef: selectedFnId,
            parameters: { ...fnParamValues },
            assignTo: fnAssignTo || undefined,
            timestamp: ts,
            description: `Run function: ${fn?.name || selectedFnId}`,
          };
          insertOrAdd(step);
        }
        break;
      }
      case 'defineVariable': {
        if (!varName.trim()) return;
        const step: DefineVariableStep = {
          id, type: 'defineVariable',
          variableName: varName.trim(),
          valueType: varValueType,
          value: varValue,
          selector: (varValueType === 'elementText' || varValueType === 'elementAttribute') && selector.trim()
            ? { strategy: 'css', value: selector.trim() }
            : undefined,
          attribute: varValueType === 'elementAttribute' ? fillValue : undefined,
          timestamp: ts,
          description: `Set ${varName.trim()}`,
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'returnValue': {
        const step: ReturnValueStep = {
          id, type: 'returnValue',
          expression: returnExpression.trim() || 'undefined',
          timestamp: ts,
          description: `Return ${returnExpression.trim() || 'undefined'}`,
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'screenshot': {
        const step: ScreenshotStep = {
          id, type: 'screenshot',
          fullPage: screenshotFullPage,
          path: screenshotPath.trim() || undefined,
          timestamp: ts,
          description: screenshotFullPage ? 'Screenshot (full page)' : 'Screenshot',
          createdBy: 'user',
        };
        insertOrAdd(step);
        break;
      }
      case 'screenRecord': {
        const step: ScreenRecordStep = {
          id, type: 'screenRecord',
          path: screenRecordPath.trim() || undefined,
          steps: [],
          timestamp: ts,
          description: 'Screen Record',
          createdBy: 'user',
        };
        insertOrAdd(step);

        // Auto-create endScreenRecord node
        if (pendingNodePosition) {
          const endId = `canvas-endScreenRecord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const endStep: EndScreenRecordStep = {
            id: endId, type: 'endScreenRecord',
            screenRecordStepId: step.id,
            timestamp: ts, description: 'End Recording',
            createdBy: 'user',
          };
          addStep(endStep);
          setNodePosition(endId, pendingNodePosition.x, pendingNodePosition.y + 120);
          const conns = useAppStore.getState().canvasConnections ?? [];
          setCanvasConnections([
            ...conns.filter((c) => c.fromId !== endId && c.toId !== endId),
            { fromId: step.id, toId: endId, fromPort: 'out', toPort: 'in' },
          ]);
        }
        break;
      }
    }
  };

  const posLabel = isEditing
    ? `Editing: ${editingStep!.description || editingStep!.type}`
    : insertStepIndex !== null
    ? `Insert before step ${insertStepIndex + 1}`
    : `Append after step ${steps.length}`;

  // Collect defined variable names for function param suggestions
  const definedVariables = steps
    .filter((s) => s.type === 'defineVariable')
    .map((s) => (s as DefineVariableStep).variableName)
    .filter(Boolean);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg shadow-xl w-[420px] flex flex-col max-h-[80vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div>
            <h2 className="text-sm font-semibold">{isEditing ? 'Edit Step' : 'Insert Step'}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{posLabel}</p>
          </div>
          <button onClick={handleClose} className="p-1 rounded hover:bg-accent text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Step type picker (skip when editing) */}
        {!selectedType && !isEditing ? (
          <div className="p-3 grid grid-cols-3 gap-2">
            {QUICK_STEP_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.type}
                  onClick={() => {
                    if (opt.type === 'assertion') {
                      handleClose();
                      setShowAssertionBuilder(true);
                      return;
                    }
                    setSelectedType(opt.type);
                  }}
                  className="flex flex-col items-center gap-1.5 p-3 rounded border hover:bg-accent/50 transition-colors"
                >
                  <Icon className={cn('w-5 h-5', opt.color)} />
                  <span className="text-xs font-medium">{opt.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-4 space-y-3 overflow-y-auto">
            {/* Back button - only for new steps */}
            {!isEditing && (
              <button
                onClick={() => setSelectedType(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ← Back to step types
              </button>
            )}

            {selectedType === 'navigate' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">URL</label>
                <input
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                  autoFocus
                />
              </div>
            )}

            {(selectedType === 'click' || selectedType === 'fill') && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  CSS Selector
                </label>
                <SelectorPickerInput
                  value={selector}
                  onChange={setSelector}
                  autoFocus
                />
              </div>
            )}

            {selectedType === 'fill' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Value</label>
                <input
                  type="text"
                  value={fillValue}
                  onChange={(e) => setFillValue(e.target.value)}
                  placeholder="Text to fill..."
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                />
              </div>
            )}

            {selectedType === 'wait' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">
                  Wait Duration (ms)
                </label>
                <input
                  type="number"
                  value={waitMs}
                  onChange={(e) => setWaitMs(e.target.value)}
                  min="0"
                  step="100"
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  autoFocus
                />
              </div>
            )}

            {selectedType === 'conditional' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Condition Type</label>
                  <select
                    value={conditionType}
                    onChange={(e) => setConditionType(e.target.value as 'elementVisible' | 'jsExpression')}
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  >
                    <option value="elementVisible">Element is Visible</option>
                    <option value="jsExpression">JS Expression</option>
                  </select>
                </div>
                {conditionType === 'elementVisible' && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">CSS Selector</label>
                    <SelectorPickerInput
                      value={conditionSelector}
                      onChange={setConditionSelector}
                      placeholder="#modal, .error-message"
                    />
                  </div>
                )}
                {conditionType === 'jsExpression' && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Expression</label>
                    <input
                      type="text" value={conditionExpression}
                      onChange={(e) => setConditionExpression(e.target.value)}
                      placeholder="document.title.includes('Login')"
                      className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                    />
                  </div>
                )}
                <p className="text-[10px] text-muted-foreground">
                  You can add steps inside the If/Else branches after inserting.
                </p>
              </div>
            )}

            {selectedType === 'loop' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Loop Type</label>
                  <select
                    value={loopType}
                    onChange={(e) => setLoopType(e.target.value as 'count' | 'condition')}
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  >
                    <option value="count">Repeat N Times</option>
                    <option value="condition">While Condition</option>
                  </select>
                </div>
                {loopType === 'count' && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Count</label>
                    <input
                      type="number" value={loopCount}
                      onChange={(e) => setLoopCount(e.target.value)}
                      min="1" max="1000"
                      className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                    />
                  </div>
                )}
                {loopType === 'condition' && (
                  <>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">Condition Type</label>
                      <select
                        value={conditionType}
                        onChange={(e) => setConditionType(e.target.value as 'elementVisible' | 'jsExpression')}
                        className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                      >
                        <option value="elementVisible">Element is Visible</option>
                        <option value="jsExpression">JS Expression</option>
                      </select>
                    </div>
                    {conditionType === 'elementVisible' && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">CSS Selector</label>
                        <SelectorPickerInput
                          value={conditionSelector}
                          onChange={setConditionSelector}
                          placeholder="#next-button"
                        />
                      </div>
                    )}
                    {conditionType === 'jsExpression' && (
                      <div>
                        <label className="text-xs font-medium text-muted-foreground block mb-1">Expression</label>
                        <input
                          type="text" value={conditionExpression}
                          onChange={(e) => setConditionExpression(e.target.value)}
                          placeholder="document.querySelectorAll('.item').length > 0"
                          className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                        />
                      </div>
                    )}
                  </>
                )}
                <p className="text-[10px] text-muted-foreground">
                  You can add steps inside the loop body after inserting.
                </p>
              </div>
            )}

            {selectedType === 'defineVariable' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Variable Name</label>
                  <input
                    type="text" value={varName}
                    onChange={(e) => setVarName(e.target.value)}
                    placeholder="myVar"
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Value Type</label>
                  <select
                    value={varValueType}
                    onChange={(e) => setVarValueType(e.target.value as typeof varValueType)}
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                  >
                    <option value="static">Static Value</option>
                    <option value="expression">JS Expression</option>
                    <option value="elementText">Element Text</option>
                    <option value="elementAttribute">Element Attribute</option>
                    <option value="jsEval">Page Eval</option>
                  </select>
                </div>
                {varValueType === 'static' && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Value</label>
                    <input type="text" value={varValue} onChange={(e) => setVarValue(e.target.value)}
                      placeholder="hello" className="w-full bg-background border rounded px-2 py-1.5 text-sm" />
                  </div>
                )}
                {(varValueType === 'expression' || varValueType === 'jsEval') && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Expression</label>
                    <input type="text" value={varValue} onChange={(e) => setVarValue(e.target.value)}
                      placeholder="document.title" className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono" />
                  </div>
                )}
                {(varValueType === 'elementText' || varValueType === 'elementAttribute') && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">CSS Selector</label>
                    <SelectorPickerInput value={selector} onChange={setSelector} placeholder="#price, .total" />
                  </div>
                )}
                {varValueType === 'elementAttribute' && (
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1">Attribute Name</label>
                    <input type="text" value={fillValue} onChange={(e) => setFillValue(e.target.value)}
                      placeholder="href, data-value" className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono" />
                  </div>
                )}
              </div>
            )}

            {selectedType === 'returnValue' && (
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Return Expression</label>
                <input
                  type="text" value={returnExpression}
                  onChange={(e) => setReturnExpression(e.target.value)}
                  placeholder="myVar, 'done', result"
                  className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                  autoFocus
                />
                <p className="text-[10px] text-muted-foreground mt-1">
                  Use this inside functions to return a value to the caller.
                </p>
              </div>
            )}

            {selectedType === 'screenshot' && (
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={screenshotFullPage}
                    onChange={(e) => setScreenshotFullPage(e.target.checked)}
                    className="rounded"
                  />
                  Capture full page
                </label>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Save Path (optional)</label>
                  <input
                    type="text"
                    value={screenshotPath}
                    onChange={(e) => setScreenshotPath(e.target.value)}
                    placeholder="screenshots/step-1.png"
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    File path for the screenshot. Leave blank for auto-generated name.
                  </p>
                </div>
              </div>
            )}

            {selectedType === 'screenRecord' && (
              <div className="space-y-3">
                <p className="text-xs text-muted-foreground">
                  Records the screen for all steps between Screen Record and End Recording nodes.
                </p>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Save Path (optional)</label>
                  <input
                    type="text"
                    value={screenRecordPath}
                    onChange={(e) => setScreenRecordPath(e.target.value)}
                    placeholder="recordings/test-run.webm"
                    className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                  />
                  <p className="text-[10px] text-muted-foreground mt-1">
                    File path for the recording. An End Recording node will be added automatically.
                  </p>
                </div>
              </div>
            )}

            {selectedType === 'functionCall' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Function</label>
                  {savedFunctions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No functions available. Create one in the Function Manager first.</p>
                  ) : (
                    <select
                      value={selectedFnId || ''}
                      onChange={(e) => { setSelectedFnId(e.target.value || null); setFnParamValues({}); }}
                      className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                    >
                      <option value="">Select a function...</option>
                      {savedFunctions.map((fn) => (
                        <option key={fn.id} value={fn.id}>{fn.name}</option>
                      ))}
                    </select>
                  )}
                </div>
                {selectedFnId && (() => {
                  const fn = savedFunctions.find((f) => f.id === selectedFnId);
                  if (!fn) return null;
                  return (
                    <>
                      {fn.returnsValue && (
                        <div>
                          <label className="text-xs font-medium text-muted-foreground block mb-1">Assign Return To</label>
                          <input
                            type="text" value={fnAssignTo}
                            onChange={(e) => setFnAssignTo(e.target.value)}
                            placeholder="resultVar"
                            className="w-full bg-background border rounded px-2 py-1.5 text-sm font-mono"
                          />
                        </div>
                      )}
                      {fn.parameters.length > 0 && (
                        <div className="space-y-2">
                          <label className="text-xs font-medium text-muted-foreground block">Parameters</label>
                          {fn.parameters.map((p) => (
                            <div key={p.name}>
                              <label className="text-[10px] text-muted-foreground block mb-0.5">
                                {p.name} <span className="opacity-60">({p.type})</span>
                              </label>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={fnParamValues[p.name] ?? p.default ?? ''}
                                  onChange={(e) => setFnParamValues({ ...fnParamValues, [p.name]: e.target.value })}
                                  placeholder={p.default || `${p.name}...`}
                                  className="flex-1 bg-background border rounded px-2 py-1 text-sm font-mono"
                                />
                              </div>
                              {definedVariables.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1">
                                  {definedVariables.map((v) => (
                                    <button
                                      key={v}
                                      type="button"
                                      onClick={() => setFnParamValues({ ...fnParamValues, [p.name]: `{{${v}}}` })}
                                      className="px-1.5 py-0.5 text-[10px] font-mono bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-200 dark:hover:bg-blue-800"
                                    >
                                      {'{{' + v + '}}'}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {selectedType !== 'assertion' && (
              <button
                onClick={handleAddStep}
                disabled={selectedType === 'functionCall' && !selectedFnId}
                className="w-full px-3 py-2 rounded text-sm bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {isEditing ? 'Update Step' : 'Insert Step'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
