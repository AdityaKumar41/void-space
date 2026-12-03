import { expect, it } from 'vitest';
import { assertJsonBudget } from '../src/lib/json-budget';
import { createTestApp } from './helpers';

it('accepts normal nested learning and spatial payloads', () => {
  expect(() =>
    assertJsonBudget({
      steps: Array.from({ length: 100 }, () => ({ id: 'step', choices: [1, 2, 3] })),
    }),
  ).not.toThrow();
});

it('rejects oversized HTTP collections before route schemas validate them', async () => {
  const { app, close } = await createTestApp();
  try {
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/individuals',
      payload: { name: Array(1001).fill({ invalid: true }) },
    });
    expect(response.statusCode).toBe(413);
    expect(response.json().code).toBe('PAYLOAD_TOO_COMPLEX');
  } finally {
    await close();
  }
});

it('rejects oversized arrays, records, deeply nested and aggregate payloads before schema validation', () => {
  let nested: unknown = null;
  for (let i = 0; i < 34; i++) nested = { nested };
  for (const value of [
    Array(1001).fill(null),
    Object.fromEntries(Array.from({ length: 1001 }, (_, i) => [i, null])),
    nested,
    Array.from({ length: 100 }, () => Array(100).fill(null)),
  ]) {
    expect(() => assertJsonBudget(value)).toThrow('JSON payload is too complex');
  }
});
