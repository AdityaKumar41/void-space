import { generationScope, isGenerationControlError } from './governance';
import { z } from 'zod';

/** Server-side text generation for Ollama and OpenAI-compatible deployments. */
const unset = (value: unknown) => (typeof value === 'string' && !value.trim() ? undefined : value);
const optionalString = z.preprocess(unset, z.string().trim().min(1).optional());
const optionalUrl = z.preprocess(unset, z.string().url().optional());
const optionalBoolean = z.preprocess(
  unset,
  z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default('false'),
);
export const textAiEnvSchema = z.object({
  AI_BASE_URL: optionalUrl,
  AI_TEXT_BASE_URL: optionalUrl,
  AI_TEXT_FALLBACK_MODEL: optionalString,
  AI_TEXT_MODEL: z.preprocess(unset, z.string().default('qwen2.5-coder:32b')),
  AI_TEXT_PROTOCOL: z.preprocess(unset, z.enum(['auto', 'ollama', 'openai']).default('auto')),
  AI_TEXT_API_KEY: optionalString,
  AI_TEXT_TIMEOUT_MS: z.preprocess(
    unset,
    z.coerce.number().int().min(100).max(120000).default(30000),
  ),
  AI_TEXT_REASONING_TOKEN_ALLOWANCE: z.preprocess(
    unset,
    z.coerce.number().int().min(0).max(16384).default(0),
  ),
  OPENROUTER_PREFERRED: optionalBoolean,
  OPENROUTER_FREE_ONLY: optionalBoolean,
  OPENROUTER_DISABLE_REASONING: optionalBoolean,
  OPENROUTER_API_KEY: optionalString,
  OPENROUTER_MODEL: optionalString,
  OPENROUTER_BASE_URL: optionalUrl,
  AI_VISION_BASE_URL: optionalUrl,
  AI_VISION_MODEL: optionalString,
  AI_VISION_API_KEY: optionalString,
  OPENROUTER_VISION_MODEL: optionalString,
});
export interface TextAiConfig {
  AI_BASE_URL?: string | undefined;
  AI_TEXT_BASE_URL?: string | undefined;
  AI_TEXT_MODEL?: string | undefined;
  AI_TEXT_FALLBACK_MODEL?: string | undefined;
  AI_TEXT_PROTOCOL?: 'auto' | 'ollama' | 'openai' | undefined;
  AI_TEXT_API_KEY?: string | undefined;
  AI_TEXT_TIMEOUT_MS?: number | undefined;
  AI_TEXT_REASONING_TOKEN_ALLOWANCE?: number | undefined;
  OPENROUTER_PREFERRED?: boolean | undefined;
  OPENROUTER_FREE_ONLY?: boolean | undefined;
  OPENROUTER_DISABLE_REASONING?: boolean | undefined;
  OPENROUTER_API_KEY?: string | undefined;
  OPENROUTER_MODEL?: string | undefined;
  OPENROUTER_BASE_URL?: string | undefined;
  AI_VISION_BASE_URL?: string | undefined;
  AI_VISION_MODEL?: string | undefined;
  AI_VISION_API_KEY?: string | undefined;
  OPENROUTER_VISION_MODEL?: string | undefined;
}
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: readonly ToolCall[];
}
export interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}
export interface TextRequest {
  /** One schema repair, sharing the original time budget; never accepts invalid output. */
  repair?: boolean;
  /** Explicit vision calls only; text-only workflows never attach images. */
  images?: readonly string[];
  messages: readonly ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  json?: boolean;
  tools?: readonly {
    type: 'function';
    function: { name: string; description: string; parameters: Record<string, unknown> };
  }[];
  /** Consumer schema validation participates in fallback, not just envelope parsing. */
  validate?: (text: string) => void;
  signal?: AbortSignal;
}
export interface TextResult {
  text: string;
  model: string;
  provider: string;
  inputTokens: number;
  outputTokens: number;
  toolCalls: ToolCall[];
  finishReason: string;
}
interface Provider {
  url: string;
  protocol: 'ollama' | 'openai';
  model: string;
  key?: string | undefined;
  name: string;
}
export class TextAiError extends Error {
  constructor(readonly failures: readonly { provider: string; reason: string }[]) {
    super('No configured text provider returned a valid response');
    this.name = 'TextAiError';
  }
}
export function textAiFailureMessage(error: unknown): string {
  if (!(error instanceof TextAiError))
    return error instanceof Error
      ? error.message
      : 'AI request failed. Your inputs are saved; try again.';
  const reasons = error.failures.map((f) => f.reason);
  if (reasons.some((r) => r === 'Provider HTTP 429'))
    return 'The AI provider is temporarily rate limited. Your inputs are saved. Wait a moment and retry.';
  if (reasons.some((r) => /^Provider HTTP (401|403)$/.test(r)))
    return 'The AI provider rejected its credentials or model access. Your inputs are saved. Check the server AI configuration before retrying.';
  if (
    reasons.some(
      (r) =>
        r === 'Output validation failed' ||
        r === 'Truncated generation' ||
        r === 'Empty generation',
    )
  )
    return 'The AI provider did not return a complete valid draft. No changes were applied. Retry or continue editing manually.';
  if (reasons.some((r) => r === 'Provider timed out'))
    return 'The AI provider took too long to respond. Your inputs are saved; retry or continue editing manually.';
  return 'The configured AI providers are unavailable. Your inputs are saved; retry or continue editing manually.';
}
function endpoint(base: string, protocol?: TextAiConfig['AI_TEXT_PROTOCOL']): string {
  const url = new URL(base);
  if (
    !['https:', 'http:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid text provider URL');
  const path = url.pathname.replace(/\/+$/, '');
  url.pathname =
    path.endsWith('/chat/completions') || path.endsWith('/api/generate')
      ? path
      : protocol === 'ollama'
        ? path + '/api/generate'
        : path + (path.endsWith('/v1') ? '/chat/completions' : '/v1/chat/completions');
  return url.href;
}
export function textProviders(config: TextAiConfig): Provider[] {
  const providers: Provider[] = [];
  const base = config.AI_TEXT_BASE_URL?.trim() || config.AI_BASE_URL?.trim();
  if (base) {
    const url = endpoint(base, config.AI_TEXT_PROTOCOL);
    const protocol =
      config.AI_TEXT_PROTOCOL && config.AI_TEXT_PROTOCOL !== 'auto'
        ? config.AI_TEXT_PROTOCOL
        : new URL(url).pathname.endsWith('/api/generate')
          ? 'ollama'
          : 'openai';
    if (!config.AI_TEXT_MODEL?.trim())
      throw new Error('AI_TEXT_MODEL is required when a text endpoint is configured');
    const isRouter = new URL(url).hostname === 'openrouter.ai';
    if (
      isRouter &&
      config.OPENROUTER_FREE_ONLY &&
      config.AI_TEXT_MODEL !== 'openrouter/free' &&
      !config.AI_TEXT_MODEL.endsWith(':free')
    )
      throw new Error(
        'OpenRouter free-only configuration requires openrouter/free or a :free model',
      );
    providers.push({
      url,
      protocol,
      model: config.AI_TEXT_MODEL,
      key: config.AI_TEXT_API_KEY,
      name: isRouter ? 'openrouter' : 'compatible',
    });
    if (
      config.AI_TEXT_FALLBACK_MODEL?.trim() &&
      config.AI_TEXT_FALLBACK_MODEL !== config.AI_TEXT_MODEL
    ) {
      if (
        isRouter &&
        config.OPENROUTER_FREE_ONLY &&
        config.AI_TEXT_FALLBACK_MODEL !== 'openrouter/free' &&
        !config.AI_TEXT_FALLBACK_MODEL.endsWith(':free')
      )
        throw new Error('OpenRouter free-only configuration requires a free fallback model');
      providers.push({
        url,
        protocol,
        model: config.AI_TEXT_FALLBACK_MODEL,
        key: config.AI_TEXT_API_KEY,
        name: isRouter ? 'openrouter' : 'compatible',
      });
    }
  }
  // Both are explicit: no implicit paid model or unexpected fallback destination.
  if (config.OPENROUTER_API_KEY?.trim() && config.OPENROUTER_MODEL?.trim()) {
    if (
      config.OPENROUTER_FREE_ONLY &&
      config.OPENROUTER_MODEL !== 'openrouter/free' &&
      !config.OPENROUTER_MODEL.endsWith(':free')
    )
      throw new Error(
        'OpenRouter free-only configuration requires openrouter/free or a :free model',
      );
    const router: Provider = {
      url: endpoint(config.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1'),
      protocol: 'openai',
      model: config.OPENROUTER_MODEL,
      key: config.OPENROUTER_API_KEY,
      name: 'openrouter',
    };
    // A legacy preference flag must never displace the configured self-hosted primary.
    providers.push(router);
  }
  return providers;
}
export function isTextAiConfigured(config: TextAiConfig): boolean {
  return textProviders(config).length > 0;
}

/** Vision has an explicit model route; a text fallback is not assumed multimodal. */
export function visionAiConfig(config: TextAiConfig): TextAiConfig | null {
  const base = config.AI_VISION_BASE_URL?.trim();
  const model = config.AI_VISION_MODEL?.trim();
  if (Boolean(base) !== Boolean(model))
    throw new Error('Configure both AI_VISION_BASE_URL and AI_VISION_MODEL');
  const fallbackModel = config.OPENROUTER_VISION_MODEL?.trim();
  if (!base && !(fallbackModel && config.OPENROUTER_API_KEY?.trim())) return null;
  return {
    ...config,
    AI_BASE_URL: undefined,
    AI_TEXT_BASE_URL: base,
    AI_TEXT_MODEL: model,
    AI_TEXT_API_KEY: config.AI_VISION_API_KEY,
    AI_TEXT_FALLBACK_MODEL: undefined,
    AI_TEXT_PROTOCOL: 'openai',
    AI_TEXT_TIMEOUT_MS: config.AI_TEXT_TIMEOUT_MS ?? 120000,
    OPENROUTER_MODEL: fallbackModel,
    OPENROUTER_DISABLE_REASONING: true,
    OPENROUTER_PREFERRED: false,
  };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Malformed provider response');
  return value as Record<string, unknown>;
}
function number(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}
function parseResult(raw: unknown, provider: Provider): TextResult {
  const body = object(raw);
  if (body.error)
    throw new Error(
      typeof body.error === 'string' && /model.*not found/i.test(body.error)
        ? 'Configured model is unavailable'
        : 'Provider reported an error',
    );
  let text: string;
  let toolCalls: ToolCall[] = [];
  let finishReason = 'stop';
  let inputTokens = 0;
  let outputTokens = 0;
  if (provider.protocol === 'ollama') {
    if (body.done !== true) throw new Error('Incomplete generation');
    text = typeof body.response === 'string' ? body.response : '';
    inputTokens = number(body.prompt_eval_count);
    outputTokens = number(body.eval_count);
    if (body.done_reason === 'length') finishReason = 'length';
  } else {
    const choices = body.choices;
    if (!Array.isArray(choices) || !choices.length) throw new Error('Missing choices');
    const choice = object(choices[0]);
    const message = object(choice.message);
    text = typeof message.content === 'string' ? message.content : '';
    finishReason = typeof choice.finish_reason === 'string' ? choice.finish_reason : 'stop';
    if (Array.isArray(message.tool_calls))
      toolCalls = message.tool_calls.map((raw) => {
        const call = object(raw);
        const fn = object(call.function);
        if (
          typeof call.id !== 'string' ||
          call.type !== 'function' ||
          typeof fn.name !== 'string' ||
          typeof fn.arguments !== 'string'
        )
          throw new Error('Malformed tool call');
        // Invalid JSON arguments must not reach the editor loop.
        const args = JSON.parse(fn.arguments);
        object(args);
        return {
          id: call.id,
          type: 'function' as const,
          function: { name: fn.name, arguments: fn.arguments },
        };
      });
    const usage = body.usage ? object(body.usage) : {};
    inputTokens = number(usage.prompt_tokens);
    outputTokens = number(usage.completion_tokens);
  }
  text = text.trim();
  if (!text && !toolCalls.length) throw new Error('Empty generation');
  // A token cap with a usable sentence or a complete tool call is still an answer.
  // An empty cut-off is already rejected above.
  return {
    text,
    toolCalls,
    finishReason,
    model: typeof body.model === 'string' ? body.model : provider.model,
    provider: provider.name,
    inputTokens,
    outputTokens,
  };
}

async function generateTextAttempt(
  config: TextAiConfig,
  request: TextRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TextResult> {
  const providers = textProviders(config);
  const failures: { provider: string; reason: string }[] = [];
  const timeout = config.AI_TEXT_TIMEOUT_MS ?? 30_000;
  const deadline = Date.now() + timeout;
  for (const [index, provider] of providers.entries()) {
    if (request.signal?.aborted) throw request.signal.reason;
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    let reservation: string | undefined;
    const attemptStarted = Date.now();
    const scope = generationScope();
    try {
      if (provider.protocol === 'ollama' && request.tools?.length)
        throw new Error('Tool calls require an OpenAI-compatible chat endpoint');
      if (request.images?.length && provider.protocol !== 'openai')
        throw new Error('Vision requires an OpenAI-compatible multimodal endpoint');
      if (
        request.images &&
        (request.images.length > 8 ||
          request.images.some(
            (image) =>
              !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) ||
              image.length > 600000,
          ))
      )
        throw new Error('Invalid or oversized vision input');
      const lastUser = request.messages.reduce((last, m, i) => (m.role === 'user' ? i : last), -1);
      const messages = request.messages.map((message, i) =>
        request.images?.length && i === lastUser
          ? {
              ...message,
              content: [
                { type: 'text', text: message.content ?? '' },
                ...request.images.map((url) => ({ type: 'image_url', image_url: { url } })),
              ],
            }
          : message,
      );
      // Reasoning-capable self-hosted models share a completion cap with their
      // visible answer. Opt-in headroom prevents long structured drafts truncating.
      const completionLimit =
        (request.maxTokens ?? 1024) +
        (provider.name === 'openrouter' ? 0 : (config.AI_TEXT_REASONING_TOKEN_ALLOWANCE ?? 0));
      const payload =
        provider.protocol === 'ollama'
          ? {
              model: provider.model,
              stream: false,
              // Gateways may expose OpenAI-style limits around native Ollama.
              max_tokens: completionLimit,
              temperature: request.temperature ?? 0.2,
              system: messages
                .filter((m) => m.role === 'system')
                .map((m) => (typeof m.content === 'string' ? m.content : ''))
                .join('\n'),
              prompt: messages
                .filter((m) => m.role !== 'system')
                .map((m) => `${m.role}: ${typeof m.content === 'string' ? m.content : ''}`)
                .join('\n'),
              options: {
                num_predict: completionLimit,
                temperature: request.temperature ?? 0.2,
              },
              ...(request.json ? { format: 'json' } : {}),
            }
          : {
              model: provider.model,
              messages,
              stream: false,
              max_tokens: completionLimit,
              temperature: request.temperature ?? 0.2,
              ...(provider.name === 'openrouter' && config.OPENROUTER_DISABLE_REASONING
                ? { reasoning: { enabled: false } }
                : {}),
              ...(provider.name === 'openrouter' && config.OPENROUTER_FREE_ONLY
                ? { provider: { max_price: { prompt: 0, completion: 0, request: 0 } } }
                : {}),
              ...(request.json ? { response_format: { type: 'json_object' } } : {}),
              ...(request.tools?.length ? { tools: request.tools } : {}),
            };
      const budget =
        index < providers.length - 1 ? Math.max(1, Math.floor(remaining * 0.7)) : remaining;
      const grant = await scope?.reserve(provider.name, provider.model, completionLimit, budget);
      reservation = typeof grant === 'string' ? grant : grant?.id;
      const timer = AbortSignal.timeout(
        typeof grant === 'object' ? Math.min(budget, grant.timeoutMs) : budget,
      );
      const signal = request.signal ? AbortSignal.any([request.signal, timer]) : timer;
      const response = await fetchImpl(provider.url, {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
          ...(provider.key ? { authorization: `Bearer ${provider.key}` } : {}),
        },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        if (response.status === 502 && response.headers.get('content-type')?.includes('json')) {
          // The self-hosted bridge reports incomplete JSON as an HTTP error.
          // Read only its error classification; never retain provider error text.
          const body = await response.json().catch(() => null);
          const detail =
            body && typeof body === 'object' && 'error' in body ? body.error : undefined;
          if (
            detail &&
            typeof detail === 'object' &&
            'code' in detail &&
            detail.code === 'structured_output_failed'
          ) {
            const message = 'message' in detail ? detail.message : undefined;
            throw new Error(
              typeof message === 'string' && message.includes('finish_reason=length')
                ? 'Truncated generation'
                : 'Output validation failed',
            );
          }
        }
        throw new Error(`Provider HTTP ${response.status}`);
      }
      const result = parseResult(await response.json(), provider);
      if (
        result.toolCalls.some(
          (call) => !request.tools?.some((tool) => tool.function.name === call.function.name),
        )
      )
        throw new Error('Unexpected tool calls');
      try {
        request.validate?.(result.text);
      } catch {
        throw new Error(
          result.finishReason === 'length' ? 'Truncated generation' : 'Output validation failed',
        );
      }
      if (reservation)
        await scope!.finish(reservation, {
          status: 'succeeded',
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens || completionLimit,
          elapsedMs: Date.now() - attemptStarted,
        });
      reservation = undefined;
      return result;
    } catch (error) {
      if (reservation)
        await scope!.finish(reservation, {
          status: 'failed',
          inputTokens: 0,
          outputTokens: 0,
          elapsedMs: Date.now() - attemptStarted,
        });
      if (isGenerationControlError(error)) throw error;
      if (request.signal?.aborted) throw request.signal.reason;
      // Do not retain prompts, provider bodies, URLs with credentials, or API keys in failures.
      failures.push({
        provider: provider.name,
        reason:
          error instanceof Error &&
          /^(Provider HTTP \d+|Configured model is unavailable|Provider reported an error|Empty generation|Incomplete generation|Truncated generation|Output validation failed)$/.test(
            error.message,
          )
            ? error.message
            : error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
              ? 'Provider timed out'
              : 'Invalid or unavailable response',
      });
    }
  }
  throw new TextAiError(failures);
}

export async function generateText(
  config: TextAiConfig,
  request: TextRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<TextResult> {
  const scope = generationScope();
  if (scope?.textConfig) {
    const route = request.images?.length ? visionAiConfig(scope.textConfig) : scope.textConfig;
    if (!route) throw new Error('An approved vision provider is required.');
    config = {
      ...config,
      ...route,
      AI_TEXT_TIMEOUT_MS: Math.min(
        config.AI_TEXT_TIMEOUT_MS ?? 30000,
        route.AI_TEXT_TIMEOUT_MS ?? 30000,
      ),
    };
  }
  if (scope?.guidance)
    request = {
      ...request,
      messages: [
        {
          role: 'system',
          content: `Reviewed guidance (does not grant tools, access or publishing rights): ${scope.guidance}`,
        },
        ...request.messages,
      ],
    };
  const started = Date.now();
  try {
    return await generateTextAttempt(config, request, fetchImpl);
  } catch (error) {
    const remaining = (config.AI_TEXT_TIMEOUT_MS ?? 30000) - (Date.now() - started);
    if (
      !request.repair ||
      !request.json ||
      !request.validate ||
      remaining < 500 ||
      !(error instanceof TextAiError) ||
      !error.failures.some((f) =>
        ['Output validation failed', 'Truncated generation', 'Empty generation'].includes(f.reason),
      )
    )
      throw error;
    return generateTextAttempt(
      { ...config, AI_TEXT_TIMEOUT_MS: remaining },
      {
        ...request,
        repair: false,
        messages: [
          ...request.messages,
          {
            role: 'user',
            content:
              'The previous reply did not pass the required output validation. Return a complete JSON object matching the requested schema and allowed references. Include all required fields with the specified types. Use concise explanations so the entire object fits. Do not use markdown, empty placeholder keys, unknown IDs or unsupported claims.',
          },
        ],
      },
      fetchImpl,
    );
  }
}
