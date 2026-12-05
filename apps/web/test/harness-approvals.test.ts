import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { expect, it } from 'vitest';
import { HarnessApprovals } from '../src/components/harness-approvals';
it('places only the selected run’s request in its conversation and keeps diagnostics in a disclosure', () => {
  const client = new QueryClient();
  const step = (runId: string, summary: string) => ({
    id: runId + '-step',
    runId,
    status: 'failed',
    revision: 0,
    manifestHash: 'hash',
    expiresAt: '2099-01-01T00:00:00Z',
    kind: 'create_lesson',
    manifest: {
      summary,
      providers: [{ purpose: 'text', model: 'test-model', origin: 'https://example.test' }],
      sources: [],
      budget: { maxAttempts: 4, maxTokens: 32000, maxActiveMs: 180000, images: 0 },
    },
  });
  client.setQueryData(['harness-approvals'], {
    steps: [step('current', 'Current lesson request'), step('other', 'Unrelated private request')],
  });
  const html = renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client },
      createElement(HarnessApprovals, { runId: 'current' }),
    ),
  );
  expect(html).toContain('Current lesson request');
  expect(html).not.toContain('Unrelated private request');
  expect(html).toContain('Prepare retry approval');
  expect(html).toContain('<details class="ai-execution-details">');
  expect(html).not.toContain('<details open');
  client.clear();
});
