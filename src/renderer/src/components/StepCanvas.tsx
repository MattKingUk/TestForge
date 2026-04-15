import { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { useAppStore, type SavedFunction, type CanvasConnection } from '../store/app-store';
import { cn } from '../lib/utils';
import {
  MousePointer,
  Type,
  Navigation,
  ChevronDown,
  Keyboard,
  MoveVertical,
  Hand,
  GripHorizontal,
  File,
  MessageSquare,
  Download,
  CheckCircle,
  Zap,
  Clock,
  Trash2,
  Plus,
  Play,
  Copy,
  GitBranch,
  Repeat,
  XCircle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  CornerDownLeft,
  Variable,
  CornerLeftUp,
  Square,
  SkipForward,
  Rewind,
  MoreHorizontal,
  Pencil,
  Camera,
  Video,
} from 'lucide-react';
import type { Step, ConditionalStep, LoopStep, EndLoopStep, ScreenRecordStep } from '../../../shared/types/steps';

const api = window.testForgeApi;

// ===== Constants =====
const NODE_WIDTH = 220;
const NODE_HEADER_HEIGHT = 36;
const NODE_BODY_MIN_HEIGHT = 40;
const NODE_SPACING_X = 280;
const NODE_SPACING_Y = 120;
const PORT_RADIUS = 6;
const CANVAS_PADDING = 60;
const START_RADIUS = 32;

// ===== Icon / color maps (reused from StepCards) =====
const stepIcons: Record<string, React.ComponentType<{ className?: string }>> = {
  navigate: Navigation, click: MousePointer, fill: Type, select: ChevronDown,
  keypress: Keyboard, scroll: MoveVertical, hover: Hand, dragAndDrop: GripHorizontal,
  fileUpload: File, dialog: MessageSquare, download: Download, assertion: CheckCircle,
  functionCall: Zap, wait: Clock, conditional: GitBranch, loop: Repeat,
  endLoop: CornerLeftUp, defineVariable: Variable, returnValue: CornerDownLeft,
  start: Play, screenshot: Camera, screenRecord: Video, endScreenRecord: Square,
};

const stepColors: Record<string, { bg: string; border: string; icon: string; header: string; accent: string }> = {
  navigate:     { bg: '#eff6ff', border: '#93c5fd', icon: '#3b82f6', header: '#dbeafe', accent: '#3b82f6' },
  click:        { bg: '#fff7ed', border: '#fdba74', icon: '#f97316', header: '#ffedd5', accent: '#f97316' },
  fill:         { bg: '#faf5ff', border: '#d8b4fe', icon: '#a855f7', header: '#f3e8ff', accent: '#a855f7' },
  select:       { bg: '#faf5ff', border: '#d8b4fe', icon: '#a855f7', header: '#f3e8ff', accent: '#a855f7' },
  keypress:     { bg: '#fefce8', border: '#fde047', icon: '#eab308', header: '#fef9c3', accent: '#eab308' },
  assertion:    { bg: '#f0fdf4', border: '#86efac', icon: '#22c55e', header: '#dcfce7', accent: '#22c55e' },
  functionCall: { bg: '#ecfeff', border: '#67e8f9', icon: '#06b6d4', header: '#cffafe', accent: '#06b6d4' },
  wait:         { bg: '#f9fafb', border: '#d1d5db', icon: '#6b7280', header: '#f3f4f6', accent: '#6b7280' },
  conditional:  { bg: '#fffbeb', border: '#fbbf24', icon: '#f59e0b', header: '#fef3c7', accent: '#f59e0b' },
  loop:         { bg: '#fff1f2', border: '#fda4af', icon: '#f43f5e', header: '#ffe4e6', accent: '#f43f5e' },
  endLoop:      { bg: '#fff1f2', border: '#fda4af', icon: '#f43f5e', header: '#ffe4e6', accent: '#f43f5e' },
  defineVariable: { bg: '#f0f9ff', border: '#7dd3fc', icon: '#0284c7', header: '#e0f2fe', accent: '#0284c7' },
  returnValue:  { bg: '#fefce8', border: '#fde047', icon: '#ca8a04', header: '#fef9c3', accent: '#ca8a04' },
  start:        { bg: '#f0fdf4', border: '#4ade80', icon: '#16a34a', header: '#dcfce7', accent: '#16a34a' },
  screenshot:    { bg: '#fdf4ff', border: '#e879f9', icon: '#c026d3', header: '#fae8ff', accent: '#c026d3' },
  screenRecord:  { bg: '#fdf2f8', border: '#f472b6', icon: '#db2777', header: '#fce7f3', accent: '#db2777' },
  endScreenRecord: { bg: '#fdf2f8', border: '#f472b6', icon: '#db2777', header: '#fce7f3', accent: '#db2777' },
  default:      { bg: '#f9fafb', border: '#d1d5db', icon: '#6b7280', header: '#f3f4f6', accent: '#6b7280' },
};

const stepColorsDark: Record<string, { bg: string; border: string; icon: string; header: string; accent: string }> = {
  navigate:     { bg: '#172554', border: '#1d4ed8', icon: '#60a5fa', header: '#1e3a5f', accent: '#3b82f6' },
  click:        { bg: '#431407', border: '#c2410c', icon: '#fb923c', header: '#4a2010', accent: '#f97316' },
  fill:         { bg: '#3b0764', border: '#7e22ce', icon: '#c084fc', header: '#4a1080', accent: '#a855f7' },
  select:       { bg: '#3b0764', border: '#7e22ce', icon: '#c084fc', header: '#4a1080', accent: '#a855f7' },
  keypress:     { bg: '#422006', border: '#a16207', icon: '#facc15', header: '#4a3010', accent: '#eab308' },
  assertion:    { bg: '#052e16', border: '#15803d', icon: '#4ade80', header: '#0a3a20', accent: '#22c55e' },
  functionCall: { bg: '#083344', border: '#0e7490', icon: '#22d3ee', header: '#0c4050', accent: '#06b6d4' },
  wait:         { bg: '#1f2937', border: '#4b5563', icon: '#9ca3af', header: '#283040', accent: '#6b7280' },
  conditional:  { bg: '#451a03', border: '#b45309', icon: '#fbbf24', header: '#4a2810', accent: '#f59e0b' },
  loop:         { bg: '#4c0519', border: '#be123c', icon: '#fb7185', header: '#5a1020', accent: '#f43f5e' },
  endLoop:      { bg: '#4c0519', border: '#be123c', icon: '#fb7185', header: '#5a1020', accent: '#f43f5e' },
  defineVariable: { bg: '#0c4a6e', border: '#0369a1', icon: '#38bdf8', header: '#0a5080', accent: '#0284c7' },
  returnValue:  { bg: '#422006', border: '#a16207', icon: '#facc15', header: '#4a3010', accent: '#ca8a04' },
  start:        { bg: '#052e16', border: '#15803d', icon: '#4ade80', header: '#0a3a20', accent: '#16a34a' },
  screenshot:    { bg: '#4a044e', border: '#a21caf', icon: '#e879f9', header: '#5a1060', accent: '#c026d3' },
  screenRecord:  { bg: '#500724', border: '#be185d', icon: '#f472b6', header: '#5a1030', accent: '#db2777' },
  endScreenRecord: { bg: '#500724', border: '#be185d', icon: '#f472b6', header: '#5a1030', accent: '#db2777' },
  default:      { bg: '#1f2937', border: '#4b5563', icon: '#9ca3af', header: '#283040', accent: '#6b7280' },
};

function getNodeColors(type: string, isDark: boolean) {
  const map = isDark ? stepColorsDark : stepColors;
  return map[type] || map.default;
}

// ===== Connection types =====
type Connection = CanvasConnection;

// ===== Helper: compute auto-layout positions using connection graph =====
function autoLayout(
  steps: Step[],
  connections?: Connection[]
): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};

  // If no connections, fall back to simple vertical list
  if (!connections || connections.length === 0) {
    let y = CANVAS_PADDING;
    for (const step of steps) {
      positions[step.id] = { x: CANVAS_PADDING + 100, y };
      y += NODE_SPACING_Y;
    }
    return positions;
  }

  // Build adjacency maps
  const outgoing = new Map<string, Connection[]>();
  const incoming = new Map<string, Connection[]>();
  const stepMap = new Map<string, Step>();
  for (const s of steps) stepMap.set(s.id, s);
  for (const c of connections) {
    if (!outgoing.has(c.fromId)) outgoing.set(c.fromId, []);
    outgoing.get(c.fromId)!.push(c);
    if (!incoming.has(c.toId)) incoming.set(c.toId, []);
    incoming.get(c.toId)!.push(c);
  }

  // Find root nodes (no incoming connections)
  const allIds = new Set(steps.map((s) => s.id));
  const roots: string[] = [];
  for (const id of allIds) {
    if (!incoming.has(id) || incoming.get(id)!.length === 0) {
      roots.push(id);
    }
  }
  // If no roots found, use first step
  if (roots.length === 0 && steps.length > 0) roots.push(steps[0].id);

  const visited = new Set<string>();
  const centerX = CANVAS_PADDING + 100;

  // Lay out a chain of nodes starting from startId at (x, y), returns next y
  function layoutChain(startId: string, x: number, y: number): number {
    let currentId: string | null = startId;
    let curY = y;

    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      positions[currentId] = { x, y: curY };

      // Check if this is a conditional node with then/else branches
      const outs: Connection[] = outgoing.get(currentId) || [];
      const thenConn = outs.find((c: Connection) => c.fromPort === 'then');
      const elseConn = outs.find((c: Connection) => c.fromPort === 'else');

      if (thenConn || elseConn) {
        // Conditional branching
        const branchY = curY + NODE_SPACING_Y;
        let thenEndY = branchY;
        let elseEndY = branchY;

        if (thenConn && !visited.has(thenConn.toId)) {
          thenEndY = layoutChain(thenConn.toId, x - NODE_SPACING_X / 2, branchY);
        }
        if (elseConn && !visited.has(elseConn.toId)) {
          elseEndY = layoutChain(elseConn.toId, x + NODE_SPACING_X / 2, branchY);
        }

        // Find merge point 
        curY = Math.max(thenEndY, elseEndY);
        const outConn: Connection | undefined = outs.find((c: Connection) => c.fromPort === 'out');
        if (outConn && !visited.has(outConn.toId)) {
          currentId = outConn.toId;
        } else {
          currentId = null;
        }
        continue;
      }

      // Normal sequential 
      curY += NODE_SPACING_Y;
      const nextConn = outs.find((c: Connection) => c.fromPort === 'out');
      currentId = nextConn && !visited.has(nextConn.toId) ? nextConn.toId : null;
    }

    return curY;
  }

  // Layout each root chain
  let rootX = centerX;
  for (const rootId of roots) {
    if (!visited.has(rootId)) {
      layoutChain(rootId, rootX, CANVAS_PADDING);
      rootX += NODE_SPACING_X * 2;
    }
  }

  // Place any unvisited nodes (disconnected) below
  let disconnectedY = CANVAS_PADDING;
  for (const v of Object.values(positions)) {
    disconnectedY = Math.max(disconnectedY, v.y + NODE_SPACING_Y);
  }
  for (const step of steps) {
    if (!visited.has(step.id)) {
      positions[step.id] = { x: centerX, y: disconnectedY };
      disconnectedY += NODE_SPACING_Y;
    }
  }

  return positions;
}

