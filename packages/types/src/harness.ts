import { z } from 'zod';
export const HARNESS_LIMITS = Object.freeze({
  steps: 6,
  attempts: 16,
  tokens: 64000,
  activeMs: 600000,
  approvalMs: 86400000,
  textConcurrency: 4,
  imageConcurrency: 1,
});
export const harnessActionSchema = z.enum([
  'respond',
  'create_lesson',
  'revise_lesson',
  'find_lessons',
  'find_models',
  'label_model',
  'generate_image',
  'plan_generate',
  'plan_annotate',
  'mentor_answer',
  'asset_enrich',
]);
export type HarnessAction = z.infer<typeof harnessActionSchema>;
export const generationActions: readonly string[] = [
  'respond',
  'create_lesson',
  'revise_lesson',
  'label_model',
  'generate_image',
  'plan_generate',
  'plan_annotate',
  'mentor_answer',
  'asset_enrich',
];
export const approvalDecisionSchema = z
  .object({
    decision: z.enum(['approve', 'reject']),
    revision: z.number().int().min(0),
    manifestHash: z.string().regex(/^[a-f0-9]{64}$/),
    requestKey: z.string().uuid(),
  })
  .strict();
export const providerPolicySchema = z
  .object({
    textBaseUrl: z.string().url(),
    textModel: z.string().min(1).max(160),
    textSecretRef: z.enum(['AI_TEXT_API_KEY']),
    visionBaseUrl: z.string().url().optional(),
    visionModel: z.string().max(160).optional(),
    visionSecretRef: z.enum(['AI_VISION_API_KEY']).optional(),
    imageUrl: z.string().url().optional(),
    imageModel: z.string().max(160).optional(),
    imageSecretRef: z.enum(['AI_IMAGE_API_KEY']).optional(),
    reasoningAllowance: z.number().int().min(0).max(16384).default(0),
    cloudFallback: z.boolean().default(true),
    imageSize: z.enum(['512x512', '768x768', '1024x1024']).default('1024x1024'),
  })
  .strict();
export type ProviderPolicy = z.infer<typeof providerPolicySchema>;
export const harnessFeedbackSchema = z
  .object({
    rating: z.union([z.literal(-1), z.literal(1)]),
    reason: z.string().max(2000).default(''),
    correction: z.string().max(8000).default(''),
    consent: z.boolean().default(false),
  })
  .strict();
export interface HarnessManifest {
  action: string;
  summary: string;
  sources: { id: string; title: string; version: string }[];
  configurationVersion: string;
  providers: { purpose: string; model: string; origin: string }[];
  cloudFallback: boolean;
  budget: { maxAttempts: number; maxTokens: number; maxActiveMs: number; images: number };
}
export interface HarnessStepView {
  id: string;
  runId: string;
  kind: string;
  revision: number;
  status: string;
  manifestHash: string;
  manifest: HarnessManifest;
  expiresAt: string;
  error: string | null;
  result?: Record<string, unknown> | null;
}
export interface HarnessRunView {
  id: string;
  status: string;
  workflowVersion: number;
  steps: HarnessStepView[];
  artifacts: {
    id: string;
    kind: string;
    referenceId: string | null;
    reviewStatus: string;
    result: Record<string, unknown>;
  }[];
}
export function canonicalHarnessValue(value: unknown): string {
  if (Array.isArray(value)) return '[' + value.map(canonicalHarnessValue).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.entries(value)
        .filter(([, v]) => v !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, v]) => JSON.stringify(k) + ':' + canonicalHarnessValue(v))
        .join(',') +
      '}'
    );
  return JSON.stringify(value) ?? 'null';
}
