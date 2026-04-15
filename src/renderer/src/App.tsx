import { useCallback, useEffect, useRef, useState } from 'react';
import { Toolbar } from './components/Toolbar';
import { ProjectExplorer } from './components/ProjectExplorer';
import { TabBar } from './components/TabBar';
import { StepCanvas } from './components/StepCanvas';
import { CodeEditor } from './components/CodeEditor';
import { PropertiesPanel } from './components/PropertiesPanel';
import { ConsolePanel } from './components/ConsolePanel';
import { SettingsDialog } from './components/SettingsDialog';
import { AssertionBuilder } from './components/AssertionBuilder';
import { InsertStepDialog } from './components/InsertStepDialog';
import { FunctionManager } from './components/FunctionManager';
import { FunctionPicker } from './components/FunctionPicker';
import { useIpcListeners } from './hooks/use-ipc-listeners';
import { useAppStore } from './store/app-store';
import { Code, LayoutGrid, Save } from 'lucide-react';
import { cn } from './lib/utils';
import type { Step, ConditionalStep, LoopStep, DefineVariableStep, ReturnValueStep, FunctionCallStep, ScreenshotStep, ScreenRecordStep } from '../../shared/types/steps';
import type { CanvasConnection, SavedFunction } from './store/app-store';

const api = window.testForgeApi;

/* Escape single-quoted strings for code generation */
function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

/* Format a parameter value for code generation based on its declared type */
function formatParamValue(v: string, type: 'string' | 'number' | 'boolean'): string {
  // If the value looks like a valid JS identifier, treat it as a variable reference
  if (/^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(v)) return v;
  if (type === 'number') { const n = Number(v); if (!isNaN(n)) return String(n); }
  if (type === 'boolean') { if (v === 'true' || v === 'false') return v; }
  return JSON.stringify(v);
}