// ===== Helper: compute connections from step list =====
function computeConnections(steps: Step[]): Connection[] {
  const conns: Connection[] = [];
  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];

    // Sequential connection to next step
    if (i < steps.length - 1 && step.type !== 'conditional') {
      conns.push({ fromId: step.id, toId: steps[i + 1].id, fromPort: 'out', toPort: 'in' });
    }

    // Conditional: then/else branches
    if (step.type === 'conditional') {
      const cond = step as ConditionalStep;
      if (cond.thenSteps.length > 0) {
        conns.push({ fromId: step.id, toId: cond.thenSteps[0].id, fromPort: 'then', toPort: 'in' });
        // Chain then-steps
        for (let j = 0; j < cond.thenSteps.length - 1; j++) {
          conns.push({ fromId: cond.thenSteps[j].id, toId: cond.thenSteps[j + 1].id, fromPort: 'out', toPort: 'in' });
        }
        // Last then-step connects to next top-level step
        if (i < steps.length - 1) {
          conns.push({ fromId: cond.thenSteps[cond.thenSteps.length - 1].id, toId: steps[i + 1].id, fromPort: 'out', toPort: 'in' });
        }
      } else if (i < steps.length - 1) {
        conns.push({ fromId: step.id, toId: steps[i + 1].id, fromPort: 'then', toPort: 'in' });
      }

      const elseSteps = cond.elseSteps || [];
      if (elseSteps.length > 0) {
        conns.push({ fromId: step.id, toId: elseSteps[0].id, fromPort: 'else', toPort: 'in' });
        for (let j = 0; j < elseSteps.length - 1; j++) {
          conns.push({ fromId: elseSteps[j].id, toId: elseSteps[j + 1].id, fromPort: 'out', toPort: 'in' });
        }
        if (i < steps.length - 1) {
          conns.push({ fromId: elseSteps[elseSteps.length - 1].id, toId: steps[i + 1].id, fromPort: 'out', toPort: 'in' });
        }
      } else if (i < steps.length - 1) {
        conns.push({ fromId: step.id, toId: steps[i + 1].id, fromPort: 'else', toPort: 'in' });
      }
    }

    // Loop: body steps
    if (step.type === 'loop') {
      const loop = step as LoopStep;
      if (loop.steps.length > 0) {
        conns.push({ fromId: step.id, toId: loop.steps[0].id, fromPort: 'out', toPort: 'in' });
        for (let j = 0; j < loop.steps.length - 1; j++) {
          conns.push({ fromId: loop.steps[j].id, toId: loop.steps[j + 1].id, fromPort: 'out', toPort: 'in' });
        }
        // Loop-back connection from last body step to loop node
        conns.push({ fromId: loop.steps[loop.steps.length - 1].id, toId: step.id, fromPort: 'out', toPort: 'in' });
      }
      // After loop, connect to next step
      if (i < steps.length - 1) {
        conns.push({ fromId: step.id, toId: steps[i + 1].id, fromPort: 'loop-body', toPort: 'in' });
      }
    }
  }
  return conns;
}

// ===== Get all steps flattened (for rendering) =====
function getAllSteps(steps: Step[]): Step[] {
  const all: Step[] = [];
  for (const step of steps) {
    all.push(step);
    if (step.type === 'conditional') {
      const cond = step as ConditionalStep;
      all.push(...cond.thenSteps);
      if (cond.elseSteps) all.push(...cond.elseSteps);
    }
    if (step.type === 'loop') {
      const loop = step as LoopStep;
      all.push(...loop.steps);
    }
  }
  return all;
}

// ===== Port position helpers =====
function getInputPortPos(pos: { x: number; y: number }, stepType?: string): { x: number; y: number } {
  if (stepType === 'start') return { x: pos.x + START_RADIUS, y: pos.y };
  return { x: pos.x + NODE_WIDTH / 2, y: pos.y };
}

/* Compute extra height for a step (e.g. function params) */
function getStepExtraHeight(step: Step, savedFunctions: SavedFunction[]): number {
  if (step.type === 'functionCall') {
    const fn = savedFunctions.find((f) => f.id === (step as any).functionRef);
    if (fn && fn.parameters.length > 0) return fn.parameters.length * 14 + 4;
  }
  return 0;
}

function getOutputPortPos(pos: { x: number; y: number }, port: 'out' | 'then' | 'else' | 'loop-body', stepType: string, extraHeight = 0): { x: number; y: number } {
  if (stepType === 'start') {
    return { x: pos.x + START_RADIUS, y: pos.y + START_RADIUS * 2 };
  }
  const nodeHeight = (stepType === 'conditional' ? NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT + 24 : NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT) + extraHeight;
  if (port === 'then') {
    return { x: pos.x + NODE_WIDTH * 0.3, y: pos.y + nodeHeight };
  }
  if (port === 'else') {
    return { x: pos.x + NODE_WIDTH * 0.7, y: pos.y + nodeHeight };
  }
  if (port === 'loop-body') {
    return { x: pos.x + NODE_WIDTH * 0.7, y: pos.y + nodeHeight };
  }
  return { x: pos.x + NODE_WIDTH / 2, y: pos.y + nodeHeight };
}

// ===== Step description helper =====
function getStepLabel(step: Step, savedFunctions: SavedFunction[]): string {
  if (step.description) return step.description;
  switch (step.type) {
    case 'navigate': return `Go to ${step.url}`;
    case 'click': return `Click${step.button === 'right' ? ' (right)' : ''}`;
    case 'fill': return `Type "${(step.value || '').substring(0, 25)}"`;
    case 'select': return `Select "${step.selectedText || step.value}"`;
    case 'keypress': return `Press ${step.modifiers?.length ? step.modifiers.join('+') + '+' : ''}${step.key}`;
    case 'assertion': return `Assert: ${step.assertionType}`;
    case 'functionCall': {
      const fn = savedFunctions.find((f) => f.id === step.functionRef);
      return `Run: ${fn?.name || step.functionRef}`;
    }
    case 'wait': return `Wait ${step.timeout || 0}ms`;
    case 'conditional': return 'If / Else';
    case 'loop': return step.loopType === 'count' ? `Repeat ${step.count || 0}×` : 'Loop while…';
    case 'endLoop': return 'End Loop';
    case 'defineVariable': return `Set ${step.variableName || 'var'}`;
    case 'returnValue': return `Return ${step.expression || '...'}`;
    case 'screenshot': return step.fullPage ? 'Screenshot (full page)' : 'Screenshot';
    case 'screenRecord': return 'Screen Record';
    case 'endScreenRecord': return 'End Recording';
    default: return step.type;
  }
}

