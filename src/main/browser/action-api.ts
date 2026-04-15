import { Page, Locator } from 'playwright';
import { browserManager } from './browser-manager';
import type {
  Step, Selector, ClickStep, FillStep, SelectStep, KeypressStep,
  ScrollStep, HoverStep, NavigateStep, DragAndDropStep, FileUploadStep,
  WaitStep, AssertionStep, FunctionCallStep, GroupStep, ConditionalStep, LoopStep,
  ScreenshotStep, ScreenRecordStep
} from '@shared/types/steps';

/*
 * Every action the recorder captures can also be invoked programmatically with the same parameters.
 */
export class ActionApi {

  // Callback for reporting inner function step errors to the UI
  onFunctionStepError?: (functionRef: string, step: Step, index: number, error: string) => void;

  async executeStep(step: Step): Promise<void> {
    const page = browserManager.getPage();
    if (!page) throw new Error('No browser page available');

    switch (step.type) {
      case 'navigate':
        await this.navigate(page, step as NavigateStep);
        break;
      case 'click':
        await this.click(page, step as ClickStep);
        break;
      case 'fill':
        await this.fill(page, step as FillStep);
        break;
      case 'select':
        await this.selectOption(page, step as SelectStep);
        break;
      case 'keypress':
        await this.keypress(page, step as KeypressStep);
        break;
      case 'scroll':
        await this.scroll(page, step as ScrollStep);
        break;
      case 'hover':
        await this.hover(page, step as HoverStep);
        break;
      case 'dragAndDrop':
        await this.dragAndDrop(page, step as DragAndDropStep);
        break;
      case 'fileUpload':
        await this.fileUpload(page, step as FileUploadStep);
        break;
      case 'wait':
        await this.wait(page, step as WaitStep);
        break;
      case 'dialog':
        // Dialogs are handled reactively during replay
        break;
      case 'download':
        // Downloads are triggered by other actions
        break;
      case 'assertion':
        await this.assertion(page, step as AssertionStep);
        break;
      case 'functionCall':
        await this.functionCall(step as FunctionCallStep);
        break;
      case 'group':
        await this.executeSteps((step as GroupStep).steps);
        break;
      case 'conditional':
        await this.conditional(page, step as ConditionalStep);
        break;
      case 'loop':
        await this.loop(page, step as LoopStep);
        break;
      case 'endLoop':
      case 'start':
      case 'endScreenRecord':
        // No execution needed
        break;
      case 'screenshot':
        await this.screenshot(page, step as ScreenshotStep);
        break;
      case 'screenRecord':
        await this.screenRecord(page, step as ScreenRecordStep);
        break;
      case 'defineVariable':
      case 'returnValue':
        // These are handled by the code generator, not direct execution
        break;
      default:
        throw new Error(`Unsupported step type for execution: ${(step as any).type}`);
    }
  }

  /*
   * Execute a list of steps sequentially.
   */
  async executeSteps(
    steps: Step[],
    options?: {
      fromIndex?: number;
      toIndex?: number;
      onStepStart?: (step: Step, index: number) => void;
      onStepComplete?: (step: Step, index: number) => void;
      onStepError?: (step: Step, index: number, error: Error) => void;
    }
  ): Promise<{ success: boolean; failedAtIndex?: number; error?: string }> {
    const start = options?.fromIndex ?? 0;
    const end = options?.toIndex ?? steps.length;
    const stepsToRun = steps.slice(start, end);

    for (let i = 0; i < stepsToRun.length; i++) {
      const step = stepsToRun[i];
      const absoluteIndex = start + i;

      if (step.disabled) continue;

      try {
        options?.onStepStart?.(step, absoluteIndex);
        await this.executeStep(step);
        options?.onStepComplete?.(step, absoluteIndex);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        options?.onStepError?.(step, absoluteIndex, error);
        return { success: false, failedAtIndex: absoluteIndex, error: error.message };
      }
    }

    return { success: true };
  }

  // ======== Individual action implementations ========

  private async navigate(page: Page, step: NavigateStep): Promise<void> {
    // Validate URL scheme
    const url = step.url;
    try {
      const parsed = new URL(url);
      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error(`Unsafe URL protocol: ${parsed.protocol}`);
      }
    } catch (e) {
      if (e instanceof TypeError) {
        throw new Error(`Invalid URL: ${url}`);
      }
      throw e;
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  }

  private async click(page: Page, step: ClickStep): Promise<void> {
    const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
    await locator.click({
      button: step.button || 'left',
      clickCount: step.clickCount || 1,
      timeout: 5000,
    });
  }

  private async fill(page: Page, step: FillStep): Promise<void> {
    const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
    await locator.fill(step.value, { timeout: 5000 });
  }

