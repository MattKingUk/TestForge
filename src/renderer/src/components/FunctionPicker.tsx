import { useState } from 'react';
import { X, Play, Zap } from 'lucide-react';
import { useAppStore } from '../store/app-store';
import type { FunctionCallStep } from '../../../shared/types/steps';

const api = window.testForgeApi;
let pickerCounter = 0;

export function FunctionPicker(): JSX.Element {
  const {
    showFunctionPicker,
    setShowFunctionPicker,
    savedFunctions,
    insertStepIndex,
    insertStepAt,
    addStep,
    addLog,
  } = useAppStore();

  const [selectedFnId, setSelectedFnId] = useState<string | null>(null);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [runImmediately, setRunImmediately] = useState(false);

  if (!showFunctionPicker) return <></>;

  const selectedFn = savedFunctions.find((f) => f.id === selectedFnId);

  const handleClose = () => {
    setShowFunctionPicker(false);
    setSelectedFnId(null);
    setParamValues({});
    setRunImmediately(false);
  };

  const handleInsert = async () => {
    if (!selectedFn) return;
    const id = `fncall-${++pickerCounter}-${Date.now()}`;

    const step: FunctionCallStep = {
      id,
      type: 'functionCall',
      functionRef: selectedFn.id,
      parameters: { ...paramValues },
      timestamp: new Date().toISOString(),
      description: `Run function: ${selectedFn.name}`,
    };

    if (insertStepIndex !== null) {
      insertStepAt(insertStepIndex, step);
    } else {
      addStep(step);
    }

    addLog({
      id: '', type: 'success',
      message: `Function call "${selectedFn.name}" added as step`,
      timestamp: new Date().toISOString(),
    });

    if (runImmediately) {
      addLog({
        id: '', type: 'info',
        message: `Running function "${selectedFn.name}"...`,
        timestamp: new Date().toISOString(),
      });
      const result = await api.steps.replay(selectedFn.steps);
      if (result.success) {
        addLog({
          id: '', type: 'success',
          message: `Function "${selectedFn.name}" executed successfully`,
          timestamp: new Date().toISOString(),
        });
      } else {
        addLog({
          id: '', type: 'error',
          message: `Function "${selectedFn.name}" failed: ${result.error}`,
          timestamp: new Date().toISOString(),
        });
      }
    }

    handleClose();
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-background border rounded-lg shadow-xl w-[450px] max-h-[70vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <h2 className="text-sm font-semibold">Insert Function Call</h2>
          <button onClick={handleClose} className="p-1 rounded hover:bg-accent text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        {savedFunctions.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <Zap className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No functions available</p>
            <p className="text-xs mt-1">Create functions in the Function Manager first</p>
          </div>
        ) : (
          <>
            {/* Function list */}
            <div className="flex-1 overflow-y-auto p-2">
              {savedFunctions.map((fn) => (
                <button
                  key={fn.id}
                  onClick={() => {
                    setSelectedFnId(fn.id);
                    setParamValues({});
                  }}
                  className={`w-full text-left px-3 py-2 rounded mb-1 transition-colors ${
                    selectedFnId === fn.id
                      ? 'bg-accent ring-1 ring-primary/20'
                      : 'hover:bg-accent/50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Zap className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{fn.name}</p>
                      {fn.description && (
                        <p className="text-xs text-muted-foreground truncate">{fn.description}</p>
                      )}
                    </div>
                    <span className="text-[10px] text-muted-foreground shrink-0">
                      {fn.steps.length} steps
                    </span>
                  </div>
                </button>
              ))}
            </div>

            {/* Parameter form */}
            {selectedFn && selectedFn.parameters.length > 0 && (
              <div className="px-4 py-3 border-t bg-secondary/10 space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase">Parameters</p>
                {selectedFn.parameters.map((p) => (
                  <div key={p.name}>
                    <label className="text-xs text-muted-foreground block mb-0.5">
                      {p.name} <span className="opacity-50">({p.type})</span>
                    </label>
                    <input
                      type={p.type === 'number' ? 'number' : 'text'}
                      value={paramValues[p.name] || p.default || ''}
                      onChange={(e) =>
                        setParamValues({ ...paramValues, [p.name]: e.target.value })
                      }
                      className="w-full bg-background border rounded px-2 py-1 text-sm"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Actions */}
            {selectedFn && (
              <div className="px-4 py-3 border-t flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={runImmediately}
                    onChange={(e) => setRunImmediately(e.target.checked)}
                    className="rounded"
                  />
                  Run immediately
                </label>
                <div className="flex-1" />
                <button
                  onClick={handleInsert}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded text-sm bg-primary text-primary-foreground hover:opacity-90"
                >
                  <Play className="w-3 h-3" />
                  Insert
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
