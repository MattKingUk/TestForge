export type StepType =
  | 'navigate'
  | 'click'
  | 'fill'
  | 'select'
  | 'keypress'
  | 'scroll'
  | 'hover'
  | 'dragAndDrop'
  | 'fileUpload'
  | 'dialog'
  | 'download'
  | 'assertion'
  | 'functionCall'
  | 'wait'
  | 'group'
  | 'conditional'
  | 'loop'
  | 'endLoop'
  | 'defineVariable'
  | 'returnValue'
  | 'screenshot'
  | 'screenRecord'
  | 'endScreenRecord'
  | 'start';

export type SelectorStrategy = 'testId' | 'role' | 'text' | 'css' | 'xpath';

export interface Selector {
  strategy: SelectorStrategy;
  value: string;
}

export type StepStatus = 'pending' | 'running' | 'passed' | 'failed' | 'skipped';

export interface BaseStep {
  id: string;
  type: StepType;
  timestamp: string;
  description?: string;
  disabled?: boolean;
  screenshot?: string;
  status?: StepStatus;
  frameSelector?: string;
  createdBy?: 'user' | 'ai-agent' | 'function';
}

export interface NavigateStep extends BaseStep {
  type: 'navigate';
  url: string;
}

export interface ClickStep extends BaseStep {
  type: 'click';
  selectors: Selector[];
  coordinates?: { x: number; y: number };
  button?: 'left' | 'right' | 'middle';
  clickCount?: number;
}

export interface FillStep extends BaseStep {
  type: 'fill';
  selectors: Selector[];
  value: string;
}

export interface SelectStep extends BaseStep {
  type: 'select';
  selectors: Selector[];
  value: string;
  selectedText?: string;
}

export interface KeypressStep extends BaseStep {
  type: 'keypress';
  key: string;
  modifiers?: string[];
  selectors?: Selector[];
}

export interface ScrollStep extends BaseStep {
  type: 'scroll';
  selectors?: Selector[];
  scrollX: number;
  scrollY: number;
}

export interface HoverStep extends BaseStep {
  type: 'hover';
  selectors: Selector[];
}

export interface DragAndDropStep extends BaseStep {
  type: 'dragAndDrop';
  sourceSelectors: Selector[];
  targetSelectors: Selector[];
}

export interface FileUploadStep extends BaseStep {
  type: 'fileUpload';
  selectors: Selector[];
  filePaths: string[];
}

export interface DialogStep extends BaseStep {
  type: 'dialog';
  dialogType: 'alert' | 'confirm' | 'prompt' | 'beforeunload';
  response?: string | boolean;
  message?: string;
}

export interface DownloadStep extends BaseStep {
  type: 'download';
  url?: string;
  suggestedFilename?: string;
}

export type AssertionType =
  | 'element:textEquals'
  | 'element:textContains'
  | 'element:textMatches'
  | 'element:visible'
  | 'element:hidden'
  | 'element:enabled'
  | 'element:disabled'
  | 'element:hasAttribute'
  | 'element:hasCssProperty'
  | 'element:count'
  | 'page:title'
  | 'page:url'
  | 'network:status'
  | 'js:eval';

export interface AssertionStep extends BaseStep {
  type: 'assertion';
  assertionType: AssertionType;
  selector?: Selector;
  selectors?: Selector[];
  expected?: string | number | boolean;
  operator?: 'equals' | 'contains' | 'greaterThan' | 'lessThan' | 'matches' | 'notEmpty';
  attribute?: string;
  cssProperty?: string;
  urlPattern?: string;
  jsonPath?: string;
  jsExpression?: string;
  threshold?: number;
  createdVia?: 'text-input' | 'point-and-click' | 'ai-agent';
  originalInput?: string;
}

export interface FunctionCallStep extends BaseStep {
  type: 'functionCall';
  functionRef: string;
  parameters: Record<string, unknown>;
  assignTo?: string; // variable name to store function return value
}

export interface WaitStep extends BaseStep {
  type: 'wait';
  waitType: 'timeout' | 'selector' | 'navigation' | 'networkIdle';
  timeout?: number;
  selectors?: Selector[];
  state?: 'visible' | 'hidden' | 'attached' | 'detached';
}

export interface GroupStep extends BaseStep {
  type: 'group';
  name: string;
  steps: Step[];
}

export interface ConditionalStep extends BaseStep {
  type: 'conditional';
  condition: {
    type: 'elementVisible' | 'variableEquals' | 'jsExpression';
    selector?: Selector;
    variable?: string;
    value?: string;
    expression?: string;
  };
  thenSteps: Step[];
  elseSteps?: Step[];
}

export interface LoopStep extends BaseStep {
  type: 'loop';
  loopType: 'count' | 'condition';
  count?: number;
  condition?: {
    type: 'elementVisible' | 'variableEquals' | 'jsExpression';
    selector?: Selector;
    variable?: string;
    value?: string;
    expression?: string;
  };
  maxIterations?: number;
  steps: Step[];
}

export interface EndLoopStep extends BaseStep {
  type: 'endLoop';
  loopStepId: string; // references the Loop step this closes
}

export interface DefineVariableStep extends BaseStep {
  type: 'defineVariable';
  variableName: string;
  valueType: 'static' | 'expression' | 'elementText' | 'elementAttribute' | 'jsEval';
  value: string;
  selector?: Selector;
  attribute?: string;
}

export interface ReturnValueStep extends BaseStep {
  type: 'returnValue';
  expression: string;
}

export interface ScreenshotStep extends BaseStep {
  type: 'screenshot';
  fullPage?: boolean;
  path?: string;
}

export interface ScreenRecordStep extends BaseStep {
  type: 'screenRecord';
  path?: string;
  steps: Step[];
}

export interface EndScreenRecordStep extends BaseStep {
  type: 'endScreenRecord';
  screenRecordStepId: string;
}

export interface StartStep extends BaseStep {
  type: 'start';
}

export type Step =
  | NavigateStep
  | ClickStep
  | FillStep
  | SelectStep
  | KeypressStep
  | ScrollStep
  | HoverStep
  | DragAndDropStep
  | FileUploadStep
  | DialogStep
  | DownloadStep
  | AssertionStep
  | FunctionCallStep
  | WaitStep
  | GroupStep
  | ConditionalStep
  | LoopStep
  | EndLoopStep
  | DefineVariableStep
  | ReturnValueStep
  | ScreenshotStep
  | ScreenRecordStep
  | EndScreenRecordStep
  | StartStep;
