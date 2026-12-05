'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, API_PUBLIC_BASE } from '../lib/api';
import { control } from './learning-ui';
interface Artifact {
  id: string;
  kind: string;
  createdAt?: string;
  referenceId: string | null;
  reviewStatus: string;
  result: {
    definition?: { title: string; summary: string; durationMinutes: number };
    answer?: string;
    message?: string;
    sourceId?: string;
    planId?: string;
    image?: boolean;
    qualityReview?: { issues: string[]; method: string };
  };
}
export function HarnessArtifacts() {
  const cache = useQueryClient(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [consent, setConsent] = useState(false),
    [reason, setReason] = useState(''),
    [correction, setCorrection] = useState('');
  const query = useQuery({
    queryKey: ['harness-artifacts'],
    queryFn: () => apiFetch<{ artifacts: Artifact[] }>('/learning/harness/artifacts'),
    refetchInterval: 5000,
  });
  const feedback = useQuery({
    queryKey: ['harness-feedback'],
    queryFn: () =>
      apiFetch<{ feedback: { id: string; consent: boolean; revokedAt: string | null }[] }>(
        '/learning/harness/feedback',
      ),
  });
  const artifacts = query.data?.artifacts ?? [];
  if (!artifacts.length)
    return (
      <div className="ai-work-empty">
        {query.isPending ? (
          <p role="status">Loading your work…</p>
        ) : query.error ? (
          <p role="alert">
            Created work could not load.{' '}
            <button onClick={() => void query.refetch()}>Try again</button>
          </p>
        ) : (
          <>
            <h3>Your creations will appear here</h3>
            <p>Start a conversation to create a lesson or illustration.</p>
          </>
        )}
      </div>
    );
  async function action(id: string, path: string, body: unknown) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/learning/harness/artifacts/${id}/${path}`, { method: 'POST', body });
      await cache.invalidateQueries({ queryKey: ['harness-artifacts'] });
      await cache.invalidateQueries({ queryKey: ['harness-feedback'] });
      if (path === 'feedback') {
        setConsent(false);
        setReason('');
        setCorrection('');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your review.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <aside className="harness-inbox" aria-label="Generation results">
      <div className="ai-created-work">
        {error && <p role="alert">{error}</p>}
        <details className="ai-feedback-options">
          <summary>Feedback & privacy options</summary>
          <label>
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />{' '}
            Allow this feedback to be considered for a reviewed evaluation example. Private content
            is excluded by default.
          </label>
          <label className="grid gap-2">
            Optional feedback reason
            <input
              className={control}
              maxLength={2000}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
          <label className="grid gap-2">
            Optional correction for the draft you rate
            <textarea
              className={control}
              maxLength={8000}
              value={correction}
              onChange={(e) => setCorrection(e.target.value)}
            />
          </label>
        </details>
        {feedback.data?.feedback
          .filter((f) => f.consent && !f.revokedAt)
          .map((f) => (
            <button
              className="agent-pill"
              key={f.id}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await apiFetch(`/learning/harness/feedback/${f.id}/consent`, {
                    method: 'DELETE',
                  });
                  await cache.invalidateQueries({ queryKey: ['harness-feedback'] });
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Could not revoke consent.');
                } finally {
                  setBusy(false);
                }
              }}
            >
              Revoke example consent · {f.id.slice(0, 8)}
            </button>
          ))}
        {artifacts.map((a) => (
          <article className="harness-approval" key={a.id}>
            {a.result.definition?.title && <h3>{a.result.definition.title}</h3>}
            <strong>
              {(
                {
                  create_lesson: 'Lesson draft',
                  revise_lesson: 'Lesson revision',
                  generate_image: 'Illustration',
                  label_model: 'Model labels',
                  respond: 'AI response',
                } as Record<string, string>
              )[a.kind] ?? 'Created material'}{' '}
              · {a.reviewStatus === 'reviewed' ? 'Reviewed' : 'Needs review'}
            </strong>
            {a.createdAt && (
              <time dateTime={a.createdAt}>
                {new Date(a.createdAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </time>
            )}
            {a.result.answer && <p style={{ whiteSpace: 'pre-wrap' }}>{a.result.answer}</p>}
            {a.result.image && a.referenceId && (
              <img
                alt="Generated illustration awaiting factual review"
                src={`${API_PUBLIC_BASE}/learning/sources/${a.referenceId}/file`}
                className="max-h-64 max-w-full object-contain"
              />
            )}
            {a.result.qualityReview && (
              <details className="ai-execution-details">
                <summary>Draft review notes</summary>
                <p>{a.result.qualityReview.method}</p>
                <ul>
                  {a.result.qualityReview.issues.map((issue, i) => (
                    <li key={i}>{issue}</li>
                  ))}
                </ul>
              </details>
            )}
            {a.result.planId && (
              <a className="agent-pill" href={`/console/learn/drafts/${a.result.planId}`}>
                Review lesson
              </a>
            )}
            <div className="harness-actions">
              <button
                className="agent-pill"
                disabled={busy || a.reviewStatus === 'reviewed'}
                onClick={() => void action(a.id, 'review', { confirmed: true })}
              >
                I reviewed this draft
              </button>
              <button
                className="agent-pill"
                disabled={busy}
                onClick={() =>
                  void action(a.id, 'feedback', { rating: 1, consent, reason, correction })
                }
              >
                Helpful
              </button>
              <button
                className="agent-pill"
                disabled={busy}
                onClick={() =>
                  void action(a.id, 'feedback', { rating: -1, consent, reason, correction })
                }
              >
                Needs improvement
              </button>
            </div>
          </article>
        ))}
      </div>
    </aside>
  );
}
