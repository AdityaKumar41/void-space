import { AsyncLocalStorage } from 'node:async_hooks';
import type { TextAiConfig } from './text';

export interface GenerationScope {
  operationId?: string;
  mode: 'planning' | 'approved' | 'evaluation' | 'legacy';
  textConfig?: TextAiConfig;
  imageConfig?: { url: string; model: string; key?: string; size?: string };
  guidance?: string;
  reserve: (
    provider: string,
    model: string,
    tokens: number,
    timeoutMs: number,
  ) => Promise<string | { id: string; timeoutMs: number }>;
  finish: (
    id: string,
    outcome: {
      status: 'succeeded' | 'failed';
      inputTokens: number;
      outputTokens: number;
      elapsedMs: number;
    },
  ) => Promise<void>;
}
const scopes = new AsyncLocalStorage<GenerationScope>();
export const withGenerationScope = <T>(scope: GenerationScope, execute: () => Promise<T>) =>
  scopes.run(scope, execute);
export function generationScope() {
  const scope = scopes.getStore();
  if (process.env.LEARNING_HARNESS_VERSION === '2' && !scope) {
    const error = new Error('Generation requires an approved harness step.');
    error.name = 'HarnessAuthorizationError';
    throw error;
  }
  return scope;
}
/** Gate failures must never turn into a provider retry or cloud fallback. */
export const isGenerationControlError = (error: unknown) =>
  error instanceof Error &&
  ['HarnessPause', 'HarnessConflict', 'HarnessAuthorizationError'].includes(error.name);
