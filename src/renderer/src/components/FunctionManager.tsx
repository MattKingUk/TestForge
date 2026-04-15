import { useState } from 'react';
import { X, Plus, Trash2, Edit2, Save, ChevronRight, ChevronDown, Play, ExternalLink } from 'lucide-react';
import { useAppStore, type SavedFunction } from '../store/app-store';
import { cn } from '../lib/utils';
import type { Step } from '../../../shared/types/steps';

const api = window.testForgeApi;
let fnIdCounter = 0;

export function FunctionManager(): JSX.Element {
  const {
    showFunctionManager,
    setShowFunctionManager,
    savedFunctions,
    addSavedFunction,
    removeSavedFunction,
    updateSavedFunction,
    openTab,
    steps,
    selectedStepId,
    addLog,
  } = useAppStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [newFnName, setNewFnName] = useState('');
  const [newFnDesc, setNewFnDesc] = useState('');
  const [paramName, setParamName] = useState('');
  const [paramType, setParamType] = useState<'string' | 'number' | 'boolean'>('string');
  const [newParams, setNewParams] = useState<SavedFunction['parameters']>([]);
  const [createFrom, setCreateFrom] = useState<'empty' | 'selected' | 'all'>('empty');
  const [newReturnsValue, setNewReturnsValue] = useState(false);

  if (!showFunctionManager) return <></>;

  const handleClose = () => {
    setShowFunctionManager(false);
    setEditingId(null);
    setShowNewForm(false);
    setNewParams([]);
  };

  const handleCreate = () => {
    if (!newFnName.trim()) return;
    const id = `fn-${++fnIdCounter}-${Date.now()}`;

    let fnSteps: Step[] = [];
    if (createFrom === 'all') {
      fnSteps = [...steps];
    } else if (createFrom === 'selected' && selectedStepId) {
      const idx = steps.findIndex((s) => s.id === selectedStepId);
      if (idx >= 0) fnSteps = [steps[idx]];
    }

    const fn: SavedFunction = {
      id,
      name: newFnName.trim(),
      description: newFnDesc.trim() || undefined,
      parameters: newParams,
      steps: fnSteps,
      returnsValue: newReturnsValue,
    };
    addSavedFunction(fn);
    addLog({
      id: '',
      type: 'success',
      message: `Function "${fn.name}" created with ${fnSteps.length} steps`,
      timestamp: new Date().toISOString(),
    });
    setShowNewForm(false);
    setNewFnName('');
    setNewFnDesc('');
    setNewParams([]);
    setCreateFrom('empty');
    setNewReturnsValue(false);
  };

  const handleAddParam = () => {
    if (!paramName.trim()) return;
    setNewParams([...newParams, { name: paramName.trim(), type: paramType }]);
    setParamName('');
    setParamType('string');
  };

  const handleSaveEdit = (fn: SavedFunction) => {
    updateSavedFunction(fn.id, { name: newName, description: newDescription });
    setEditingId(null);
  };

  const handleRunFunction = async (fn: SavedFunction) => {
    if (fn.steps.length === 0) {
      addLog({
        id: '', type: 'warning',
        message: `Function "${fn.name}" has no steps`,
        timestamp: new Date().toISOString(),
      });
      return;
    }
    addLog({
      id: '', type: 'info',
      message: `Running function "${fn.name}" (${fn.steps.length} steps)...`,
      timestamp: new Date().toISOString(),
    });
    const result = await api.steps.replay(fn.steps, undefined, undefined, savedFunctions);
    if (result.success) {
      addLog({
        id: '', type: 'success',
        message: `Function "${fn.name}" completed successfully`,
        timestamp: new Date().toISOString(),
      });
    } else {
      addLog({
        id: '', type: 'error',
        message: `Function "${fn.name}" failed: ${result.error}`,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const handleOpenAsTab = (fn: SavedFunction) => {
    openTab({
      id: `fn:${fn.id}`,
      kind: 'function',
      label: fn.name,
      ref: fn.id,
      steps: [...fn.steps],
    });
    setShowFunctionManager(false);
    setEditingId(null);
    setShowNewForm(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg shadow-xl w-[550px] max-h-[80vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-sm font-semibold">Reusable Functions</h2>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowNewForm(true)}
              className="flex items-center gap-1 px-2 py-1 rounded text-xs bg-primary text-primary-foreground hover:opacity-90"
            >
              <Plus className="w-3 h-3" />
              New
            </button>
            <button onClick={handleClose} className="p-1 rounded hover:bg-accent text-muted-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* New function form */}
        {showNewForm && (
          <div className="p-4 border-b bg-secondary/20 space-y-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Function Name
              </label>
              <input
                type="text"
                value={newFnName}
                onChange={(e) => setNewFnName(e.target.value)}
                placeholder="e.g. loginAsAdmin"
                className="w-full bg-background border rounded px-2 py-1.5 text-sm"
                autoFocus
              />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Description (optional)
              </label>
              <input
                type="text"
                value={newFnDesc}
                onChange={(e) => setNewFnDesc(e.target.value)}
                placeholder="What this function does..."
                className="w-full bg-background border rounded px-2 py-1.5 text-sm"
              />
            </div>

            {/* Parameters */}
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Parameters
              </label>
              {newParams.map((p, i) => (
                <div key={i} className="flex items-center gap-2 mb-1 text-xs">
                  <span className="font-mono">{p.name}</span>
                  <span className="text-muted-foreground">({p.type})</span>
                  <button
                    onClick={() => setNewParams(newParams.filter((_, j) => j !== i))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={paramName}
                  onChange={(e) => setParamName(e.target.value)}
                  placeholder="name"
                  className="flex-1 bg-background border rounded px-2 py-1 text-xs"
                  onKeyDown={(e) => e.key === 'Enter' && handleAddParam()}
                />
                <select
                  value={paramType}
                  onChange={(e) => setParamType(e.target.value as typeof paramType)}
                  className="bg-background border rounded px-1 py-1 text-xs"
                >
                  <option value="string">string</option>
                  <option value="number">number</option>
                  <option value="boolean">boolean</option>
                </select>
                <button onClick={handleAddParam} className="text-xs text-primary hover:underline">
                  Add
                </button>
              </div>
            </div>

            {/* Create from */}
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">
                Initialize Steps From
              </label>
              <div className="flex gap-2 text-xs">
                {(['empty', 'selected', 'all'] as const).map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setCreateFrom(opt)}
                    className={cn(
                      'px-2 py-1 rounded border',
                      createFrom === opt && 'bg-primary text-primary-foreground border-primary'
                    )}
                  >
                    {opt === 'empty' ? 'Empty' : opt === 'selected' ? 'Selected Step' : 'All Steps'}
                  </button>
                ))}
              </div>
            </div>

            {/* Returns value toggle */}
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="fn-returns-value"
                checked={newReturnsValue}
                onChange={(e) => setNewReturnsValue(e.target.checked)}
                className="rounded"
              />
              <label htmlFor="fn-returns-value" className="text-xs text-muted-foreground">
                Returns a value (callers can assign result to a variable)
              </label>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleCreate}
                disabled={!newFnName.trim()}
                className="px-3 py-1.5 rounded text-sm bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                Create Function
              </button>
              <button
                onClick={() => {
                  setShowNewForm(false);
                  setNewParams([]);
                }}
                className="px-3 py-1.5 rounded text-sm hover:bg-accent"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Function list */}
        <div className="flex-1 overflow-y-auto">
          {savedFunctions.length === 0 && !showNewForm ? (
            <div className="p-8 text-center text-muted-foreground">
              <p className="text-sm">No functions yet</p>
              <p className="text-xs mt-1">Create reusable test functions to speed up your workflow</p>
            </div>
          ) : (
            <div className="divide-y">
              {savedFunctions.map((fn) => (
                <div key={fn.id} className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setExpandedId(expandedId === fn.id ? null : fn.id)}
                      className="text-muted-foreground"
                    >
                      {expandedId === fn.id ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {editingId === fn.id ? (
                      <div className="flex-1 flex items-center gap-2">
                        <input
                          type="text"
                          value={newName}
                          onChange={(e) => setNewName(e.target.value)}
                          className="flex-1 bg-background border rounded px-2 py-1 text-sm"
                        />
                        <button
                          onClick={() => handleSaveEdit(fn)}
                          className="p-1 text-primary hover:bg-accent rounded"
                        >
                          <Save className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{fn.name}</p>
                        {fn.description && (
                          <p className="text-xs text-muted-foreground truncate">
                            {fn.description}
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-1">
                      <span className="text-[10px] text-muted-foreground">
                        {fn.steps.length} steps
                      </span>
                      <button
                        onClick={() => handleOpenAsTab(fn)}
                        className="p-1 rounded hover:bg-accent text-primary"
                        title="Open as tab for editing"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleRunFunction(fn)}
                        className="p-1 rounded hover:bg-green-50 dark:hover:bg-green-950 text-green-600"
                        title="Run function"
                      >
                        <Play className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          setEditingId(fn.id);
                          setNewName(fn.name);
                          setNewDescription(fn.description || '');
                        }}
                        className="p-1 rounded hover:bg-accent text-muted-foreground"
                        title="Edit"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => removeSavedFunction(fn.id)}
                        className="p-1 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded view: params + steps */}
                  {expandedId === fn.id && (
                    <div className="mt-2 ml-6 space-y-2">
                      {fn.parameters.length > 0 && (
                        <div>
                          <p className="text-[10px] font-medium text-muted-foreground uppercase">
                            Parameters
                          </p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {fn.parameters.map((p, i) => (
                              <span
                                key={i}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-secondary text-[10px] font-mono"
                              >
                                {p.name}: {p.type}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id={`fn-rv-${fn.id}`}
                          checked={fn.returnsValue || false}
                          onChange={(e) => updateSavedFunction(fn.id, { returnsValue: e.target.checked })}
                          className="rounded"
                        />
                        <label htmlFor={`fn-rv-${fn.id}`} className="text-[10px] text-muted-foreground">
                          Returns a value
                        </label>
                      </div>
                      <div>
                        <p className="text-[10px] font-medium text-muted-foreground uppercase">
                          Steps
                        </p>
                        {fn.steps.length === 0 ? (
                          <p className="text-xs text-muted-foreground italic mt-1">No steps</p>
                        ) : (
                          <div className="mt-1 space-y-0.5">
                            {fn.steps.map((s, i) => (
                              <p key={s.id} className="text-xs truncate">
                                <span className="text-muted-foreground">{i + 1}.</span>{' '}
                                {s.description || s.type}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
