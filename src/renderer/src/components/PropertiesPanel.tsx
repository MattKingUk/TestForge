import { useEffect, useMemo, useRef, useState } from 'react';
import { Crosshair, Loader2 } from 'lucide-react';
import { useAppStore, type SavedFunction } from '../store/app-store';
import type { Step, Selector, DefineVariableStep, ReturnValueStep, FunctionCallStep, ConditionalStep, LoopStep } from '../../../shared/types/steps';

const api = window.testForgeApi;

/** Editable selector field with browser element picker */
function SelectorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
}): JSX.Element {
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  pickingRef.current = picking;

  // Cancel pick on unmount (e.g. step deselected while picking)
  useEffect(() => () => { if (pickingRef.current) api.browser.cancelPick().catch(() => {}); }, []);

  const handlePick = async () => {
    if (picking) {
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
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-0.5">{label}</label>
      <div className="flex gap-1">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 text-xs bg-background border rounded px-2 py-1 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <button
          onClick={handlePick}
          className={`flex items-center gap-0.5 px-1.5 py-1 rounded border text-[10px] hover:bg-accent ${picking ? 'bg-red-100 dark:bg-red-950 border-red-300 dark:border-red-700' : ''}`}
          title={picking ? 'Cancel picking' : 'Pick element from browser'}
        >
          {picking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crosshair className="w-3 h-3" />}
        </button>
      </div>
    </div>
  );
}

/** Selectors list with browser element picker */
function SelectorsWithPicker({
  step,
  updateStep,
}: {
  step: Step;
  updateStep: (id: string, updates: Partial<Step>) => void;
}): JSX.Element {
  const [picking, setPicking] = useState(false);
  const pickingRef = useRef(false);
  pickingRef.current = picking;
  const selectors = getSelectors(step);

  // Cancel pick on unmount
  useEffect(() => () => { if (pickingRef.current) api.browser.cancelPick().catch(() => {}); }, []);

  const handlePick = async () => {
    if (picking) {
      await api.browser.cancelPick().catch(() => {});
      setPicking(false);
      return;
    }
    setPicking(true);
    try {
      const result = await api.browser.pickElement();
      if (result.success && result.element) {
        const newSel = result.element.testId
          ? `[data-testid="${result.element.testId}"]`
          : result.element.selector;
        const updated = [...selectors];
        if (updated.length > 0) {
          updated[0] = { ...updated[0], value: newSel };
        } else {
          updated.push({ strategy: 'css', value: newSel });
        }
        updateStep(step.id, { selectors: updated } as Partial<Step>);
      }
    } catch { /* ignore */ } finally {
      setPicking(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="text-xs font-medium text-muted-foreground">Selectors</label>
        <button
          onClick={handlePick}
          className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded border text-[10px] hover:bg-accent ${picking ? 'bg-red-100 dark:bg-red-950 border-red-300 dark:border-red-700' : ''}`}
          title={picking ? 'Cancel picking' : 'Pick element from browser'}
        >
          {picking ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crosshair className="w-3 h-3" />}
          <span>{picking ? 'Cancel' : 'Pick'}</span>
        </button>
      </div>
      <div className="space-y-1.5">
        {selectors.map((sel, i) => (
          <div key={i} className="text-xs bg-background rounded border p-2">
            <div className="flex items-center gap-1 mb-0.5">
              <span
                className={`px-1 py-0.5 rounded text-[10px] font-medium ${
                  i === 0
                    ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                    : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                }`}
              >
                {sel.strategy}
              </span>
              {i === 0 && (
                <span className="text-[10px] text-green-600 dark:text-green-400">primary</span>
              )}
            </div>
            <input
              type="text"
              value={sel.value}
              onChange={(e) => {
                const updated = [...selectors];
                updated[i] = { ...updated[i], value: e.target.value };
                updateStep(step.id, { selectors: updated } as Partial<Step>);
              }}
              className="w-full text-[11px] break-all font-mono bg-background border rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PropertiesPanel(): JSX.Element {
  const { steps, selectedStepId, updateStep, savedFunctions } = useAppStore();

  const selectedStep = steps.find((s) => s.id === selectedStepId);

  // Collect all defined variable names for suggestions
  const definedVariables = useMemo(() => {
    const vars: string[] = [];
    for (const s of steps) {
      if (s.type === 'defineVariable') {
        const dv = s as DefineVariableStep;
        if (dv.variableName) vars.push(dv.variableName);
      }
      if (s.type === 'functionCall') {
        const fc = s as FunctionCallStep;
        if (fc.assignTo) vars.push(fc.assignTo);
      }
    }
    return [...new Set(vars)];
  }, [steps]);

  if (!selectedStep) {
    return (
      <div className="w-72 border-l bg-secondary/10 flex items-center justify-center text-muted-foreground text-sm p-4 text-center">
        <p>Select a step to view its properties</p>
      </div>
    );
  }

  return (
    <div className="w-72 border-l bg-secondary/10 overflow-y-auto">
      <div className="p-3 border-b">
        <h3 className="text-sm font-semibold">Step Properties</h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          {selectedStep.type} - {selectedStep.id.substring(0, 8)}
        </p>
      </div>

      <div className="p-3 space-y-4">
        {/* Type */}
        <PropertyField label="Type" value={selectedStep.type} />

        {/* Timestamp */}
        <PropertyField
          label="Timestamp"
          value={new Date(selectedStep.timestamp).toLocaleTimeString()}
        />

        {/* Description */}
        <PropertyField
          label="Description"
          value={selectedStep.description || ''}
          editable
          onChange={(val) => updateStep(selectedStep.id, { description: val })}
        />

        {/* Type-specific properties */}
        {selectedStep.type === 'navigate' && (
          <PropertyField
            label="URL"
            value={selectedStep.url}
            editable
            onChange={(val) => updateStep(selectedStep.id, { url: val } as Partial<Step>)}
          />
        )}

        {selectedStep.type === 'click' && (
          <>
            <PropertyField label="Button" value={selectedStep.button || 'left'} />
            <PropertyField label="Click Count" value={String(selectedStep.clickCount || 1)} />
            {selectedStep.coordinates && (
              <PropertyField
                label="Coordinates"
                value={`(${selectedStep.coordinates.x}, ${selectedStep.coordinates.y})`}
              />
            )}
          </>
        )}

        {selectedStep.type === 'fill' && (
          <PropertyField
            label="Value"
            value={selectedStep.value}
            editable
            onChange={(val) => updateStep(selectedStep.id, { value: val } as Partial<Step>)}
          />
        )}

        {selectedStep.type === 'select' && (
          <>
            <PropertyField
              label="Value"
              value={selectedStep.value}
              editable
              onChange={(val) => updateStep(selectedStep.id, { value: val } as Partial<Step>)}
            />
            {selectedStep.selectedText && (
              <PropertyField label="Display Text" value={selectedStep.selectedText} />
            )}
          </>
        )}

        {selectedStep.type === 'keypress' && (
          <>
            <PropertyField
              label="Key"
              value={selectedStep.key}
              editable
              onChange={(val) => updateStep(selectedStep.id, { key: val } as Partial<Step>)}
            />
            {selectedStep.modifiers?.length ? (
              <PropertyField label="Modifiers" value={selectedStep.modifiers.join(', ')} />
            ) : null}
          </>
        )}

        {/* Selectors */}
        {'selectors' in selectedStep && hasSelectors(selectedStep) && (
          <SelectorsWithPicker step={selectedStep} updateStep={updateStep} />
        )}

        {selectedStep.type === 'wait' && 'waitType' in selectedStep && (
          <>
            <PropertyField label="Wait Type" value={selectedStep.waitType} />
            <PropertyField
              label="Timeout (ms)"
              value={String(selectedStep.timeout || 1000)}
              editable
              onChange={(val) => updateStep(selectedStep.id, { timeout: parseInt(val) || 1000 } as Partial<Step>)}
            />
          </>
        )}

        {/* Define Variable properties */}
        {selectedStep.type === 'defineVariable' && (
          <>
            <PropertyField
              label="Variable Name"
              value={(selectedStep as DefineVariableStep).variableName || ''}
              editable
              onChange={(val) => updateStep(selectedStep.id, { variableName: val } as Partial<Step>)}
            />
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-0.5">Value Type</label>
              <select
                value={(selectedStep as DefineVariableStep).valueType || 'static'}
                onChange={(e) => updateStep(selectedStep.id, { valueType: e.target.value } as Partial<Step>)}
                className="w-full text-xs bg-background border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
              >
                <option value="static">Static</option>
                <option value="expression">Expression</option>
                <option value="elementText">Element Text</option>
                <option value="elementAttribute">Element Attribute</option>
                <option value="jsEval">Page Eval</option>
              </select>
            </div>
            <PropertyField
              label="Value / Expression"
              value={(selectedStep as DefineVariableStep).value || ''}
              editable
              onChange={(val) => updateStep(selectedStep.id, { value: val } as Partial<Step>)}
            />
            {((selectedStep as DefineVariableStep).valueType === 'elementText' || (selectedStep as DefineVariableStep).valueType === 'elementAttribute') && (
              <SelectorField
                label="Selector"
                value={(selectedStep as DefineVariableStep).selector?.value || ''}
                onChange={(val) => updateStep(selectedStep.id, { selector: { strategy: 'css', value: val } } as Partial<Step>)}
              />
            )}
            {(selectedStep as DefineVariableStep).valueType === 'elementAttribute' && (
              <PropertyField
                label="Attribute"
                value={(selectedStep as DefineVariableStep).attribute || ''}
                editable
                onChange={(val) => updateStep(selectedStep.id, { attribute: val } as Partial<Step>)}
              />
            )}
          </>
        )}

        {/* Return Value properties */}
        {selectedStep.type === 'returnValue' && (
          <PropertyField
            label="Return Expression"
            value={(selectedStep as ReturnValueStep).expression || ''}
            editable
            onChange={(val) => updateStep(selectedStep.id, { expression: val } as Partial<Step>)}
          />
        )}

        {/* Function Call properties */}
        {selectedStep.type === 'functionCall' && (() => {
          const fc = selectedStep as FunctionCallStep;
          const fn = savedFunctions.find((f) => f.id === fc.functionRef);
          return (
            <>
              <PropertyField label="Function" value={fn?.name || fc.functionRef || '(none)'} />
              {fn?.returnsValue && (
                <PropertyField
                  label="Assign Return To"
                  value={fc.assignTo || ''}
                  editable
                  onChange={(val) => updateStep(selectedStep.id, { assignTo: val } as Partial<Step>)}
                />
              )}
              {fn && fn.parameters.length > 0 && (
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Parameters</label>
                  <div className="space-y-2">
                    {fn.parameters.map((param) => (
                      <div key={param.name}>
                        <label className="text-[10px] text-muted-foreground block mb-0.5">
                          {param.name} <span className="opacity-60">({param.type})</span>
                        </label>
                        <input
                          type="text"
                          value={String(fc.parameters[param.name] ?? param.default ?? '')}
                          onChange={(e) => {
                            const newParams = { ...fc.parameters, [param.name]: e.target.value };
                            updateStep(selectedStep.id, { parameters: newParams } as Partial<Step>);
                          }}
                          className="w-full text-xs bg-background border rounded px-2 py-1 font-mono focus:outline-none focus:ring-1 focus:ring-primary"
                          placeholder={param.default || `${param.name}...`}
                        />
                        {definedVariables.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {definedVariables.map((v) => (
                              <button
                                key={v}
                                onClick={() => {
                                  const newParams = { ...fc.parameters, [param.name]: `{{${v}}}` };
                                  updateStep(selectedStep.id, { parameters: newParams } as Partial<Step>);
                                }}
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
                </div>
              )}
            </>
          );
        })()}

        {/* Conditional properties */}
        {selectedStep.type === 'conditional' && (() => {
          const cond = selectedStep as ConditionalStep;
          return (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-0.5">Condition Type</label>
                <select
                  value={cond.condition.type || 'jsExpression'}
                  onChange={(e) => updateStep(selectedStep.id, {
                    condition: { ...cond.condition, type: e.target.value as 'elementVisible' | 'variableEquals' | 'jsExpression' }
                  } as Partial<Step>)}
                  className="w-full text-xs bg-background border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="elementVisible">Element Visible</option>
                  <option value="variableEquals">Variable Equals</option>
                  <option value="jsExpression">JS Expression</option>
                </select>
              </div>
              {cond.condition.type === 'elementVisible' && (
                <SelectorField
                  label="Selector"
                  value={cond.condition.selector?.value || ''}
                  onChange={(val) => updateStep(selectedStep.id, {
                    condition: { ...cond.condition, selector: { strategy: 'css', value: val } }
                  } as Partial<Step>)}
                />
              )}
              {cond.condition.type === 'variableEquals' && (
                <>
                  <PropertyField
                    label="Variable"
                    value={cond.condition.variable || ''}
                    editable
                    onChange={(val) => updateStep(selectedStep.id, {
                      condition: { ...cond.condition, variable: val }
                    } as Partial<Step>)}
                  />
                  <PropertyField
                    label="Expected Value"
                    value={cond.condition.value || ''}
                    editable
                    onChange={(val) => updateStep(selectedStep.id, {
                      condition: { ...cond.condition, value: val }
                    } as Partial<Step>)}
                  />
                  {definedVariables.length > 0 && (
                    <div>
                      <label className="text-xs font-medium text-muted-foreground block mb-1">Variables</label>
                      <div className="flex flex-wrap gap-1">
                        {definedVariables.map((v) => (
                          <button
                            key={v}
                            onClick={() => updateStep(selectedStep.id, {
                              condition: { ...cond.condition, variable: v }
                            } as Partial<Step>)}
                            className="px-1.5 py-0.5 text-[10px] font-mono bg-secondary rounded hover:bg-accent"
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
              {cond.condition.type === 'jsExpression' && (
                <PropertyField
                  label="Expression"
                  value={cond.condition.expression || ''}
                  editable
                  onChange={(val) => updateStep(selectedStep.id, {
                    condition: { ...cond.condition, expression: val }
                  } as Partial<Step>)}
                />
              )}
            </>
          );
        })()}

        {/* Loop properties */}
        {selectedStep.type === 'loop' && (() => {
          const loop = selectedStep as LoopStep;
          return (
            <>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-0.5">Loop Type</label>
                <select
                  value={loop.loopType || 'count'}
                  onChange={(e) => updateStep(selectedStep.id, { loopType: e.target.value } as Partial<Step>)}
                  className="w-full text-xs bg-background border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
                >
                  <option value="count">Count</option>
                  <option value="condition">Condition</option>
                </select>
              </div>
              {loop.loopType === 'count' && (
                <PropertyField
                  label="Count"
                  value={String(loop.count || 3)}
                  editable
                  onChange={(val) => updateStep(selectedStep.id, { count: parseInt(val) || 1 } as Partial<Step>)}
                />
              )}
              {loop.loopType === 'condition' && loop.condition && (
                <>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-0.5">Condition Type</label>
                    <select
                      value={loop.condition.type || 'jsExpression'}
                      onChange={(e) => updateStep(selectedStep.id, {
                        condition: { ...loop.condition, type: e.target.value as 'elementVisible' | 'jsExpression' }
                      } as Partial<Step>)}
                      className="w-full text-xs bg-background border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="elementVisible">Element Visible</option>
                      <option value="jsExpression">JS Expression</option>
                    </select>
                  </div>
                  {loop.condition.type === 'elementVisible' && (
                    <SelectorField
                      label="Selector"
                      value={loop.condition.selector?.value || ''}
                      onChange={(val) => updateStep(selectedStep.id, {
                        condition: { ...loop.condition, selector: { strategy: 'css', value: val } }
                      } as Partial<Step>)}
                    />
                  )}
                  {loop.condition.type === 'jsExpression' && (
                    <PropertyField
                      label="Expression"
                      value={loop.condition.expression || ''}
                      editable
                      onChange={(val) => updateStep(selectedStep.id, {
                        condition: { ...loop.condition, expression: val }
                      } as Partial<Step>)}
                    />
                  )}
                </>
              )}
            </>
          );
        })()}

        {/* Variable suggestions for returnValue expressions */}
        {selectedStep.type === 'returnValue' && definedVariables.length > 0 && (
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Available Variables</label>
            <div className="flex flex-wrap gap-1">
              {definedVariables.map((v) => (
                <button
                  key={v}
                  onClick={() => updateStep(selectedStep.id, { expression: `{{${v}}}` } as Partial<Step>)}
                  className="px-1.5 py-0.5 text-[10px] font-mono bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded hover:bg-blue-200 dark:hover:bg-blue-800"
                >
                  {'{{' + v + '}}'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Disabled toggle */}
        <div className="flex items-center gap-2">
          <input
            type="checkbox"
            id="step-disabled"
            checked={selectedStep.disabled || false}
            onChange={(e) =>
              updateStep(selectedStep.id, { disabled: e.target.checked })
            }
            className="rounded"
          />
          <label htmlFor="step-disabled" className="text-xs text-muted-foreground">
            Disabled
          </label>
        </div>
      </div>
    </div>
  );
}

function PropertyField({
  label,
  value,
  editable = false,
  onChange,
}: {
  label: string;
  value: string;
  editable?: boolean;
  onChange?: (value: string) => void;
}): JSX.Element {
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground block mb-0.5">
        {label}
      </label>
      {editable ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          className="w-full text-xs bg-background border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary"
        />
      ) : (
        <p className="text-xs font-mono break-all">{value}</p>
      )}
    </div>
  );
}

function hasSelectors(step: Step): boolean {
  if ('selectors' in step) {
    const s = step as { selectors?: Selector[] };
    return Array.isArray(s.selectors) && s.selectors.length > 0;
  }
  return false;
}

function getSelectors(step: Step): Selector[] {
  if ('selectors' in step) {
    return (step as { selectors?: Selector[] }).selectors || [];
  }
  return [];
}