// ===== SVG Connection Line =====
function ConnectionLine({
  from,
  to,
  label,
  color,
  onContextMenu,
  onGrab,
}: {
  from: { x: number; y: number };
  to: { x: number; y: number };
  label?: string;
  color: string;
  onContextMenu?: (e: React.MouseEvent) => void;
  onGrab?: (e: React.MouseEvent) => void;
}): JSX.Element {
  const midY = (from.y + to.y) / 2;
  const d = `M ${from.x} ${from.y} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y}`;
  return (
    <g>
      {/* Invisible wider hit area for click-to-grab and right-click deletion */}
      {(onContextMenu || onGrab) && (
        <path
          d={d} fill="none" stroke="transparent" strokeWidth={14}
          className="cursor-pointer"
          onContextMenu={(e) => { if (onContextMenu) { e.preventDefault(); e.stopPropagation(); onContextMenu(e); } }}
          onMouseDown={(e) => { if (e.button === 0 && onGrab) { e.stopPropagation(); e.preventDefault(); onGrab(e); } }}
        />
      )}
      <path d={d} fill="none" stroke={color} strokeWidth={2} strokeOpacity={0.5} />
      {/* Arrow head */}
      <circle cx={to.x} cy={to.y} r={3} fill={color} fillOpacity={0.7} />
      {label && (
        <text
          x={(from.x + to.x) / 2 + 8}
          y={midY - 4}
          className="select-none pointer-events-none"
          fill={color}
          fontSize={10}
          fontWeight="bold"
        >
          {label}
        </text>
      )}
    </g>
  );
}

// ===== Canvas Node =====
function CanvasNode({
  step,
  pos,
  isSelected,
  isMultiSelected,
  isReplaying,
  hasError,
  isDark,
  savedFunctions,
  onSelect,
  onDoubleClick,
  onReplaySingle,
  onNodeContextMenu,
  onDragStart,
  onPortMouseDown,
  onPortMouseUp,
  isDraggingWire,
}: {
  step: Step;
  pos: { x: number; y: number };
  isSelected: boolean;
  isMultiSelected: boolean;
  isReplaying: boolean;
  hasError: boolean;
  isDark: boolean;
  savedFunctions: SavedFunction[];
  onSelect: (e: React.MouseEvent) => void;
  onDoubleClick: (e: React.MouseEvent) => void;
  onReplaySingle: () => void;
  onNodeContextMenu: (e: React.MouseEvent) => void;
  onDragStart: (e: React.MouseEvent) => void;
  onPortMouseDown: (portType: 'in' | 'out' | 'then' | 'else' | 'loop-body', e: React.MouseEvent) => void;
  onPortMouseUp: (portType: 'in', e: React.MouseEvent) => void;
  isDraggingWire: boolean;
}): JSX.Element {
  const colors = getNodeColors(step.type, isDark);
  const Icon = stepIcons[step.type] || MousePointer;
  const label = getStepLabel(step, savedFunctions);
  const isConditional = step.type === 'conditional';

  // For functionCall steps, build parameter display lines
  let fnParamLines: string[] = [];
  if (step.type === 'functionCall') {
    const fn = savedFunctions.find((f) => f.id === (step as any).functionRef);
    if (fn && fn.parameters.length > 0) {
      fnParamLines = fn.parameters.map((p) => {
        const val = (step as any).parameters?.[p.name];
        return `${p.name}: ${val !== undefined && val !== '' ? String(val) : p.default ?? '…'}`;
      });
    }
  }

  const baseHeight = isConditional
    ? NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT + 24
    : NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT;
  // Expand height for function params
  const nodeHeight = baseHeight + (fnParamLines.length > 0 ? fnParamLines.length * 14 + 4 : 0);

  // Extra info line
  let detailLine = '';
  if (step.type === 'click' && step.selectors?.[0]) detailLine = step.selectors[0].value;
  else if (step.type === 'fill' && step.selectors?.[0]) detailLine = step.selectors[0].value;
  else if (step.type === 'navigate') detailLine = step.url;
  else if (step.type === 'assertion' && (step.selector || step.selectors?.[0])) {
    detailLine = (step.selector || step.selectors?.[0])?.value || '';
  }
  else if (step.type === 'conditional') {
    const cond = (step as ConditionalStep).condition;
    detailLine = cond.type === 'elementVisible' && cond.selector
      ? cond.selector.value
      : cond.expression || '';
  }

  // ===== Start node: render as a compact circle =====
  if (step.type === 'start') {
    const cx = START_RADIUS;
    const cy = START_RADIUS;
    return (
      <g
        transform={`translate(${pos.x}, ${pos.y})`}
        onClick={(e) => { e.stopPropagation(); onSelect(e); }}
        onMouseDown={onDragStart}
        onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onNodeContextMenu(e); }}
        className="cursor-grab active:cursor-grabbing"
      >
        {/* Selection ring */}
        {isSelected && (
          <circle cx={cx} cy={cy} r={START_RADIUS + 4} fill="none"
            stroke={isDark ? '#818cf8' : '#6366f1'} strokeWidth={2} opacity={0.7} />
        )}
        {/* Circle body */}
        <circle cx={cx} cy={cy} r={START_RADIUS}
          fill={isDark ? '#166534' : '#bbf7d0'}
          stroke={isDark ? '#22c55e' : '#16a34a'} strokeWidth={2} />
        {/* Play icon */}
        <foreignObject x={cx - 10} y={cy - 10} width={20} height={20}>
          <div style={{ color: isDark ? '#4ade80' : '#15803d' }} className="flex items-center justify-center w-full h-full">
            <Icon className="w-5 h-5" />
          </div>
        </foreignObject>
        {/* Label below circle */}
        <text x={cx} y={cy + START_RADIUS + 14} textAnchor="middle" fill={isDark ? '#9ca3af' : '#6b7280'} fontSize={10} fontWeight="bold" className="select-none uppercase">
          Start
        </text>
        {/* Output port (bottom center) */}
        <circle cx={cx} cy={START_RADIUS * 2} r={PORT_RADIUS} fill={colors.accent} stroke={isDark ? '#1f2937' : 'white'} strokeWidth={2} className="pointer-events-none" />
        <circle cx={cx} cy={START_RADIUS * 2} r={PORT_RADIUS * 2.5} fill="transparent"
          className="cursor-crosshair"
          onMouseDown={(e) => { e.stopPropagation(); onPortMouseDown('out', e); }}
        />
      </g>
    );
  }

  return (
    <g
      transform={`translate(${pos.x}, ${pos.y})`}
      onClick={(e) => { e.stopPropagation(); onSelect(e); }}
      onDoubleClick={(e) => { e.stopPropagation(); onDoubleClick(e); }}
      onMouseDown={onDragStart}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onNodeContextMenu(e); }}
      className="cursor-grab active:cursor-grabbing"
    >
      {/* Glow effects */}
      {isReplaying && (
        <rect
          x={-4} y={-4}
          width={NODE_WIDTH + 8} height={nodeHeight + 8}
          rx={10} fill="none" stroke="#3b82f6" strokeWidth={3}
          opacity={0.8}
        >
          <animate attributeName="opacity" values="0.4;1;0.4" dur="1.2s" repeatCount="indefinite" />
        </rect>
      )}
      {hasError && !isReplaying && (
        <rect
          x={-4} y={-4}
          width={NODE_WIDTH + 8} height={nodeHeight + 8}
          rx={10} fill="none" stroke="#ef4444" strokeWidth={3}
          opacity={0.8}
        />
      )}
      {isSelected && !isReplaying && !hasError && (
        <rect
          x={-3} y={-3}
          width={NODE_WIDTH + 6} height={nodeHeight + 6}
          rx={10} fill="none" stroke={isDark ? '#818cf8' : '#6366f1'} strokeWidth={2}
          opacity={0.7}
        />
      )}
      {isMultiSelected && !isSelected && !isReplaying && !hasError && (
        <rect
          x={-3} y={-3}
          width={NODE_WIDTH + 6} height={nodeHeight + 6}
          rx={10} fill="none" stroke={isDark ? '#818cf8' : '#6366f1'} strokeWidth={1.5}
          strokeDasharray="4 3" opacity={0.5}
        />
      )}

      {/* Node body */}
      <rect
        width={NODE_WIDTH} height={nodeHeight}
        rx={8} fill={colors.bg} stroke={hasError ? '#ef4444' : colors.border} strokeWidth={1.5}
      />

      {/* Header bar */}
      <rect
        width={NODE_WIDTH} height={NODE_HEADER_HEIGHT}
        rx={8} fill={colors.header}
      />
      {/* Square off bottom corners of header */}
      <rect
        y={NODE_HEADER_HEIGHT - 8} width={NODE_WIDTH} height={8}
        fill={colors.header}
      />

      {/* Type icon */}
      <foreignObject x={8} y={(NODE_HEADER_HEIGHT - 16) / 2} width={16} height={16}>
        <div style={{ color: colors.icon }}><Icon className="w-4 h-4" /></div>
      </foreignObject>

      {/* Type label */}
      <text
        x={30} y={NODE_HEADER_HEIGHT / 2 + 1}
        dominantBaseline="middle"
        fill={colors.icon} fontSize={11} fontWeight="bold"
        className="uppercase select-none"
      >
        {step.type === 'functionCall' ? 'FUNCTION' : step.type.toUpperCase()}
      </text>

      {/* Replay button (shown on hover via CSS) */}
      <g className="canvas-node-actions" opacity={0}>
        <g onClick={(e) => { e.stopPropagation(); onReplaySingle(); }} className="cursor-pointer">
          <rect x={NODE_WIDTH - 24} y={6} width={22} height={22} rx={4} fill={isDark ? '#1e3a5f' : '#dbeafe'} />
          <text x={NODE_WIDTH - 13} y={20} textAnchor="middle" fill="#3b82f6" fontSize={11}>▶</text>
        </g>
      </g>

      {/* Description */}
      <foreignObject x={8} y={NODE_HEADER_HEIGHT + 4} width={NODE_WIDTH - 16} height={20}>
        <div className="text-xs font-medium truncate select-none" style={{ color: isDark ? '#e5e7eb' : '#1f2937' }}>
          {label}
        </div>
      </foreignObject>

      {/* Detail line */}
      {detailLine && (
        <foreignObject x={8} y={NODE_HEADER_HEIGHT + 22} width={NODE_WIDTH - 16} height={16}>
          <div className="text-[10px] font-mono truncate select-none" style={{ color: isDark ? '#9ca3af' : '#6b7280' }}>
            {detailLine}
          </div>
        </foreignObject>
      )}

      {/* Function parameters */}
      {fnParamLines.length > 0 && (
        <foreignObject x={8} y={baseHeight - 4} width={NODE_WIDTH - 16} height={fnParamLines.length * 14 + 4}>
          <div className="select-none" style={{ color: isDark ? '#9ca3af' : '#6b7280' }}>
            {fnParamLines.map((line, i) => (
              <div key={i} className="text-[9px] font-mono truncate leading-[14px]">{line}</div>
            ))}
          </div>
        </foreignObject>
      )}

      {/* Disabled overlay */}
      {step.disabled && (
        <g className="pointer-events-none">
          <rect width={NODE_WIDTH} height={nodeHeight} rx={8} fill={isDark ? '#000000' : '#ffffff'} fillOpacity={0.5} />
          <text x={NODE_WIDTH / 2} y={nodeHeight / 2} textAnchor="middle" dominantBaseline="middle"
            fill={isDark ? '#6b7280' : '#9ca3af'} fontSize={11} fontWeight="bold" className="select-none">
            DISABLED
          </text>
        </g>
      )}

      {/* Input port (top center) */}
      {(
        <>
          <circle cx={NODE_WIDTH / 2} cy={0} r={PORT_RADIUS} fill={isDraggingWire ? '#60a5fa' : colors.accent} stroke={isDark ? '#1f2937' : 'white'} strokeWidth={2} className="pointer-events-none" />
          <circle cx={NODE_WIDTH / 2} cy={0} r={PORT_RADIUS * 2.5} fill="transparent"
            className="cursor-crosshair"
            onMouseDown={(e) => { e.stopPropagation(); onPortMouseDown('in', e); }}
            onMouseUp={(e) => { e.stopPropagation(); onPortMouseUp('in', e); }}
          />
        </>
      )}

      {/* Output port(s) */}
      {isConditional ? (
        <>
          {/* Then port */}
          <circle cx={NODE_WIDTH * 0.3} cy={nodeHeight} r={PORT_RADIUS} fill="#22c55e" stroke={isDark ? '#1f2937' : 'white'} strokeWidth={2} className="pointer-events-none" />
          <circle cx={NODE_WIDTH * 0.3} cy={nodeHeight} r={PORT_RADIUS * 2.5} fill="transparent"
            className="cursor-crosshair"
            onMouseDown={(e) => { e.stopPropagation(); onPortMouseDown('then', e); }}
          />
          <text x={NODE_WIDTH * 0.3} y={nodeHeight + 16} textAnchor="middle" fill="#22c55e" fontSize={9} fontWeight="bold">
            THEN
          </text>
          {/* Else port */}
          <circle cx={NODE_WIDTH * 0.7} cy={nodeHeight} r={PORT_RADIUS} fill="#ef4444" stroke={isDark ? '#1f2937' : 'white'} strokeWidth={2} className="pointer-events-none" />
          <circle cx={NODE_WIDTH * 0.7} cy={nodeHeight} r={PORT_RADIUS * 2.5} fill="transparent"
            className="cursor-crosshair"
            onMouseDown={(e) => { e.stopPropagation(); onPortMouseDown('else', e); }}
          />
          <text x={NODE_WIDTH * 0.7} y={nodeHeight + 16} textAnchor="middle" fill="#ef4444" fontSize={9} fontWeight="bold">
            ELSE
          </text>
        </>
      ) : (
        <>
          <circle cx={NODE_WIDTH / 2} cy={nodeHeight} r={PORT_RADIUS} fill={colors.accent} stroke={isDark ? '#1f2937' : 'white'} strokeWidth={2} className="pointer-events-none" />
          <circle cx={NODE_WIDTH / 2} cy={nodeHeight} r={PORT_RADIUS * 2.5} fill="transparent"
            className="cursor-crosshair"
            onMouseDown={(e) => { e.stopPropagation(); onPortMouseDown('out', e); }}
          />
        </>
      )}
    </g>
  );
}