  private async selectOption(page: Page, step: SelectStep): Promise<void> {
    const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
    await locator.selectOption(step.value, { timeout: 5000 });
  }

  private async keypress(page: Page, step: KeypressStep): Promise<void> {
    const keyCombo = step.modifiers?.length
      ? step.modifiers.join('+') + '+' + step.key
      : step.key;

    if (step.selectors?.length) {
      const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
      await locator.press(keyCombo, { timeout: 5000 });
    } else {
      await page.keyboard.press(keyCombo);
    }
  }

  private async scroll(page: Page, step: ScrollStep): Promise<void> {
    if (step.selectors?.length) {
      const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
      await locator.evaluate(
        // Runs in browser context, not Node
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (el: any, pos: { x: number; y: number }) => el.scrollTo(pos.x, pos.y),
        { x: step.scrollX, y: step.scrollY }
      );
    } else {
      await page.evaluate(
        // Runs in browser context, not Node
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (pos: { x: number; y: number }) => (globalThis as any).scrollTo(pos.x, pos.y),
        { x: step.scrollX, y: step.scrollY }
      );
    }
  }

  private async hover(page: Page, step: HoverStep): Promise<void> {
    const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
    await locator.hover({ timeout: 5000 });
  }

  private async dragAndDrop(page: Page, step: DragAndDropStep): Promise<void> {
    const source = this.resolveLocator(page, step.sourceSelectors, step.frameSelector);
    const target = this.resolveLocator(page, step.targetSelectors, step.frameSelector);
    await source.dragTo(target, { timeout: 5000 });
  }

  private async fileUpload(page: Page, step: FileUploadStep): Promise<void> {
    const locator = this.resolveLocator(page, step.selectors, step.frameSelector);
    await locator.setInputFiles(step.filePaths, { timeout: 5000 });
  }

  private async wait(page: Page, step: WaitStep): Promise<void> {
    switch (step.waitType) {
      case 'timeout':
        await page.waitForTimeout(step.timeout || 1000);
        break;
      case 'selector':
        if (step.selectors?.length) {
          const selectorStr = this.toPlaywrightSelector(step.selectors[0]);
          await page.waitForSelector(selectorStr, {
            state: step.state || 'visible',
            timeout: step.timeout || 5000,
          });
        }
        break;
      case 'navigation':
        await page.waitForNavigation({ timeout: step.timeout || 30000 });
        break;
      case 'networkIdle':
        await page.waitForLoadState('networkidle', { timeout: step.timeout || 30000 });
        break;
    }
  }

  // --- Assertion execution ---