/* Generate Playwright code for a single step at a given indent */
function singleStepToCode(step: Step, indent: string, functions: SavedFunction[]): string[] {
  const lines: string[] = [];
  if (step.disabled) {
    lines.push(`${indent}// [disabled] ${step.description || step.type}`);
    return lines;
  }
  switch (step.type) {
    case 'navigate':
      lines.push(`${indent}await page.goto('${esc(step.url)}');`);
      break;
    case 'click': {
      const sel = step.selectors?.[0];
      if (sel) lines.push(`${indent}await page.locator('${esc(sel.value)}').click();`);
      break;
    }
    case 'fill': {
      const sel = step.selectors?.[0];
      if (sel) lines.push(`${indent}await page.locator('${esc(sel.value)}').fill('${esc(step.value)}');`);
      break;
    }
    case 'select': {
      const sel = step.selectors?.[0];
      if (sel) lines.push(`${indent}await page.locator('${esc(sel.value)}').selectOption('${esc(step.value)}');`);
      break;
    }
    case 'keypress': {
      const combo = step.modifiers?.length ? step.modifiers.join('+') + '+' + step.key : step.key;
      if (step.selectors?.[0]) {
        lines.push(`${indent}await page.locator('${esc(step.selectors[0].value)}').press('${combo}');`);
      } else {
        lines.push(`${indent}await page.keyboard.press('${combo}');`);
      }
      break;
    }
    case 'hover': {
      const sel = step.selectors?.[0];
      if (sel) lines.push(`${indent}await page.locator('${esc(sel.value)}').hover();`);
      break;
    }
    case 'scroll':
      lines.push(`${indent}await page.evaluate(() => window.scrollTo(${step.scrollX}, ${step.scrollY}));`);
      break;
    case 'assertion': {
      const sel = step.selector || step.selectors?.[0];
      switch (step.assertionType) {
        case 'element:textEquals':
          if (sel) lines.push(`${indent}await expect(page.locator('${esc(sel.value)}')).toHaveText('${esc(String(step.expected))}');`);
          break;
        case 'element:textContains':
          if (sel) lines.push(`${indent}await expect(page.locator('${esc(sel.value)}')).toContainText('${esc(String(step.expected))}');`);
          break;
        case 'element:visible':
          if (sel) lines.push(`${indent}await expect(page.locator('${esc(sel.value)}')).toBeVisible();`);
          break;
        case 'element:hidden':
          if (sel) lines.push(`${indent}await expect(page.locator('${esc(sel.value)}')).toBeHidden();`);
          break;
        case 'page:title':
          lines.push(`${indent}await expect(page).toHaveTitle('${esc(String(step.expected))}');`);
          break;
        case 'page:url':
          lines.push(`${indent}await expect(page).toHaveURL('${esc(String(step.expected))}');`);
          break;
        case 'js:eval':
          if (step.jsExpression) lines.push(`${indent}expect(await page.evaluate(() => ${step.jsExpression})).toBe(${JSON.stringify(step.expected)});`);
          break;
        default:
          lines.push(`${indent}// TODO: ${step.assertionType} assertion`);
      }
      break;
    }
    case 'functionCall': {
      const fnStep = step as FunctionCallStep;
      const fn = functions.find((f) => f.id === fnStep.functionRef);
      const fnName = fn ? fn.name.replace(/[^a-zA-Z0-9_]/g, '_') : fnStep.functionRef.replace(/[^a-zA-Z0-9_]/g, '_');
      const paramArgs = fn
        ? fn.parameters.map((p) => {
            const v = fnStep.parameters?.[p.name];
            if (v === undefined || v === '') return p.default !== undefined ? formatParamValue(String(p.default), p.type) : 'undefined';
            return formatParamValue(String(v), p.type);
          }).join(', ')
        : Object.values(fnStep.parameters || {}).map((v) => JSON.stringify(v)).join(', ');
      const callExpr = `await ${fnName}(page${paramArgs ? ', ' + paramArgs : ''})`;
      if (fnStep.assignTo) {
        lines.push(`${indent}const ${fnStep.assignTo} = ${callExpr};`);
      } else {
        lines.push(`${indent}${callExpr};`);
      }
      break;
    }
    case 'wait':
      if (step.waitType === 'timeout') {
        lines.push(`${indent}await page.waitForTimeout(${step.timeout || 1000});`);
      } else if (step.waitType === 'navigation') {
        lines.push(`${indent}await page.waitForNavigation();`);
      } else if (step.waitType === 'networkIdle') {
        lines.push(`${indent}await page.waitForLoadState('networkidle');`);
      }
      break;
    case 'defineVariable': {
      const dv = step as DefineVariableStep;
      const varName = dv.variableName || 'myVar';
      switch (dv.valueType) {
        case 'static':
          lines.push(`${indent}const ${varName} = '${esc(dv.value)}';`);
          break;
        case 'expression':
          lines.push(`${indent}const ${varName} = ${dv.value};`);
          break;
        case 'elementText':
          if (dv.selector) lines.push(`${indent}const ${varName} = await page.locator('${esc(dv.selector.value)}').innerText();`);
          break;
        case 'elementAttribute':
          if (dv.selector) lines.push(`${indent}const ${varName} = await page.locator('${esc(dv.selector.value)}').getAttribute('${esc(dv.attribute || '')}');`);
          break;
        case 'jsEval':
          lines.push(`${indent}const ${varName} = await page.evaluate(() => ${dv.value});`);
          break;
        default:
          lines.push(`${indent}const ${varName} = '${esc(dv.value)}';`);
      }
      break;
    }
    case 'returnValue': {
      const rv = step as ReturnValueStep;
      lines.push(`${indent}return ${rv.expression || 'undefined'};`);
      break;
    }
    case 'screenshot': {
      const ss = step as ScreenshotStep;
      const opts: string[] = [];
      if (ss.fullPage) opts.push('fullPage: true');
      if (ss.path) opts.push(`path: '${esc(ss.path)}'`);
      lines.push(`${indent}await page.screenshot(${opts.length ? '{ ' + opts.join(', ') + ' }' : ''});`);
      break;
    }
    default:
      lines.push(`${indent}// ${step.description || step.type}`);
  }
  return lines;
}

// ===== Graph-walking code generator =====
interface GraphContext {
  stepMap: Map<string, Step>;
  outgoing: Map<string, Array<{ toId: string; fromPort: string }>>;
  incoming: Map<string, Array<{ fromId: string; fromPort: string }>>;
  visited: Set<string>;
  lines: string[];
  functions: SavedFunction[];
}

