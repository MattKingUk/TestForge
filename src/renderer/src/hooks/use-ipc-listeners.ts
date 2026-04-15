import { useEffect } from 'react';
import { useAppStore } from '../store/app-store';
import type { Step } from '../../../shared/types/steps';
import { IPC_CHANNELS } from '../../../shared/types/ipc-channels';

const api = window.testForgeApi;

const NODE_SPACING_Y = 120;

/*
 * Find the last node in the connection chain. Walks forward from roots
 * (or selectedStepId) and returns the node with no outgoing 'out' connections.
 */
function findChainTail(state: ReturnType<typeof useAppStore.getState>): string | null {
  const { steps, canvasConnections, selectedStepId } = state;
  if (steps.length === 0) return null;

  const conns = canvasConnections ?? [];
  const outgoing = new Map<string, string>();
  for (const c of conns) {
    if (c.fromPort === 'out') outgoing.set(c.fromId, c.toId);
  }

  // If a node is selected, walk forward from it to find its chain tail
  if (selectedStepId && steps.some((s) => s.id === selectedStepId)) {
    let current = selectedStepId;
    while (outgoing.has(current)) {
      current = outgoing.get(current)!;
    }
    return current;
  }

  // Otherwise find the start node and walk to the end of its chain
  const startNode = steps.find((s) => s.type === 'start');
  if (startNode) {
    let current = startNode.id;
    while (outgoing.has(current)) {
      current = outgoing.get(current)!;
    }
    return current;
  }

  // Fallback: last step in the array
  return steps[steps.length - 1].id;
}

/**
 * Hook that sets up IPC listeners from the main process.
 * Must be called once in the root App component.
 */
export function useIpcListeners(): void {
  const { addStep, setBrowserStatus, setReplayingIndex, addLog, addErrorStep, clearErrorSteps, openTab, savedFunctions } = useAppStore();

  useEffect(() => {
    const cleanups: Array<() => void> = [];

    // Listen for new recorded steps 
    cleanups.push(
      api.on(IPC_CHANNELS.RECORDING_STEP_ADDED, (step: unknown) => {
        const newStep = step as Step;
        const state = useAppStore.getState();

        // Find the tail of the current chain to connect to
        const tailId = findChainTail(state);

        // Add the step to the store
        addStep(newStep);

        // Position the new node below the tail node
        if (tailId) {
          const tailPos = state.nodePositions[tailId];
          if (tailPos) {
            useAppStore.getState().setNodePosition(newStep.id, tailPos.x, tailPos.y + NODE_SPACING_Y);
          }
        }

        // Create a wire connection from the tail to the new step
        if (tailId) {
          const currentConns = useAppStore.getState().canvasConnections ?? [];
          useAppStore.getState().setCanvasConnections([
            ...currentConns,
            { fromId: tailId, toId: newStep.id, fromPort: 'out', toPort: 'in' },
          ]);
        }

        // Select the new step so the next recorded step chains from it
        useAppStore.getState().setSelectedStepId(newStep.id);

        addLog({
          id: '',
          type: 'info',
          message: `Recorded: ${newStep.description || newStep.type}`,
          timestamp: new Date().toISOString(),
        });
      })
    );

    // Listen for browser status changes
    cleanups.push(
      api.on(IPC_CHANNELS.BROWSER_STATUS, (data: unknown) => {
        const { status } = data as { status: string };
        setBrowserStatus(status as 'disconnected' | 'connected' | 'recording' | 'replaying');
        // If browser disconnects, reset recording state so UI doesn't stay stuck
        if (status === 'disconnected') {
          const state = useAppStore.getState();
          if (state.recordingState !== 'idle') {
            state.setRecordingState('idle');
          }
          addLog({
            id: '',
            type: 'warning',
            message: 'Browser disconnected - recording stopped',
            timestamp: new Date().toISOString(),
          });
        }
      })
    );

    // Replay progress events
    cleanups.push(
      api.on('replay:stepStart', (data: unknown) => {
        const { index } = data as { index: number };
        setReplayingIndex(index);
      })
    );

    cleanups.push(
      api.on('replay:stepComplete', (data: unknown) => {
        const { step, index } = data as { step: Step; index: number };
        addLog({
          id: '',
          type: 'success',
          message: `Step ${index + 1} completed: ${step.description || step.type}`,
          timestamp: new Date().toISOString(),
        });
      })
    );

    cleanups.push(
      api.on('replay:stepError', (data: unknown) => {
        const { step, index, error } = data as { step: Step; index: number; error: string };
        setReplayingIndex(null);
        addErrorStep(step.id);
        addLog({
          id: '',
          type: 'error',
          message: `Step ${index + 1} failed: ${step.description || step.type}`,
          timestamp: new Date().toISOString(),
          details: error,
        });
      })
    );

    // When a step inside a function fails, highlight it and open the function tab
    cleanups.push(
      api.on('replay:functionStepError', (data: unknown) => {
        const { functionRef, step, error } = data as { functionRef: string; step: Step; index: number; error: string };
        // Mark the inner step as errored
        addErrorStep(step.id);
        // Find the function and open its tab so the user can see the failing step
        const fn = useAppStore.getState().savedFunctions.find((f) => f.id === functionRef);
        if (fn) {
          openTab({
            id: `fn:${fn.id}`,
            kind: 'function',
            label: fn.name,
            ref: fn.id,
            steps: [...fn.steps],
          });
          addLog({
            id: '',
            type: 'error',
            message: `Function "${fn.name}" inner step failed: ${step.description || step.type}`,
            timestamp: new Date().toISOString(),
            details: error,
          });
        }
      })
    );

    return () => {
      cleanups.forEach((cleanup) => cleanup());
    };
  }, [addStep, setBrowserStatus, setReplayingIndex, addLog, addErrorStep, clearErrorSteps, openTab, savedFunctions]);
}
