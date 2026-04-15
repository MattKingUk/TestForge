import { v4 as uuidv4 } from 'uuid';
import type {
  Step, StepType, NavigateStep, ClickStep, FillStep, SelectStep,
  KeypressStep, ScrollStep, HoverStep, DragAndDropStep, FileUploadStep,
  DialogStep, DownloadStep, AssertionStep, FunctionCallStep, WaitStep,
  GroupStep, Selector
} from '@shared/types/steps';

type StepParams = Record<string, unknown>;

/*
 * Creates steps from recording events.
 */
export class StepFactory {
  createStep(type: StepType, params: StepParams): Step {
    const base = {
      id: uuidv4(),
      timestamp: (params.timestamp as string) || new Date().toISOString(),
    };

    switch (type) {
      case 'navigate':
        return {
          ...base, type: 'navigate',
          url: params.url as string,
          description: params.description as string | undefined,
        } as NavigateStep;

      case 'click':
        return {
          ...base, type: 'click',
          selectors: (params.selectors as Selector[]) || [],
          coordinates: params.coordinates as { x: number; y: number } | undefined,
          button: (params.button as 'left' | 'right' | 'middle') || 'left',
          clickCount: (params.clickCount as number) || 1,
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as ClickStep;

      case 'fill':
        return {
          ...base, type: 'fill',
          selectors: (params.selectors as Selector[]) || [],
          value: (params.value as string) || '',
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as FillStep;

      case 'select':
        return {
          ...base, type: 'select',
          selectors: (params.selectors as Selector[]) || [],
          value: (params.value as string) || '',
          selectedText: params.selectedText as string | undefined,
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as SelectStep;

      case 'keypress':
        return {
          ...base, type: 'keypress',
          key: params.key as string,
          modifiers: params.modifiers as string[] | undefined,
          selectors: params.selectors as Selector[] | undefined,
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as KeypressStep;

      case 'scroll':
        return {
          ...base, type: 'scroll',
          selectors: params.selectors as Selector[] | undefined,
          scrollX: (params.scrollX as number) || 0,
          scrollY: (params.scrollY as number) || 0,
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as ScrollStep;

      case 'hover':
        return {
          ...base, type: 'hover',
          selectors: (params.selectors as Selector[]) || [],
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as HoverStep;

      case 'dragAndDrop':
        return {
          ...base, type: 'dragAndDrop',
          sourceSelectors: (params.sourceSelectors as Selector[]) || [],
          targetSelectors: (params.targetSelectors as Selector[]) || [],
          description: params.description as string | undefined,
          frameSelector: params.frameSelector as string | undefined,
        } as DragAndDropStep;

      case 'fileUpload':
        return {
          ...base, type: 'fileUpload',
          selectors: (params.selectors as Selector[]) || [],
          filePaths: (params.filePaths as string[]) || [],
          description: (params.description as string) || `Upload file(s)`,
          frameSelector: params.frameSelector as string | undefined,
        } as FileUploadStep;

      case 'dialog':
        return {
          ...base, type: 'dialog',
          dialogType: params.dialogType as DialogStep['dialogType'],
          message: params.message as string | undefined,
          response: params.response as string | boolean | undefined,
          description: (params.description as string) || `Handle ${params.dialogType} dialog`,
        } as DialogStep;

      case 'download':
        return {
          ...base, type: 'download',
          url: params.url as string | undefined,
          suggestedFilename: params.suggestedFilename as string | undefined,
          description: (params.description as string) || `Download ${params.suggestedFilename || 'file'}`,
        } as DownloadStep;

      case 'assertion':
        return {
          ...base, type: 'assertion',
          assertionType: params.assertionType as AssertionStep['assertionType'],
          selector: params.selector as Selector | undefined,
          selectors: params.selectors as Selector[] | undefined,
          expected: params.expected as string | number | boolean | undefined,
          operator: params.operator as AssertionStep['operator'],
          createdVia: params.createdVia as AssertionStep['createdVia'],
          originalInput: params.originalInput as string | undefined,
          description: params.description as string | undefined,
        } as AssertionStep;

      case 'functionCall':
        return {
          ...base, type: 'functionCall',
          functionRef: params.functionRef as string,
          parameters: (params.parameters as Record<string, unknown>) || {},
          description: params.description as string | undefined,
        } as FunctionCallStep;

      case 'wait':
        return {
          ...base, type: 'wait',
          waitType: params.waitType as WaitStep['waitType'],
          timeout: params.timeout as number | undefined,
          selectors: params.selectors as Selector[] | undefined,
          state: params.state as WaitStep['state'],
          description: params.description as string | undefined,
        } as WaitStep;

      case 'group':
        return {
          ...base, type: 'group',
          name: (params.name as string) || 'Step Group',
          steps: (params.steps as Step[]) || [],
          description: params.description as string | undefined,
        } as GroupStep;

      default:
        throw new Error(`Unknown step type: ${type}`);
    }
  }

  /*
   * Create a step from raw recording data captured by the browser injection script.
   */
  createStepFromRecording(data: Record<string, unknown>): Step | null {
    const type = data.type as string;

    switch (type) {
      case 'click':
        return this.createStep('click', data);
      case 'fill':
        return this.createStep('fill', data);
      case 'select':
        return this.createStep('select', data);
      case 'keypress':
        return this.createStep('keypress', data);
      case 'scroll':
        return this.createStep('scroll', data);
      case 'fileUpload':
        return this.createStep('fileUpload', data);
      case 'navigate':
        return this.createStep('navigate', data);
      default:
        console.warn(`Unknown recorded action type: ${type}`);
        return null;
    }
  }
}

export const stepFactory = new StepFactory();