  private async assertion(page: Page, step: AssertionStep): Promise<void> {
    const sel = step.selector || step.selectors?.[0];

    switch (step.assertionType) {
      case 'element:textEquals': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const text = await locator.textContent({ timeout: 5000 });
        const expected = String(step.expected);
        if ((text ?? '').trim() !== expected.trim()) throw new Error(`Expected text "${expected}" but got "${text}"`);
        break;
      }
      case 'element:textContains': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const text = await locator.textContent({ timeout: 5000 });
        if (!(text ?? '').includes(String(step.expected))) throw new Error(`Expected text to contain "${step.expected}" but got "${text}"`);
        break;
      }
      case 'element:visible': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const visible = await locator.isVisible();
        if (!visible) throw new Error('Expected element to be visible');
        break;
      }
      case 'element:hidden': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const visible = await locator.isVisible();
        if (visible) throw new Error('Expected element to be hidden');
        break;
      }
      case 'element:enabled': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const enabled = await locator.isEnabled();
        if (!enabled) throw new Error('Expected element to be enabled');
        break;
      }
      case 'element:disabled': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const enabled = await locator.isEnabled();
        if (enabled) throw new Error('Expected element to be disabled');
        break;
      }
      case 'element:hasAttribute': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const attr = step.attribute || '';
        const actual = await locator.getAttribute(attr, { timeout: 5000 });
        const expected = String(step.expected ?? '');
        if (actual !== expected) throw new Error(`Expected attribute "${attr}" to be "${expected}" but got "${actual}"`);
        break;
      }
      case 'element:hasCssProperty': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const prop = step.cssProperty || '';
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const actual = await locator.evaluate((el: Element, p: string) => (globalThis as any).getComputedStyle(el).getPropertyValue(p), prop);
        const expected = String(step.expected ?? '');
        if (actual !== expected) throw new Error(`Expected CSS "${prop}" to be "${expected}" but got "${actual}"`);
        break;
      }
      case 'element:count': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const count = await locator.count();
        const expected = Number(step.expected);
        if (count !== expected) throw new Error(`Expected count ${expected} but got ${count}`);
        break;
      }
      case 'element:textMatches': {
        if (!sel) throw new Error('Assertion requires a selector');
        const locator = page.locator(this.toPlaywrightSelector(sel));
        const text = await locator.textContent({ timeout: 5000 });
        const re = new RegExp(String(step.expected));
        if (!re.test(text ?? '')) throw new Error(`Expected text to match /${step.expected}/ but got "${text}"`);
        break;
      }
      case 'page:title': {
        const title = await page.title();
        const expected = String(step.expected);
        if (title !== expected) throw new Error(`Expected title "${expected}" but got "${title}"`);
        break;
      }
      case 'page:url': {
        const url = page.url();
        const expected = String(step.expected);
        if (step.operator === 'contains') {
          if (!url.includes(expected)) throw new Error(`Expected URL to contain "${expected}" but got "${url}"`);
        } else {
          if (url !== expected) throw new Error(`Expected URL "${expected}" but got "${url}"`);
        }
        break;
      }
      case 'js:eval': {
        if (!step.jsExpression) throw new Error('JS assertion requires an expression');
        const result = await page.evaluate(step.jsExpression);
        if (step.expected !== undefined) {
          const actual = String(result);
          const expected = String(step.expected);
          switch (step.operator) {
            case 'equals':
              if (actual !== expected) throw new Error(`Expected "${expected}" but got "${actual}"`);
              break;
            case 'contains':
              if (!actual.includes(expected)) throw new Error(`Expected "${actual}" to contain "${expected}"`);
              break;
            case 'matches':
              if (!new RegExp(expected).test(actual)) throw new Error(`Expected "${actual}" to match /${expected}/`);
              break;
            case 'notEmpty':
              if (!actual) throw new Error('Expected non-empty value');
              break;
            default:
              if (actual !== expected) throw new Error(`Expected "${expected}" but got "${actual}"`);
          }
        }
        break;
      }
      default:
        // For unhandled assertion types, try a generic approach
        if (sel) {
          const locator = page.locator(this.toPlaywrightSelector(sel));
          const text = await locator.textContent({ timeout: 5000 });
          if (step.expected !== undefined && step.operator) {
            const actual = text || '';
            const expected = String(step.expected);
            switch (step.operator) {
              case 'equals':
                if (actual !== expected) throw new Error(`Expected "${expected}" but got "${actual}"`);
                break;
              case 'contains':
                if (!actual.includes(expected)) throw new Error(`Expected text to contain "${expected}"`);
                break;
              case 'matches':
                if (!new RegExp(expected).test(actual)) throw new Error(`Expected text to match /${expected}/`);
                break;
              case 'notEmpty':
                if (!actual.trim()) throw new Error('Expected non-empty text');
                break;
              case 'greaterThan':
                if (!(parseFloat(actual) > parseFloat(expected))) throw new Error(`Expected ${actual} > ${expected}`);
                break;
              case 'lessThan':
                if (!(parseFloat(actual) < parseFloat(expected))) throw new Error(`Expected ${actual} < ${expected}`);
                break;
            }
          }
        }
    }
  }

  // --- Function call execution ---

  private savedFunctions: Map<string, { steps: Step[]; parameters: Array<{ name: string }> }> = new Map();

  /* Register functions so they can be called during execution */
  registerFunctions(fns: Array<{ id: string; steps: Step[]; parameters: Array<{ name: string }> }>): void {
    for (const fn of fns) {
      this.savedFunctions.set(fn.id, fn);
    }
  }

  private async functionCall(step: FunctionCallStep): Promise<void> {
    const fn = this.savedFunctions.get(step.functionRef);
    if (!fn) throw new Error(`Function not found: ${step.functionRef}`);
    if (fn.steps.length === 0) throw new Error(`Function has no steps: ${step.functionRef}`);

    // Substitute {{paramName}} variables in step string values
    const params = step.parameters || {};
    const resolvedSteps = fn.steps.map((s) => this.substituteVariables(s, params));

    // Execute the function's steps sequentially
    const result = await this.executeSteps(resolvedSteps);
    if (!result.success) {
      // Report the inner failing step so the UI can highlight it inside the function
      const failIdx = result.failedAtIndex ?? 0;
      const failedStep = resolvedSteps[failIdx];
      if (failedStep && this.onFunctionStepError) {
        // Use the original step ID (from fn.steps) so the UI can match it
        const originalStep = fn.steps[failIdx];
        this.onFunctionStepError(step.functionRef, originalStep || failedStep, failIdx, result.error || 'Unknown error');
      }
      throw new Error(`Function failed at step ${failIdx + 1}: ${result.error}`);
    }
  }

  /* Deep-substitute {{var}} placeholders in all string values of a step */
  private substituteVariables(step: Step, params: Record<string, unknown>): Step {
    const json = JSON.stringify(step);
    const resolved = json.replace(/\{\{(\w+)\}\}/g, (_match, name: string) => {
      const val = params[name];
      return val !== undefined ? String(val).replace(/"/g, '\\"') : `{{${name}}}`;
    });
    return JSON.parse(resolved) as Step;
  }

  // --- Conditional execution ---

  private async conditional(page: Page, step: ConditionalStep): Promise<void> {
    let conditionMet = false;
    const cond = step.condition;

    switch (cond.type) {
      case 'elementVisible': {
        if (cond.selector) {
          const locator = page.locator(this.toPlaywrightSelector(cond.selector));
          conditionMet = await locator.isVisible();
        }
        break;
      }
      case 'variableEquals': {
        if (cond.variable && cond.value !== undefined) {
          const actual = await page.evaluate((v: string) => (globalThis as Record<string, unknown>)[v], cond.variable);
          conditionMet = String(actual) === cond.value;
        }
        break;
      }
      case 'jsExpression': {
        if (cond.expression) {
          conditionMet = !!(await page.evaluate(cond.expression));
        }
        break;
      }
    }

    if (conditionMet) {
      const result = await this.executeSteps(step.thenSteps);
      if (!result.success) throw new Error(`Conditional then-branch failed: ${result.error}`);
    } else if (step.elseSteps?.length) {
      const result = await this.executeSteps(step.elseSteps);
      if (!result.success) throw new Error(`Conditional else-branch failed: ${result.error}`);
    }
  }

  // ===== Loop execution =====

  private async loop(page: Page, step: LoopStep): Promise<void> {
    const maxIter = step.maxIterations || 100;

    if (step.loopType === 'count') {
      const count = step.count || 0;
      for (let i = 0; i < count && i < maxIter; i++) {
        const result = await this.executeSteps(step.steps);
        if (!result.success) throw new Error(`Loop iteration ${i + 1} failed: ${result.error}`);
      }
    } else if (step.loopType === 'condition' && step.condition) {
      let iteration = 0;
      while (iteration < maxIter) {
        let conditionMet = false;
        const cond = step.condition;

        switch (cond.type) {
          case 'elementVisible': {
            if (cond.selector) {
              const locator = page.locator(this.toPlaywrightSelector(cond.selector));
              conditionMet = await locator.isVisible();
            }
            break;
          }
          case 'variableEquals': {
            if (cond.variable && cond.value !== undefined) {
              const actual = await page.evaluate((v: string) => (globalThis as Record<string, unknown>)[v], cond.variable);
              conditionMet = String(actual) === cond.value;
            }
            break;
          }
          case 'jsExpression': {
            if (cond.expression) {
              conditionMet = !!(await page.evaluate(cond.expression));
            }
            break;
          }
        }

        if (!conditionMet) break;
        const result = await this.executeSteps(step.steps);
        if (!result.success) throw new Error(`Loop iteration ${iteration + 1} failed: ${result.error}`);
        iteration++;
      }
    }
  }

  // ===== Selector resolution =====

  private async screenshot(page: Page, step: ScreenshotStep): Promise<void> {
    await page.screenshot({
      fullPage: step.fullPage ?? false,
      path: step.path || undefined,
    });
  }

  private async screenRecord(page: Page, step: ScreenRecordStep): Promise<void> {
    const context = browserManager.getContext();
    if (!context) throw new Error('No browser context available');

    // Start tracing (video recording)
    await context.tracing.start({ screenshots: true, snapshots: true });

    // Execute inner steps
    if (step.steps.length > 0) {
      const result = await this.executeSteps(step.steps);
      if (!result.success) {
        await context.tracing.stop({ path: step.path || 'trace.zip' });
        throw new Error(`Screen record failed at step ${result.failedAtIndex! + 1}: ${result.error}`);
      }
    }

    // Stop tracing and save
    await context.tracing.stop({ path: step.path || 'trace.zip' });
  }

  private resolveLocator(page: Page, selectors: Selector[], frameSelector?: string): Locator {
    for (const selector of selectors) {
      const selectorStr = this.toPlaywrightSelector(selector);
      if (frameSelector) {
        return page.frameLocator(frameSelector).locator(selectorStr);
      }
      return page.locator(selectorStr);
    }
    throw new Error('No selectors provided');
  }

  private toPlaywrightSelector(selector: Selector): string {
    switch (selector.strategy) {
      case 'testId':
        return `[data-testid="${selector.value}"]`;
      case 'role': {
        try {
          const parsed = JSON.parse(selector.value);
          return `role=${parsed.role}[name="${parsed.name}"]`;
        } catch {
          return `[role="${selector.value}"]`;
        }
      }
      case 'text':
        return `text=${selector.value}`;
      case 'css':
        return selector.value;
      case 'xpath':
        return `xpath=${selector.value}`;
      default:
        return selector.value;
    }
  }
}

export const actionApi = new ActionApi();