// ===== Main StepCanvas Component =====
export function StepCanvas(): JSX.Element {
  const {
    steps,
    selectedStepId,
    setSelectedStepId,
    selectedStepIds,
    setSelectedStepIds,
    toggleSelectedStepId,
    replayingIndex,
    removeStep,
    moveStep,
    addStep,
    updateStep,
    addLog,
    setShowInsertStep,
    setInsertStepIndex,
    setEditingStepId,
    setInsertAfterStepId,
    savedFunctions,
    nodePositions,
    setNodePosition,
    setNodePositions,
    errorStepIds,
    clearErrorSteps,
    settings,
    canvasConnections,
    setCanvasConnections,
    activeTabId,
  } = useAppStore();

  const svgRef = useRef<SVGSVGElement>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });
  const [draggingNode, setDraggingNode] = useState<string | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  // For multi-select drag: store initial positions of all selected nodes
  const dragGroupOffsets = useRef<Record<string, { dx: number; dy: number }>>({});

  // Wire-dragging state for interactive connections
  const [draggingWire, setDraggingWire] = useState<{
    fromId: string;
    fromPort: 'out' | 'then' | 'else' | 'loop-body';
    startPos: { x: number; y: number };
    mousePos: { x: number; y: number };
  } | null>(null);

  // Right-click context menu state
  const [contextMenu, setContextMenu] = useState<{
    screenX: number;
    screenY: number;
    canvasX: number;
    canvasY: number;
  } | null>(null);

  // Right-click context menu on nodes
  const [nodeContextMenu, setNodeContextMenu] = useState<{
    screenX: number;
    screenY: number;
    stepId: string;
  } | null>(null);

  // Drag-select rectangle (right-click drag on canvas bg)
  const [dragSelect, setDragSelect] = useState<{
    startX: number; startY: number;
    currentX: number; currentY: number;
    active: boolean;
  } | null>(null);
  // Track if a drag-select just finished (to suppress context menu after drag)
  const justDragSelectedRef = useRef(false);

  const isDark = useMemo(() => {
    if (settings.theme === 'dark') return true;
    if (settings.theme === 'light') return false;
    return document.documentElement.classList.contains('dark');
  }, [settings.theme]);

  // Ensure a Start node exists whenever there are steps (or even when empty)
  useEffect(() => {
    const hasStart = steps.some((s) => s.type === 'start');
    if (!hasStart) {
      const ts = new Date().toISOString();
      const startStep = {
        id: `start-${Date.now()}`,
        type: 'start' as const,
        timestamp: ts,
        description: 'Start',
        createdBy: 'user' as const,
      } as Step;
      addStep(startStep);
      // Position at origin
      setNodePosition(startStep.id, CANVAS_PADDING + 100, CANVAS_PADDING);
    }
  }, [activeTabId]);

  // Auto-layout when steps change and no saved positions exist
  useEffect(() => {
    const allSteps = getAllSteps(steps);
    const needsLayout = allSteps.some((s) => !nodePositions[s.id]);
    if (needsLayout && steps.length > 0) {
      const conns = canvasConnections ?? computeConnections(steps);
      const layout = autoLayout(steps, conns);
      // Merge with existing positions (preserve user-dragged)
      const merged = { ...layout };
      for (const id of Object.keys(nodePositions)) {
        if (allSteps.some((s) => s.id === id)) {
          merged[id] = nodePositions[id];
        }
      }
      setNodePositions(merged);
    }
  }, [steps]);

  // Auto-disable steps with no incoming connection (except start nodes)
  // and auto-enable steps that gain an incoming connection
  useEffect(() => {
    const conns = canvasConnections ?? computeConnections(steps);
    const hasIncoming = new Set<string>();
    for (const c of conns) hasIncoming.add(c.toId);

    for (const step of steps) {
      if (step.type === 'start') continue; // Start is never disabled by this rule
      const connected = hasIncoming.has(step.id);
      if (!connected && !step.disabled) {
        updateStep(step.id, { disabled: true });
      } else if (connected && step.disabled) {
        updateStep(step.id, { disabled: false });
      }
    }
  }, [canvasConnections, steps.length]);

  // Restore per-tab pan/zoom when active tab changes; save current to old tab first
  const prevTabRef = useRef(activeTabId);
  const isRestoringPanZoom = useRef(false);
  useEffect(() => {
    if (activeTabId !== prevTabRef.current) {
      // Save current pan/zoom to the OLD tab before switching
      if (prevTabRef.current) {
        const oldId = prevTabRef.current;
        useAppStore.setState((state) => ({
          openTabs: state.openTabs.map((t) =>
            t.id === oldId ? { ...t, canvasPan: pan, canvasZoom: zoom } : t
          ),
        }));
      }
      // Restore from new tab
      isRestoringPanZoom.current = true;
      if (activeTabId) {
        const tab = useAppStore.getState().openTabs.find((t) => t.id === activeTabId);
        setPan(tab?.canvasPan || { x: 0, y: 0 });
        setZoom(tab?.canvasZoom || 1);
      }
      prevTabRef.current = activeTabId;
    }
  }, [activeTabId]);

  // Save pan/zoom to current tab whenever they change (skip right after restore)
  useEffect(() => {
    if (isRestoringPanZoom.current) {
      isRestoringPanZoom.current = false;
      return;
    }
    const tabId = useAppStore.getState().activeTabId;
    if (!tabId) return;
    useAppStore.setState((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.id === tabId ? { ...t, canvasPan: pan, canvasZoom: zoom } : t
      ),
    }));
  }, [pan, zoom]);

  // All steps flattened for rendering
  const allSteps = useMemo(() => getAllSteps(steps), [steps]);
  const connections = useMemo(() => {
    if (canvasConnections !== null) {
      // Use custom connections, filter out stale references
      const validIds = new Set(allSteps.map((s) => s.id));
      return canvasConnections.filter((c) => validIds.has(c.fromId) && validIds.has(c.toId));
    }
    return computeConnections(steps);
  }, [steps, canvasConnections, allSteps]);

  // Clean up stale canvas connections when steps change
  useEffect(() => {
    if (canvasConnections !== null) {
      const validIds = new Set(getAllSteps(steps).map((s) => s.id));
      const filtered = canvasConnections.filter((c) => validIds.has(c.fromId) && validIds.has(c.toId));
      if (filtered.length !== canvasConnections.length) {
        setCanvasConnections(filtered.length > 0 ? filtered : null);
      }
    }
  }, [steps]);

  // ===== Keyboard shortcuts (Delete, Ctrl+Z) =====
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent): void => {
      // Ignore when typing in inputs
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.target as HTMLElement).isContentEditable) return;

      // Ctrl+Z = undo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        useAppStore.getState().undo();
        return;
      }

      // Delete / Backspace = delete selected nodes
      if (e.key === 'Delete' || e.key === 'Backspace') {
        const state = useAppStore.getState();
        const idsToDelete = state.selectedStepIds.filter(
          (id) => !state.steps.find((s) => s.id === id && s.type === 'start')
        );
        if (idsToDelete.length === 0) return;
        e.preventDefault();
        state.pushUndo();
        state.removeSteps(idsToDelete);
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ===== Pan handlers =====
  const handleCanvasMouseDown = useCallback((e: React.MouseEvent) => {
    const isCanvasBg = e.target === svgRef.current || (e.target as SVGElement).classList?.contains('canvas-bg');
    // Close context menus on any click
    setContextMenu(null);
    setNodeContextMenu(null);
    // Pan on middle-click or left-click on empty canvas background
    if (e.button === 1 || (e.button === 0 && isCanvasBg)) {
      setIsPanning(true);
      panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
      e.preventDefault();
    }
    // Right-click on canvas background: start drag-select tracking
    if (e.button === 2 && isCanvasBg) {
      const svgRect = svgRef.current?.getBoundingClientRect();
      if (svgRect) {
        const canvasX = (e.clientX - svgRect.left - pan.x) / zoom;
        const canvasY = (e.clientY - svgRect.top - pan.y) / zoom;
        setDragSelect({ startX: canvasX, startY: canvasY, currentX: canvasX, currentY: canvasY, active: false });
      }
    }
    // Deselect when clicking canvas background (only left-click without ctrl)
    if (isCanvasBg && e.button === 0 && !e.ctrlKey && !e.metaKey) {
      setSelectedStepId(null);
      setSelectedStepIds([]);
    }
  }, [pan, zoom, setSelectedStepId, setSelectedStepIds]);

  const handleCanvasMouseMove = useCallback((e: React.MouseEvent) => {
    if (isPanning) {
      setPan({
        x: panStart.current.panX + (e.clientX - panStart.current.x),
        y: panStart.current.panY + (e.clientY - panStart.current.y),
      });
      return;
    }

    // Drag-select: update rectangle and compute selected nodes
    if (dragSelect) {
      const svgRect = svgRef.current?.getBoundingClientRect();
      if (!svgRect) return;
      const canvasX = (e.clientX - svgRect.left - pan.x) / zoom;
      const canvasY = (e.clientY - svgRect.top - pan.y) / zoom;
      const active = dragSelect.active || Math.hypot(canvasX - dragSelect.startX, canvasY - dragSelect.startY) > 8;
      setDragSelect({ ...dragSelect, currentX: canvasX, currentY: canvasY, active });
      if (active) {
        const minX = Math.min(dragSelect.startX, canvasX);
        const maxX = Math.max(dragSelect.startX, canvasX);
        const minY = Math.min(dragSelect.startY, canvasY);
        const maxY = Math.max(dragSelect.startY, canvasY);
        const ids = allSteps.filter((s) => {
          const p = nodePositions[s.id];
          if (!p) return false;
          const nh = s.type === 'conditional' ? NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT + 24 : NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT;
          return p.x + NODE_WIDTH > minX && p.x < maxX && p.y + nh > minY && p.y < maxY;
        }).map((s) => s.id);
        setSelectedStepIds(ids);
      }
      return;
    }

    if (draggingWire) {
      const svgRect = svgRef.current?.getBoundingClientRect();
      if (!svgRect) return;
      const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
      const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
      setDraggingWire((prev) => prev ? { ...prev, mousePos: { x: mouseX, y: mouseY } } : null);
      return;
    }

    if (draggingNode) {
      const svgRect = svgRef.current?.getBoundingClientRect();
      if (!svgRect) return;
      const x = (e.clientX - svgRect.left - pan.x) / zoom - dragOffset.current.x;
      const y = (e.clientY - svgRect.top - pan.y) / zoom - dragOffset.current.y;
      setNodePosition(draggingNode, Math.round(x), Math.round(y));
      // Move other selected nodes together
      const offsets = dragGroupOffsets.current;
      for (const [id, offset] of Object.entries(offsets)) {
        setNodePosition(id, Math.round(x + offset.dx), Math.round(y + offset.dy));
      }
    }
  }, [isPanning, draggingWire, draggingNode, dragSelect, pan, zoom, setNodePosition, allSteps, nodePositions, setSelectedStepIds]);

  const handleCanvasMouseUp = useCallback(() => {
    setIsPanning(false);
    setDraggingNode(null);
    if (dragSelect) {
      if (dragSelect.active) justDragSelectedRef.current = true;
      setDragSelect(null);
    }
    // Cancel wire drag if released on empty space (not on a port)
    if (draggingWire) {
      setDraggingWire(null);
    }
  }, [draggingWire, dragSelect]);

  // Zoom with scroll wheel
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -0.08 : 0.08;
    setZoom((z) => Math.min(2, Math.max(0.2, z + delta)));
  }, []);

  // Node drag start, if part of multi-selection, record offsets for all selected nodes
  const handleNodeDragStart = useCallback((stepId: string, e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left-click drags nodes
    e.stopPropagation();
    const svgRect = svgRef.current?.getBoundingClientRect();
    if (!svgRect) return;
    const pos = nodePositions[stepId] || { x: 0, y: 0 };
    const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
    const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
    dragOffset.current = { x: mouseX - pos.x, y: mouseY - pos.y };
    // Store relative offsets for all selected nodes so they move together
    const offsets: Record<string, { dx: number; dy: number }> = {};
    if (selectedStepIds.includes(stepId) && selectedStepIds.length > 1) {
      for (const id of selectedStepIds) {
        if (id === stepId) continue;
        const p = nodePositions[id];
        if (p) offsets[id] = { dx: p.x - pos.x, dy: p.y - pos.y };
      }
    }
    dragGroupOffsets.current = offsets;
    setDraggingNode(stepId);
  }, [nodePositions, pan, zoom, selectedStepIds]);

  // ===== Port interaction handlers (wire dragging) =====
  const handlePortMouseDown = useCallback((stepId: string, portType: 'in' | 'out' | 'then' | 'else' | 'loop-body', e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();

    const svgRect = svgRef.current?.getBoundingClientRect();
    if (!svgRect) return;

    if (portType === 'in') {
      // Unplugging: find the connection closest to the mouse and start re-dragging it
      const currentConns = canvasConnections ?? computeConnections(steps);
      const incomingConns = currentConns.filter((c) => c.toId === stepId);
      if (incomingConns.length === 0) return;

      // Pick the one whose source port is closest to the click position
      const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
      const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
      let bestConn = incomingConns[0];
      let bestDist = Infinity;
      for (const c of incomingConns) {
        const fromStep = allSteps.find((s) => s.id === c.fromId);
        const fromPos = nodePositions[c.fromId];
        if (fromPos && fromStep) {
          const p = getOutputPortPos(fromPos, c.fromPort, fromStep.type, getStepExtraHeight(fromStep, savedFunctions));
          const d = Math.hypot(p.x - mouseX, p.y - mouseY);
          if (d < bestDist) { bestDist = d; bestConn = c; }
        }
      }
      const existing = bestConn;
      {
        const newConns = currentConns.filter(
          (c) => !(c.toId === stepId && c.fromId === existing.fromId && c.fromPort === existing.fromPort)
        );
        setCanvasConnections(newConns);

        const fromStep = allSteps.find((s) => s.id === existing.fromId);
        const fromPos = nodePositions[existing.fromId];
        if (fromPos && fromStep) {
          const startPos = getOutputPortPos(fromPos, existing.fromPort, fromStep.type, getStepExtraHeight(fromStep, savedFunctions));
          const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
          const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
          setDraggingWire({ fromId: existing.fromId, fromPort: existing.fromPort, startPos, mousePos: { x: mouseX, y: mouseY } });
        }
      }
    } else {
      // Starting a new connection from an output port
      const pos = nodePositions[stepId];
      const step = allSteps.find((s) => s.id === stepId);
      if (!pos || !step) return;

      // Initialize canvas connections from auto-computed if not yet set
      if (canvasConnections === null) {
        setCanvasConnections(computeConnections(steps));
      }

      const startPos = getOutputPortPos(pos, portType, step.type, getStepExtraHeight(step, savedFunctions));
      const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
      const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
      setDraggingWire({ fromId: stepId, fromPort: portType, startPos, mousePos: { x: mouseX, y: mouseY } });
    }
  }, [pan, zoom, nodePositions, allSteps, steps, canvasConnections, setCanvasConnections, savedFunctions]);

  const handlePortMouseUp = useCallback((stepId: string, _portType: 'in', _e: React.MouseEvent) => {
    if (!draggingWire) return;
    // Only allow connecting to a different node
    if (stepId === draggingWire.fromId) {
      setDraggingWire(null);
      return;
    }

    const currentConns = canvasConnections ?? computeConnections(steps);
    // Check for duplicate connection 
    const alreadyExists = currentConns.some(
      (c) => c.fromId === draggingWire.fromId && c.fromPort === draggingWire.fromPort && c.toId === stepId
    );
    if (alreadyExists) {
      setDraggingWire(null);
      return;
    }
    // Allow multiple inputs
    const newConns = [...currentConns, {
      fromId: draggingWire.fromId,
      toId: stepId,
      fromPort: draggingWire.fromPort,
      toPort: 'in' as const,
    }];
    setCanvasConnections(newConns);
    setDraggingWire(null);
  }, [draggingWire, canvasConnections, steps, setCanvasConnections]);

  const handleConnectionDelete = useCallback((conn: Connection) => {
    const currentConns = canvasConnections ?? computeConnections(steps);
    const filtered = currentConns.filter(
      (c) => !(c.fromId === conn.fromId && c.toId === conn.toId && c.fromPort === conn.fromPort)
    );
    setCanvasConnections(filtered);
  }, [canvasConnections, steps, setCanvasConnections]);

  // Fit to view
  const handleFitView = useCallback(() => {
    if (allSteps.length === 0) return;
    const svgRect = svgRef.current?.getBoundingClientRect();
    if (!svgRect) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const step of allSteps) {
      const pos = nodePositions[step.id];
      if (!pos) continue;
      minX = Math.min(minX, pos.x);
      minY = Math.min(minY, pos.y);
      maxX = Math.max(maxX, pos.x + NODE_WIDTH);
      maxY = Math.max(maxY, pos.y + NODE_HEADER_HEIGHT + NODE_BODY_MIN_HEIGHT + 30);
    }

    const contentW = maxX - minX + CANVAS_PADDING * 2;
    const contentH = maxY - minY + CANVAS_PADDING * 2;
    const newZoom = Math.min(1.2, Math.min(svgRect.width / contentW, svgRect.height / contentH));
    setZoom(newZoom);
    setPan({
      x: (svgRect.width - contentW * newZoom) / 2 - minX * newZoom + CANVAS_PADDING * newZoom,
      y: (svgRect.height - contentH * newZoom) / 2 - minY * newZoom + CANVAS_PADDING * newZoom,
    });
  }, [allSteps, nodePositions]);

  // Re-layout
  const handleAutoLayout = useCallback(() => {
    if (steps.length === 0) return;
    const conns = canvasConnections ?? computeConnections(steps);
    const layout = autoLayout(steps, conns);
    setNodePositions(layout);
  }, [steps, canvasConnections, setNodePositions]);

  const handleInsertAt = useCallback((index: number) => {
    setInsertStepIndex(index);
    setShowInsertStep(true);
  }, [setInsertStepIndex, setShowInsertStep]);

  const handleEditStep = useCallback((stepId: string) => {
    setEditingStepId(stepId);
    setShowInsertStep(true);
  }, [setEditingStepId, setShowInsertStep]);

  const handleInsertAfter = useCallback((stepId: string) => {
    const idx = steps.findIndex((s) => s.id === stepId);
    setInsertStepIndex(idx >= 0 ? idx + 1 : steps.length);
    setInsertAfterStepId(stepId);
    setShowInsertStep(true);
  }, [steps, setInsertStepIndex, setInsertAfterStepId, setShowInsertStep]);

  const handleDuplicate = useCallback((step: Step) => {
    const clone: Step = {
      ...JSON.parse(JSON.stringify(step)),
      id: `${step.type}-dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    };
    const idx = steps.findIndex((s) => s.id === step.id);
    useAppStore.getState().insertStepAt(idx >= 0 ? idx + 1 : steps.length, clone);
  }, [steps]);

  const handleReplayFrom = useCallback(async (index: number) => {
    clearErrorSteps();
    addLog({
      id: '', type: 'info',
      message: `Replaying from step ${index + 1}...`,
      timestamp: new Date().toISOString(),
    });
    const result = await api.steps.replay(steps, index, undefined, savedFunctions);
    if (result.success) {
      addLog({ id: '', type: 'success', message: 'Replay completed', timestamp: new Date().toISOString() });
    } else {
      addLog({ id: '', type: 'error', message: `Replay failed: ${result.error}`, timestamp: new Date().toISOString() });
    }
  }, [steps, savedFunctions, addLog, clearErrorSteps]);

  const handleReplaySingle = useCallback(async (stepId: string) => {
    const step = allSteps.find((s) => s.id === stepId);
    if (!step) return;
    clearErrorSteps();

    // If replaying a loop, collect body steps and replay them in sequence for loop count
    if (step.type === 'loop') {
      const loop = step as LoopStep;
      const conns = canvasConnections ?? [];
      // Collect connected body: follow 'out' from loop until we hit endLoop
      const bodySteps: Step[] = [];
      let currentId: string | null = null;
      const outConn = conns.find((c) => c.fromId === stepId && c.fromPort === 'out');
      if (outConn) currentId = outConn.toId;
      const visited = new Set<string>();
      while (currentId && !visited.has(currentId)) {
        visited.add(currentId);
        const bodyStep = allSteps.find((s) => s.id === currentId);
        if (!bodyStep || bodyStep.type === 'endLoop') break;
        bodySteps.push(bodyStep);
        const next = conns.find((c) => c.fromId === currentId && c.fromPort === 'out');
        currentId = next ? next.toId : null;
      }

      const count = loop.count || 3;
      addLog({ id: '', type: 'info', message: `Replaying loop (${count}x, ${bodySteps.length} steps)...`, timestamp: new Date().toISOString() });
      let failed = false;
      for (let i = 0; i < count && !failed; i++) {
        const result = await api.steps.replay(bodySteps, 0, undefined, savedFunctions);
        if (!result.success) {
          addLog({ id: '', type: 'error', message: `Loop iteration ${i + 1} failed: ${result.error}`, timestamp: new Date().toISOString() });
          failed = true;
        }
      }
      if (!failed) {
        addLog({ id: '', type: 'success', message: 'Loop replayed', timestamp: new Date().toISOString() });
      }
      return;
    }

    addLog({ id: '', type: 'info', message: `Replaying step: ${step.description || step.type}...`, timestamp: new Date().toISOString() });
    const idx = steps.findIndex((s) => s.id === stepId);
    const result = await api.steps.replay(idx >= 0 ? steps : [step], idx >= 0 ? idx : 0, idx >= 0 ? idx : 0, savedFunctions);
    if (result.success) {
      addLog({ id: '', type: 'success', message: 'Step replayed', timestamp: new Date().toISOString() });
    } else {
      addLog({ id: '', type: 'error', message: `Replay failed: ${result.error}`, timestamp: new Date().toISOString() });
    }
  }, [allSteps, steps, canvasConnections, savedFunctions, addLog, clearErrorSteps]);

  const handleReplayTo = useCallback(async (index: number) => {
    clearErrorSteps();
    addLog({ id: '', type: 'info', message: `Replaying to step ${index + 1}...`, timestamp: new Date().toISOString() });
    const result = await api.steps.replay(steps, 0, index, savedFunctions);
    if (result.success) {
      addLog({ id: '', type: 'success', message: 'Replay completed', timestamp: new Date().toISOString() });
    } else {
      addLog({ id: '', type: 'error', message: `Replay failed: ${result.error}`, timestamp: new Date().toISOString() });
    }
  }, [steps, savedFunctions, addLog, clearErrorSteps]);

  const handleReplaySelection = useCallback(async () => {
    clearErrorSteps();
    const selSteps = steps.filter((s) => selectedStepIds.includes(s.id));
    if (selSteps.length === 0) return;
    addLog({ id: '', type: 'info', message: `Replaying ${selSteps.length} selected steps...`, timestamp: new Date().toISOString() });
    const result = await api.steps.replay(selSteps, 0, undefined, savedFunctions);
    if (result.success) {
      addLog({ id: '', type: 'success', message: 'Replay completed', timestamp: new Date().toISOString() });
    } else {
      addLog({ id: '', type: 'error', message: `Replay failed: ${result.error}`, timestamp: new Date().toISOString() });
    }
  }, [steps, selectedStepIds, savedFunctions, addLog, clearErrorSteps]);

  // Wire grab: unplug a connection by clicking on it and start re-dragging from source
  const handleConnectionGrab = useCallback((conn: Connection, e: React.MouseEvent) => {
    const currentConns = canvasConnections ?? computeConnections(steps);
    const newConns = currentConns.filter(
      (c) => !(c.fromId === conn.fromId && c.toId === conn.toId && c.fromPort === conn.fromPort)
    );
    setCanvasConnections(newConns);
    const fromStep = allSteps.find((s) => s.id === conn.fromId);
    const fromPos = nodePositions[conn.fromId];
    if (fromPos && fromStep) {
      const startPos = getOutputPortPos(fromPos, conn.fromPort, fromStep.type, getStepExtraHeight(fromStep, savedFunctions));
      const svgRect = svgRef.current?.getBoundingClientRect();
      if (svgRect) {
        const mouseX = (e.clientX - svgRect.left - pan.x) / zoom;
        const mouseY = (e.clientY - svgRect.top - pan.y) / zoom;
        setDraggingWire({ fromId: conn.fromId, fromPort: conn.fromPort, startPos, mousePos: { x: mouseX, y: mouseY } });
      }
    }
  }, [canvasConnections, steps, allSteps, nodePositions, pan, zoom, setCanvasConnections, savedFunctions]);

  // Context menu: quick-add step at canvas position
  const contextMenuOptions: { type: string; label: string; icon: React.ComponentType<{ className?: string }>; color: string }[] = [
    { type: 'navigate', label: 'Navigate', icon: Navigation, color: 'text-blue-500' },
    { type: 'click', label: 'Click', icon: MousePointer, color: 'text-orange-500' },
    { type: 'fill', label: 'Fill / Type', icon: Type, color: 'text-purple-500' },
    { type: 'wait', label: 'Wait', icon: Clock, color: 'text-yellow-600' },
    { type: 'assertion', label: 'Assertion', icon: CheckCircle, color: 'text-green-500' },
    { type: 'functionCall', label: 'Run Function', icon: Zap, color: 'text-cyan-500' },
    { type: 'conditional', label: 'If / Else', icon: GitBranch, color: 'text-amber-500' },
    { type: 'loop', label: 'Loop', icon: Repeat, color: 'text-rose-500' },
    { type: 'defineVariable', label: 'Define Variable', icon: Variable, color: 'text-sky-500' },
    { type: 'returnValue', label: 'Return Value', icon: CornerDownLeft, color: 'text-yellow-600' },
  ];

  const handleContextMenuAdd = useCallback((type: string) => {
    if (!contextMenu) return;
    const { setPendingNodePosition, setInsertStepType, setShowInsertStep } = useAppStore.getState();
    setPendingNodePosition({ x: contextMenu.canvasX, y: contextMenu.canvasY });
    setInsertStepType(type);
    setShowInsertStep(true);
    setContextMenu(null);
  }, [contextMenu]);

  // Empty state
  if (steps.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground">
        <div className="text-center">
          <Navigation className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">No steps yet</p>
          <p className="text-xs mt-1 opacity-70">
            Record actions or add steps manually to build your test
          </p>
          <button
            onClick={() => handleInsertAt(0)}
            className="mt-3 px-4 py-2 rounded border text-sm hover:bg-accent flex items-center gap-2 mx-auto"
          >
            <Plus className="w-4 h-4" />
            Add First Step
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 relative overflow-hidden">
      {/* Canvas toolbar */}
      <div className="absolute top-2 right-2 z-10 flex items-center gap-1 bg-background/90 backdrop-blur-sm border rounded-lg px-1.5 py-1 shadow-sm">
        <button onClick={() => setZoom((z) => Math.min(2, z + 0.15))} className="p-1 rounded hover:bg-accent" title="Zoom in">
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <span className="text-[10px] font-mono w-10 text-center text-muted-foreground">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.max(0.2, z - 0.15))} className="p-1 rounded hover:bg-accent" title="Zoom out">
          <ZoomOut className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-4 bg-border mx-0.5" />
        <button onClick={handleFitView} className="p-1 rounded hover:bg-accent" title="Fit to view">
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
        <button onClick={handleAutoLayout} className="p-1 rounded hover:bg-accent text-[10px] font-medium" title="Auto-layout">
          Auto
        </button>
        <div className="w-px h-4 bg-border mx-0.5" />
        <button
          onClick={() => handleInsertAt(steps.length)}
          className="p-1 rounded hover:bg-accent" title="Add step"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        {errorStepIds.length > 0 && (
          <>
            <div className="w-px h-4 bg-border mx-0.5" />
            <button
              onClick={clearErrorSteps}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900"
              title="Clear error highlights"
            >
              <XCircle className="w-3 h-3" />
              Clear Errors
            </button>
          </>
        )}
        {steps.length > 1 && (
          <>
            <div className="w-px h-4 bg-border mx-0.5" />
            <button
              onClick={() => setCanvasConnections([])}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 hover:bg-red-200 dark:hover:bg-red-900"
              title="Remove all connections"
            >
              Clear Wires
            </button>
          </>
        )}
      </div>

      {/* SVG Canvas */}
      <svg
        ref={svgRef}
        className="w-full h-full"
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        onWheel={handleWheel}
        onContextMenu={(e) => {
          e.preventDefault();
          // If drag-select was active or just finished, suppress context menu
          if (dragSelect?.active) {
            setDragSelect(null);
            return;
          }
          if (justDragSelectedRef.current) {
            justDragSelectedRef.current = false;
            return;
          }
          setDragSelect(null);
          const isCanvasBg = e.target === svgRef.current || (e.target as SVGElement).classList?.contains('canvas-bg');
          if (isCanvasBg) {
            const svgRect = svgRef.current?.getBoundingClientRect();
            if (!svgRect) return;
            const canvasX = (e.clientX - svgRect.left - pan.x) / zoom;
            const canvasY = (e.clientY - svgRect.top - pan.y) / zoom;
            setContextMenu({ screenX: e.clientX, screenY: e.clientY, canvasX, canvasY });
          }
        }}
        style={{ cursor: isPanning ? 'grabbing' : draggingNode ? 'grabbing' : draggingWire ? 'crosshair' : 'default' }}
      >
        {/* Grid pattern */}
        <defs>
          <pattern id="grid" width={20} height={20} patternUnits="userSpaceOnUse"
            patternTransform={`translate(${pan.x % (20 * zoom)}, ${pan.y % (20 * zoom)}) scale(${zoom})`}
          >
            <circle cx={10} cy={10} r={0.5} fill={isDark ? '#374151' : '#e5e7eb'} />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#grid)" className="canvas-bg" />

        {/* Transform group for pan/zoom */}
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* Connection lines */}
          {connections.map((conn, i) => {
            const fromStep = allSteps.find((s) => s.id === conn.fromId);
            const toStep = allSteps.find((s) => s.id === conn.toId);
            const fromPos = nodePositions[conn.fromId];
            const toPos = nodePositions[conn.toId];
            if (!fromPos || !toPos || !fromStep) return null;

            const from = getOutputPortPos(fromPos, conn.fromPort, fromStep.type, getStepExtraHeight(fromStep, savedFunctions));
            const to = getInputPortPos(toPos, toStep?.type);

            let connColor = isDark ? '#6b7280' : '#9ca3af';
            let connLabel: string | undefined;
            if (conn.fromPort === 'then') {
              connColor = '#22c55e';
              connLabel = 'T';
            } else if (conn.fromPort === 'else') {
              connColor = '#ef4444';
              connLabel = 'F';
            }

            return (
              <ConnectionLine
                key={`conn-${i}`}
                from={from}
                to={to}
                color={connColor}
                label={connLabel}
                onContextMenu={() => handleConnectionDelete(conn)}
                onGrab={(e) => handleConnectionGrab(conn, e)}
              />
            );
          })}

          {/* Temporary wire while dragging */}
          {draggingWire && (
            <ConnectionLine
              from={draggingWire.startPos}
              to={draggingWire.mousePos}
              color={isDark ? '#818cf8' : '#6366f1'}
            />
          )}

          {/* Nodes */}
          {allSteps.map((step) => {
            const pos = nodePositions[step.id];
            if (!pos) return null;
            const globalIndex = steps.findIndex((s) => s.id === step.id);
            const isReplaying = replayingIndex === globalIndex;
            const hasError = errorStepIds.includes(step.id);

            return (
              <CanvasNode
                key={step.id}
                step={step}
                pos={pos}
                isSelected={selectedStepId === step.id}
                isMultiSelected={selectedStepIds.includes(step.id)}
                isReplaying={isReplaying}
                hasError={hasError}
                isDark={isDark}
                savedFunctions={savedFunctions}
                onSelect={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    toggleSelectedStepId(step.id);
                  } else {
                    setSelectedStepId(step.id);
                  }
                }}
                onDoubleClick={() => handleEditStep(step.id)}
                onReplaySingle={() => handleReplaySingle(step.id)}
                onNodeContextMenu={(e) => {
                  setNodeContextMenu({ screenX: e.clientX, screenY: e.clientY, stepId: step.id });
                }}
                onDragStart={(e) => handleNodeDragStart(step.id, e)}
                onPortMouseDown={(portType, e) => handlePortMouseDown(step.id, portType, e)}
                onPortMouseUp={(portType, e) => handlePortMouseUp(step.id, portType, e)}
                isDraggingWire={draggingWire !== null}
              />
            );
          })}

          {/* Drag-select rectangle */}
          {dragSelect?.active && (
            <rect
              x={Math.min(dragSelect.startX, dragSelect.currentX)}
              y={Math.min(dragSelect.startY, dragSelect.currentY)}
              width={Math.abs(dragSelect.currentX - dragSelect.startX)}
              height={Math.abs(dragSelect.currentY - dragSelect.startY)}
              fill={isDark ? 'rgba(129, 140, 248, 0.1)' : 'rgba(99, 102, 241, 0.1)'}
              stroke={isDark ? '#818cf8' : '#6366f1'}
              strokeWidth={1}
              strokeDasharray="4 2"
              className="pointer-events-none"
            />
          )}
        </g>
      </svg>

      {/* Right-click canvas context menu (opaque) */}
      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }} />
          <div
            className="fixed z-50 border rounded-lg shadow-lg p-1.5 min-w-[160px]"
            style={{ left: contextMenu.screenX, top: contextMenu.screenY, backgroundColor: isDark ? '#1f2937' : '#ffffff' }}
          >
            <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Add Step</div>
            {contextMenuOptions.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.type}
                  onClick={() => handleContextMenuAdd(opt.type)}
                  className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
                >
                  <Icon className={cn('w-4 h-4', opt.color)} />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Right-click node context menu */}
      {nodeContextMenu && (() => {
        const ncStep = allSteps.find((s) => s.id === nodeContextMenu.stepId);
        const isStartNode = ncStep?.type === 'start';
        return (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setNodeContextMenu(null)} onContextMenu={(e) => { e.preventDefault(); setNodeContextMenu(null); }} />
          <div
            className="fixed z-50 border rounded-lg shadow-lg p-1.5 min-w-[180px]"
            style={{ left: nodeContextMenu.screenX, top: nodeContextMenu.screenY, backgroundColor: isDark ? '#1f2937' : '#ffffff' }}
          >
            <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">Actions</div>
            {!isStartNode && <button
              onClick={() => { handleReplaySingle(nodeContextMenu.stepId); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <Play className="w-4 h-4 text-blue-500" />
              <span>Replay This Step</span>
            </button>}
            {!isStartNode && <button
              onClick={() => { const idx = steps.findIndex((s) => s.id === nodeContextMenu.stepId); handleReplayFrom(idx >= 0 ? idx : 0); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <SkipForward className="w-4 h-4 text-green-500" />
              <span>Replay From Here</span>
            </button>}
            {!isStartNode && <button
              onClick={() => { const idx = steps.findIndex((s) => s.id === nodeContextMenu.stepId); handleReplayTo(idx >= 0 ? idx : 0); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <Rewind className="w-4 h-4 text-yellow-500" />
              <span>Replay To Here</span>
            </button>}
            {!isStartNode && selectedStepIds.length > 1 && (
              <button
                onClick={() => { handleReplaySelection(); setNodeContextMenu(null); }}
                className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
              >
                <Play className="w-4 h-4 text-purple-500" />
                <span>Replay Selection ({selectedStepIds.length})</span>
              </button>
            )}
            {!isStartNode && <>
            <div className="my-1 border-t" />
            <button
              onClick={() => { handleEditStep(nodeContextMenu.stepId); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <Pencil className="w-4 h-4 text-muted-foreground" />
              <span>Edit</span>
            </button>
            <button
              onClick={() => { const s = allSteps.find((st) => st.id === nodeContextMenu.stepId); if (s) handleDuplicate(s); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <Copy className="w-4 h-4 text-muted-foreground" />
              <span>Duplicate</span>
            </button>
            </>}
            <button
              onClick={() => { handleInsertAfter(nodeContextMenu.stepId); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left"
            >
              <Plus className="w-4 h-4 text-muted-foreground" />
              <span>Insert After</span>
            </button>
            {!isStartNode && <>
            <div className="my-1 border-t" />
            <button
              onClick={() => { useAppStore.getState().pushUndo(); removeStep(nodeContextMenu.stepId); setNodeContextMenu(null); }}
              className="flex items-center gap-2 w-full px-2 py-1.5 rounded text-sm hover:bg-accent text-left text-red-500"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
            </button>
            </>}
          </div>
        </>
        );
      })()}
    </div>
  );
}
