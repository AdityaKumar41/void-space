'use client';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { HarnessStepView } from '@void-space/types';
import { apiFetch } from '../lib/api';

/** One shared inbox covers chat, lesson drafts, annotations and source illustrations. */
export function HarnessApprovals({ runId }: { runId?: string }) {
  const cache = useQueryClient(),
    [busy, setBusy] = useState<string | null>(null),
    [error, setError] = useState('');
  const query = useQuery({
    queryKey: ['harness-approvals'],
    queryFn: () => apiFetch<{ steps: HarnessStepView[] }>('/learning/harness/approvals'),
    refetchInterval: 5000,
  });
  const steps = (query.data?.steps ?? []).filter(
    (step) =>
      !runId || (step.runId === runId && ['failed', 'awaiting_approval'].includes(step.status)),
  );
  const executionState = steps
    .map((step) => `${step.runId}:${step.id}:${step.status}:${step.revision}`)
    .join('|');
  useEffect(() => {
    // A retry can be approved in another tab or workspace. Terminal chat queries
    // must wake up when the shared execution inbox changes.
    void cache.invalidateQueries({ queryKey: ['agent-task'] });
    void cache.invalidateQueries({ queryKey: ['agent-thread'] });
    void cache.invalidateQueries({ queryKey: ['learning-task'] });
  }, [cache, executionState]);
  if (!steps.length) return null;
  async function decide(step: HarnessStepView, decision: 'approve' | 'reject' | 'refresh') {
    setBusy(step.id);
    setError('');
    try {
      await apiFetch(
        `/learning/agent/runs/${step.runId}/steps/${step.id}/${decision === 'refresh' ? 'refresh' : 'approval'}`,
        {
          method: 'POST',
          body:
            decision === 'refresh'
              ? {}
              : {
                  decision,
                  revision: step.revision,
                  manifestHash: step.manifestHash,
                  requestKey: crypto.randomUUID(),
                },
        },
      );
      await cache.invalidateQueries({ queryKey: ['harness-approvals'] });
      await cache.invalidateQueries({ queryKey: ['learning-task'] });
      await cache.invalidateQueries({ queryKey: ['agent-task'] });
      await cache.invalidateQueries({ queryKey: ['agent-thread'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The decision could not be saved. Try again.');
    } finally {
      setBusy(null);
    }
  }
  return (
    <aside aria-label="Generation requests" className="ai-approval-list">
      {error && <p role="alert">{error}</p>}
      {steps.map((step) => (
        <article key={step.id} className="ai-approval-card">
          <header>
            <span>
              {step.status === 'failed'
                ? 'This step needs a retry'
                : step.status === 'awaiting_approval'
                  ? 'Your approval is needed'
                  : 'Generation in progress'}
            </span>
            <strong>
              {(
                {
                  create_lesson: 'Create lesson',
                  revise_lesson: 'Revise lesson',
                  generate_image: 'Generate illustration',
                  label_model: 'Propose model labels',
                  respond: 'Prepare a response',
                } as Record<string, string>
              )[step.kind] ?? 'AI request'}
            </strong>
          </header>
          <p className="ai-approval-summary">{step.manifest.summary}</p>
          {step.error && (
            <p className="ai-inline-error" role="alert">
              {step.error}
            </p>
          )}
          <details className="ai-execution-details">
            <summary>Sources, providers & limits</summary>
            <ul>
              {step.manifest.providers.map((p, i) => (
                <li key={i}>
                  {p.purpose}: {p.model} · {p.origin}
                </li>
              ))}
            </ul>
            {step.manifest.sources.length > 0 && (
              <p>Sources: {step.manifest.sources.map((s) => s.title).join(', ')}</p>
            )}
            <p>
              Up to {step.manifest.budget.maxAttempts} attempts ·{' '}
              {step.manifest.budget.maxTokens.toLocaleString()} completion tokens ·{' '}
              {Math.round(step.manifest.budget.maxActiveMs / 1000)} active seconds
              {step.manifest.budget.images ? ' · 1 image' : ''}. Expires{' '}
              {new Date(step.expiresAt).toLocaleString()}.
            </p>
          </details>
          <footer>
            {step.status === 'awaiting_approval' && (
              <>
                <button
                  type="button"
                  className="ai-primary"
                  disabled={busy !== null || new Date(step.expiresAt) <= new Date()}
                  onClick={() => void decide(step, 'approve')}
                >
                  Approve generation
                </button>
                <button
                  type="button"
                  className="ai-secondary"
                  disabled={busy !== null}
                  onClick={() => void decide(step, 'reject')}
                >
                  Reject and stop
                </button>
              </>
            )}
            {['failed', 'awaiting_approval'].includes(step.status) && (
              <button
                type="button"
                className={step.status === 'failed' ? 'ai-primary' : 'ai-secondary'}
                disabled={busy !== null}
                onClick={() => void decide(step, 'refresh')}
              >
                {step.status === 'failed' ? 'Prepare retry approval' : 'Refresh request'}
              </button>
            )}
            {['approved', 'running'].includes(step.status) && (
              <p role="status">
                {step.status === 'running' ? 'Generating…' : 'Waiting for capacity…'}
              </p>
            )}
          </footer>
        </article>
      ))}
    </aside>
  );
}
