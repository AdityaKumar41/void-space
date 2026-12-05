import { afterEach, expect, it, vi } from 'vitest';
import { generateText } from '../src/text';
import { withGenerationScope, type GenerationScope } from '../src/governance';
import { rankPassages } from '../src/retrieval';
afterEach(() => vi.unstubAllEnvs());
const config = {
  AI_TEXT_BASE_URL: 'https://primary.example/v1',
  AI_TEXT_MODEL: 'local',
  OPENROUTER_API_KEY: 'test',
  OPENROUTER_MODEL: 'fallback',
};
const response = () =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content: 'A grounded answer.' }, finish_reason: 'stop' }],
      usage: { completion_tokens: 4, prompt_tokens: 3 },
    }),
    { status: 200 },
  );
it('blocks unscoped generation before contacting any provider', async () => {
  vi.stubEnv('LEARNING_HARNESS_VERSION', '2');
  const fetch = vi.fn();
  await expect(generateText(config, { messages: [] }, fetch)).rejects.toThrow(
    'approved harness step',
  );
  expect(fetch).not.toHaveBeenCalled();
});
it('does not turn a capacity or approval failure into a fallback', async () => {
  vi.stubEnv('LEARNING_HARNESS_VERSION', '2');
  const error = Object.assign(new Error('Capacity unavailable'), { name: 'HarnessPause' }),
    fetch = vi.fn();
  const scope: GenerationScope = {
    mode: 'approved',
    reserve: async () => {
      throw error;
    },
    finish: async () => {},
  };
  await expect(
    withGenerationScope(scope, () => generateText(config, { messages: [] }, fetch)),
  ).rejects.toBe(error);
  expect(fetch).not.toHaveBeenCalled();
});
it('accounts for failed primary and successful fallback separately', async () => {
  const reserve = vi.fn(async () => crypto.randomUUID()),
    finish = vi.fn(async () => {}),
    fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValueOnce(response());
  await withGenerationScope({ mode: 'approved', reserve, finish }, () =>
    generateText(config, { messages: [], maxTokens: 100 }, fetch),
  );
  expect(reserve).toHaveBeenCalledTimes(2);
  expect(
    finish.mock.calls.map((c) => (c as unknown as [string, { status: string }])[1].status),
  ).toEqual(['failed', 'succeeded']);
});
it('retrieves Unicode passages without changing their identifiers', () => {
  const passages = [
    { id: 'a', text: 'A cube has six square faces.' },
    { id: 'b', text: 'प्रकाश पौधों के लिए आवश्यक है।' },
    { id: 'c', text: '水有三种状态。' },
  ];
  expect(rankPassages('प्रकाश', passages, 1)[0]?.id).toBe('b');
  expect(rankPassages('cube faces', passages, 1)[0]?.id).toBe('a');
});
it('uses the remaining approved time for a repair call instead of a fresh full timeout', async () => {
  const timer = vi.spyOn(AbortSignal, 'timeout');
  const finish = vi.fn(async () => {});
  try {
    await withGenerationScope(
      {
        mode: 'approved',
        reserve: async () => ({ id: 'repair-reservation', timeoutMs: 1234 }),
        finish,
      },
      () =>
        generateText(
          { ...config, OPENROUTER_API_KEY: undefined },
          { messages: [] },
          vi.fn(async () => response()),
        ),
    );
    expect(timer).toHaveBeenLastCalledWith(1234);
    expect(finish).toHaveBeenCalledWith(
      'repair-reservation',
      expect.objectContaining({ status: 'succeeded' }),
    );
  } finally {
    timer.mockRestore();
  }
});