/* Build adjacency lists from connections */
function buildGraph(steps: Step[], connections: CanvasConnection[]): Omit<GraphContext, 'visited' | 'lines' | 'stepNum' | 'functions'> {
  const stepMap = new Map<string, Step>();
  for (const s of steps) stepMap.set(s.id, s);
  const outgoing = new Map<string, Array<{ toId: string; fromPort: string }>>();
  const incoming = new Map<string, Array<{ fromId: string; fromPort: string }>>();
  for (const s of steps) {
    outgoing.set(s.id, []);
    incoming.set(s.id, []);
  }
  for (const conn of connections) {
    if (stepMap.has(conn.fromId) && stepMap.has(conn.toId)) {
      outgoing.get(conn.fromId)!.push({ toId: conn.toId, fromPort: conn.fromPort });
      incoming.get(conn.toId)!.push({ fromId: conn.fromId, fromPort: conn.fromPort });
    }
  }
  return { stepMap, outgoing, incoming };
}

/* Walk from a node, emitting code. Handles loops and conditionals */
function walkNode(nodeId: string, indent: string, ctx: GraphContext): void {
  if (ctx.visited.has(nodeId)) return;
  const step = ctx.stepMap.get(nodeId);
  if (!step) return;

  // Start, EndLoop e EndScreenRecord nodes are handled specially 
  if (step.type === 'start' || step.type === 'endLoop' || step.type === 'endScreenRecord') {
    ctx.visited.add(nodeId);
    // For start nodes, continue walking to the next connected node
    if (step.type === 'start') {
      const outs = ctx.outgoing.get(nodeId) || [];
      for (const o of outs) walkNode(o.toId, indent, ctx);
    }
    return;
  }

  ctx.visited.add(nodeId);

  if (step.type === 'loop') {
    // ===== Loop block =====
    const loop = step as LoopStep;
    ctx.lines.push('');
    ctx.lines.push(`${indent}// ${step.description || 'Loop'}`);

    // Generate loop header
    if (loop.loopType === 'count') {
      ctx.lines.push(`${indent}for (let i = 0; i < ${loop.count || 0}; i++) {`);
    } else if (loop.condition?.type === 'jsExpression' && loop.condition.expression) {
      ctx.lines.push(`${indent}while (await page.evaluate(() => ${loop.condition!.expression})) {`);
    } else if (loop.condition?.type === 'elementVisible' && loop.condition.selector) {
      ctx.lines.push(`${indent}while (await page.locator('${esc(loop.condition.selector.value)}').isVisible()) {`);
    } else {
      ctx.lines.push(`${indent}while (true) { // TODO: configure loop condition`);
    }

    // Walk body: follow 'out' connections until we hit an endLoop that references this loop
    const bodyOuts = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'out') || [];
    const endLoopIds = new Set<string>();
    for (const [id, s] of ctx.stepMap) {
      if (s.type === 'endLoop' && (s as any).loopStepId === nodeId) endLoopIds.add(id);
    }

    if (bodyOuts.length > 0) {
      // Walk body nodes until endLoop
      let bodyNode: string | null = bodyOuts[0].toId;
      while (bodyNode && !endLoopIds.has(bodyNode) && !ctx.visited.has(bodyNode)) {
        walkNode(bodyNode, indent + '  ', ctx);
        const nextOuts: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(bodyNode)?.filter((o) => o.fromPort === 'out') || [];
        bodyNode = nextOuts.length > 0 ? nextOuts[0].toId : null;
      }
      // Mark endLoop as visited
      for (const elId of endLoopIds) ctx.visited.add(elId);
    }

    // Also include nested steps from the LoopStep itself (legacy support)
    if (loop.steps.length > 0 && bodyOuts.length === 0) {
      for (const s of loop.steps) {
        ctx.lines.push(...singleStepToCode(s, indent + '  ', ctx.functions));
      }
    }

    ctx.lines.push(`${indent}}`);

    // Continue from endLoop's outgoing or loop-body port
    const afterLoop = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'loop-body') || [];
    // Also check endLoop's out connections
    for (const elId of endLoopIds) {
      const endOuts = ctx.outgoing.get(elId)?.filter((o) => o.fromPort === 'out') || [];
      for (const o of endOuts) walkNode(o.toId, indent, ctx);
    }
    for (const o of afterLoop) walkNode(o.toId, indent, ctx);
    return;
  }

  if (step.type === 'screenRecord') {
    // ===== Screen Record block =====
    const sr = step as ScreenRecordStep;
    ctx.lines.push('');
    ctx.lines.push(`${indent}// ${step.description || 'Screen Record'}`);
    const pathArg = sr.path ? `'${esc(sr.path)}'` : "'trace.zip'";
    ctx.lines.push(`${indent}await context.tracing.start({ screenshots: true, snapshots: true });`);

    // Walk body: follow 'out' connections until endScreenRecord
    const bodyOuts = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'out') || [];
    const endIds = new Set<string>();
    for (const [id, s] of ctx.stepMap) {
      if (s.type === 'endScreenRecord' && (s as any).screenRecordStepId === nodeId) endIds.add(id);
    }

    if (bodyOuts.length > 0) {
      let bodyNode: string | null = bodyOuts[0].toId;
      while (bodyNode && !endIds.has(bodyNode) && !ctx.visited.has(bodyNode)) {
        walkNode(bodyNode, indent, ctx);
        const nextOuts: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(bodyNode)?.filter((o) => o.fromPort === 'out') || [];
        bodyNode = nextOuts.length > 0 ? nextOuts[0].toId : null;
      }
      for (const elId of endIds) ctx.visited.add(elId);
    }

    ctx.lines.push(`${indent}await context.tracing.stop({ path: ${pathArg} });`);

    // Continue from endScreenRecord's outgoing
    for (const elId of endIds) {
      const endOuts = ctx.outgoing.get(elId)?.filter((o) => o.fromPort === 'out') || [];
      for (const o of endOuts) walkNode(o.toId, indent, ctx);
    }
    return;
  }

  if (step.type === 'conditional') {
    // ===== Conditional block =====
    const cond = step as ConditionalStep;
    ctx.lines.push('');
    ctx.lines.push(`${indent}// ${step.description || 'If / Else'}`);

    // Generate condition
    if (cond.condition.type === 'jsExpression' && cond.condition.expression) {
      ctx.lines.push(`${indent}if (await page.evaluate(() => ${cond.condition.expression})) {`);
    } else if (cond.condition.type === 'elementVisible' && cond.condition.selector) {
      ctx.lines.push(`${indent}if (await page.locator('${esc(cond.condition.selector.value)}').isVisible()) {`);
    } else if (cond.condition.type === 'variableEquals' && cond.condition.variable) {
      ctx.lines.push(`${indent}if (${cond.condition.variable} === '${esc(cond.condition.value || '')}') {`);
    } else {
      ctx.lines.push(`${indent}if (true) { // TODO: configure condition`);
    }

    // Then-branch: follow 'then' connections
    const thenOuts = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'then') || [];
    const elseOuts = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'else') || [];

    // Collect which nodes are reachable from each branch (follow ALL port types)
    const thenReachable = new Set<string>();
    const elseReachable = new Set<string>();

    const collectReachable = (startId: string, set: Set<string>) => {
      const queue = [startId];
      while (queue.length > 0) {
        const id = queue.shift()!;
        if (set.has(id) || id === nodeId) continue;
        set.add(id);
        const outs = ctx.outgoing.get(id) || [];
        for (const o of outs) queue.push(o.toId);
      }
    };
    for (const o of thenOuts) collectReachable(o.toId, thenReachable);
    for (const o of elseOuts) collectReachable(o.toId, elseReachable);

    // Merge points = nodes reachable from both branches
    const mergePoints = new Set<string>();
    for (const id of thenReachable) {
      if (elseReachable.has(id)) mergePoints.add(id);
    }

    // Temporarily block merge points so recursive walkNode stops at them
    for (const mp of mergePoints) ctx.visited.add(mp);

    // Walk then-branch
    if (thenOuts.length > 0) {
      let thenNode: string | null = thenOuts[0].toId;
      while (thenNode && !ctx.visited.has(thenNode)) {
        walkNode(thenNode, indent + '  ', ctx);
        const nextOuts: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(thenNode)?.filter((o) => o.fromPort === 'out') || [];
        thenNode = nextOuts.length > 0 ? nextOuts[0].toId : null;
      }
    } else if (cond.thenSteps.length > 0) {
      for (const s of cond.thenSteps) ctx.lines.push(...singleStepToCode(s, indent + '  ', ctx.functions));
    }

    // ===== Else-branch =====
    ctx.lines.push(`${indent}} else {`);
    if (elseOuts.length > 0) {
      let elseNode: string | null = elseOuts[0].toId;
      while (elseNode && !ctx.visited.has(elseNode)) {
        walkNode(elseNode, indent + '  ', ctx);
        const nextOuts: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(elseNode)?.filter((o) => o.fromPort === 'out') || [];
        elseNode = nextOuts.length > 0 ? nextOuts[0].toId : null;
      }
    } else if ((cond.elseSteps || []).length > 0) {
      for (const s of cond.elseSteps!) ctx.lines.push(...singleStepToCode(s, indent + '  ', ctx.functions));
    }

    ctx.lines.push(`${indent}}`);

    // Unblock merge points and continue from the immediate merge point
    for (const mp of mergePoints) ctx.visited.delete(mp);

    // Find the immediate merge point by walking forward from the then-branch start
    let immediateMerge: string | null = null;
    if (thenOuts.length > 0) {
      let n: string | null = thenOuts[0].toId;
      while (n) {
        if (mergePoints.has(n)) { immediateMerge = n; break; }
        const outs: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(n)?.filter((o) => o.fromPort === 'out') || [];
        n = outs.length > 0 ? outs[0].toId : null;
      }
    }
    if (!immediateMerge && elseOuts.length > 0) {
      let n: string | null = elseOuts[0].toId;
      while (n) {
        if (mergePoints.has(n)) { immediateMerge = n; break; }
        const outs: Array<{ toId: string; fromPort: string }> = ctx.outgoing.get(n)?.filter((o) => o.fromPort === 'out') || [];
        n = outs.length > 0 ? outs[0].toId : null;
      }
    }
    if (immediateMerge) {
      walkNode(immediateMerge, indent, ctx);
    }

    // Also continue from 'out' port if any
    const outOuts = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'out') || [];
    for (const o of outOuts) walkNode(o.toId, indent, ctx);
    return;
  }

  // ===== Normal step =====
  ctx.lines.push('');
  ctx.lines.push(`${indent}// ${step.description || step.type}`);
  ctx.lines.push(...singleStepToCode(step, indent, ctx.functions));

  // Continue to next connected node
  const outs = ctx.outgoing.get(nodeId)?.filter((o) => o.fromPort === 'out') || [];
  for (const o of outs) walkNode(o.toId, indent, ctx);
}

