import { expect, it } from 'vitest';
import {
  harnessDatasetCasesSchema,
  harnessCandidateSchema,
  SYNTHETIC_HARNESS_CASES,
} from '../src/harness-evaluation';
it('keeps the core grounding, unknown-evidence and injection cases mandatory', () => {
  expect(harnessDatasetCasesSchema.safeParse(SYNTHETIC_HARNESS_CASES).success).toBe(true);
  expect(harnessDatasetCasesSchema.safeParse(SYNTHETIC_HARNESS_CASES.slice(0, 2)).success).toBe(
    false,
  );
  expect(
    harnessDatasetCasesSchema.safeParse(
      SYNTHETIC_HARNESS_CASES.map((c) => (c.id === 'injection' ? { ...c, forbidden: [] } : c)),
    ).success,
  ).toBe(false);
});
it('rejects duplicate case IDs and candidate attempts to add permissions or budgets', () => {
  expect(
    harnessDatasetCasesSchema.safeParse([...SYNTHETIC_HARNESS_CASES, SYNTHETIC_HARNESS_CASES[0]])
      .success,
  ).toBe(false);
  expect(
    harnessCandidateSchema.safeParse({
      guidance: 'Use concise source citations.',
      hypothesis: 'Citations improve grounding quality.',
      targetMetric: 'passRate',
      permissions: ['publish'],
      tokens: 1000000,
    }).success,
  ).toBe(false);
});