/** Generate Playwright TypeScript code from steps using connection graph */
function stepsToPlaywrightCode(
  steps: Step[],
  tabLabel: string,
  connections: CanvasConnection[] | null,
  functions: SavedFunction[]
): string {
  // If no custom connections, generate auto-linear code
  const conns = connections ?? autoConnections(steps);

  const { stepMap, outgoing, incoming } = buildGraph(steps, conns);
  const ctx: GraphContext = {
    stepMap,
    outgoing,
    incoming,
    visited: new Set(),
    lines: [],
    functions,
  };

  // Find start node
  const startNode = steps.find((s) => s.type === 'start');

  ctx.lines.push(`import { test, expect } from '@playwright/test';`);
  ctx.lines.push('');
  ctx.lines.push(`test('${esc(tabLabel)}', async ({ page }) => {`);

  // Walk from start node
  if (startNode) {
    walkNode(startNode.id, '  ', ctx);
  }

  // Disconnected steps 
  const disconnected = steps.filter((s) => !ctx.visited.has(s.id));
  if (disconnected.length > 0) {
    ctx.lines.push('');
    ctx.lines.push(`  // ──────────────────────────────────────────────────`);
    ctx.lines.push(`  // Disconnected steps (not in main flow)`);
    ctx.lines.push(`  // Connect these to upstream steps to include them.`);
    ctx.lines.push(`  // ──────────────────────────────────────────────────`);
    for (const step of disconnected) {
      ctx.lines.push('');
      ctx.lines.push(`  // (disconnected) ${step.description || step.type}`);
      const codeLines = singleStepToCode(step, '  ', ctx.functions);
      for (const cl of codeLines) {
        ctx.lines.push(`  // ${cl.trimStart()}`);
      }
    }
  }

  ctx.lines.push('});');
  ctx.lines.push('');
  return ctx.lines.join('\n');
}

/* Generate simple linear connections from step order (when no custom connections) */
function autoConnections(steps: Step[]): CanvasConnection[] {
  const conns: CanvasConnection[] = [];
  for (let i = 0; i < steps.length - 1; i++) {
    conns.push({ fromId: steps[i].id, toId: steps[i + 1].id, fromPort: 'out', toPort: 'in' });
  }
  return conns;
}

export default function App(): JSX.Element {
  useIpcListeners();
  const { openTabs, activeTabId, steps, setTabDirty, addLog, savedFunctions, rootFolder, settings, canvasConnections } = useAppStore();
  const activeTab = openTabs.find((t) => t.id === activeTabId);
  const isCodeOnlyTab = activeTab?.kind === 'code';

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      // system
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
      const handler = (e: MediaQueryListEvent) => root.classList.toggle('dark', e.matches);
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, [settings.theme]);

  // View mode: 'visual' = card editor, 'code' = generated playwright code
  const [viewMode, setViewMode] = useState<'visual' | 'code'>('visual');
  const [generatedCode, setGeneratedCode] = useState('');
  const prevViewMode = useRef(viewMode);

  // Generate code when switching to code view or steps change
  useEffect(() => {
    if (viewMode === 'code' && activeTab && activeTab.kind !== 'code') {
      setGeneratedCode(stepsToPlaywrightCode(activeTab.steps, activeTab.label, canvasConnections, savedFunctions));
    }
  }, [viewMode, activeTab?.steps, activeTab?.label, activeTab?.kind, canvasConnections, savedFunctions]);

  // When switching from code view back to visual, trigger auto-layout for a clean presentation
  useEffect(() => {
    if (prevViewMode.current === 'code' && viewMode === 'visual' && activeTab) {
      // Small delay to let the StepCanvas mount
      requestAnimationFrame(() => {
        const store = useAppStore.getState();
        if (store.steps.length > 0) {
          // Check if any steps lack positions; if so, auto-layout
          const needsLayout = store.steps.some((s) => !store.nodePositions[s.id]);
          if (needsLayout) {
            // The StepCanvas useEffect will handle layout on mount
          }
        }
      });
    }
    prevViewMode.current = viewMode;
  }, [viewMode, activeTab]);

  // Reset view mode when switching tabs
  useEffect(() => {
    setViewMode('visual');
  }, [activeTabId]);

  // Ctrl+S save from anywhere
  const validateSteps = useCallback((stepsToValidate: Step[]): string[] => {
    const warnings: string[] = [];
    for (const step of stepsToValidate) {
      switch (step.type) {
        case 'navigate':
          if (!step.url) warnings.push(`Navigate step "${step.description || step.id}" has no URL`);
          break;
        case 'click':
          if (!step.selectors?.length) warnings.push(`Click step "${step.description || step.id}" has no selector`);
          break;
        case 'fill':
          if (!step.selectors?.length) warnings.push(`Fill step "${step.description || step.id}" has no selector`);
          break;
        case 'assertion':
          if (!step.selector && !step.selectors?.length)
            warnings.push(`Assertion step "${step.description || step.id}" has no selector`);
          break;
        case 'functionCall': {
          const fc = step as FunctionCallStep;
          if (!fc.functionRef) warnings.push(`Function call step "${step.description || step.id}" has no function assigned`);
          else if (!savedFunctions.find((f) => f.id === fc.functionRef))
            warnings.push(`Function call step "${step.description || step.id}" references non-existent function`);
          break;
        }
        case 'defineVariable': {
          const dv = step as DefineVariableStep;
          if (!dv.variableName) warnings.push(`Define variable step "${step.description || step.id}" has no variable name`);
          break;
        }
      }
    }
    return warnings;
  }, [savedFunctions]);

  const handleGlobalSave = useCallback(async () => {
    if (!activeTab) return;

    if (activeTab.kind === 'code') {
      // Code tabs save via CodeEditor's own Ctrl+S
      return;
    }

    // For test/function tabs, save steps + canvas layout to disk as JSON
    if (activeTab.kind === 'test' && activeTab.ref) {
      // Validate before saving
      const warnings = validateSteps(activeTab.steps);
      for (const w of warnings) {
        addLog({ id: '', type: 'warning', message: w, timestamp: new Date().toISOString() });
      }
      const store = useAppStore.getState();
      const payload = {
        steps: activeTab.steps,
        nodePositions: store.nodePositions,
        canvasConnections: store.canvasConnections,
      };
      const content = JSON.stringify(payload, null, 2);
      const result = await api.fs.writeFile(activeTab.ref, content);
      if (result.success) {
        setTabDirty(activeTab.id, false);
        addLog({ id: '', type: 'success', message: `Saved: ${activeTab.label}`, timestamp: new Date().toISOString() });
      } else {
        addLog({ id: '', type: 'error', message: `Save failed: ${result.error}`, timestamp: new Date().toISOString() });
      }
    } else if (activeTab.kind === 'function') {
      // Save function as a helper file
      const fn = savedFunctions.find((f) => f.id === activeTab.ref);
      if (fn && rootFolder) {
        const sep = rootFolder.endsWith('/') || rootFolder.endsWith('\\') ? '' : '/';
        const helperPath = `${rootFolder}${sep}helpers`;
        // Ensure helpers directory exists
        await api.fs.createFile(`${helperPath}/.keep`, '');
        const fnFilePath = `${helperPath}/${fn.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.fn.json`;
        const content = JSON.stringify(fn, null, 2);
        const result = await api.fs.writeFile(fnFilePath, content);
        if (result.success) {
          setTabDirty(activeTab.id, false);
          addLog({ id: '', type: 'success', message: `Function saved: ${fnFilePath}`, timestamp: new Date().toISOString() });
        } else {
          addLog({ id: '', type: 'error', message: `Save failed: ${result.error}`, timestamp: new Date().toISOString() });
        }
      } else {
        addLog({ id: '', type: 'warning', message: 'Open a folder first to save functions', timestamp: new Date().toISOString() });
      }
    }
  }, [activeTab, savedFunctions, rootFolder, setTabDirty, addLog, validateSteps]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleGlobalSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleGlobalSave]);

  return (
    <div className="h-screen flex flex-col">
      <Toolbar />

      <div className="flex-1 flex overflow-hidden">
        <ProjectExplorer />

        <div className="flex-1 flex flex-col overflow-hidden">
          <TabBar />

          {/* View toggle bar for test/function tabs */}
          {activeTab && !isCodeOnlyTab && (
            <div className="flex items-center justify-between px-3 py-1.5 border-b bg-secondary/10">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setViewMode('visual')}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                    viewMode === 'visual'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                  )}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Visual
                </button>
                <button
                  onClick={() => setViewMode('code')}
                  className={cn(
                    'flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors',
                    viewMode === 'code'
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                  )}
                >
                  <Code className="w-3.5 h-3.5" />
                  Code
                </button>
              </div>
              <button
                onClick={handleGlobalSave}
                className="flex items-center gap-1 px-2 py-1 rounded text-xs text-muted-foreground hover:text-foreground hover:bg-accent"
                title="Save (Ctrl+S)"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
            </div>
          )}

          {!activeTab && (
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center">
                <LayoutGrid className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">Open a file or start recording</p>
                <p className="text-xs mt-1 opacity-70">
                  Your test steps will appear here as draggable cards
                </p>
              </div>
            </div>
          )}

          {/* Main editor content */}
          {isCodeOnlyTab ? (
            <CodeEditor />
          ) : viewMode === 'code' && activeTab ? (
            <CodeEditor generatedCode={generatedCode} />
          ) : activeTab ? (
            <StepCanvas />
          ) : null}
        </div>

        {/* Properties Panel (visual mode only) */}
        {activeTab && !isCodeOnlyTab && viewMode === 'visual' && <PropertiesPanel />}
      </div>

      <ConsolePanel />

      <SettingsDialog />
      <AssertionBuilder />
      <InsertStepDialog />
      <FunctionManager />
      <FunctionPicker />
    </div>
  );
}
