'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { LearningLayout, Notice, Panel, action, control } from '../../../../components/learning-ui';
interface RecordView {
  id: string;
  kind: string;
  status: string;
  createdAt: string;
  payload: Record<string, unknown>;
  parentId: string | null;
}
export default function HarnessPage() {
  const cache = useQueryClient(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [guidance, setGuidance] = useState(''),
    [hypothesis, setHypothesis] = useState(''),
    [candidateId, setCandidate] = useState(''),
    [datasetId, setDataset] = useState(''),
    [providerJson, setProviderJson] = useState('');
  const records = useQuery({
    queryKey: ['platform-harness'],
    queryFn: () =>
      apiFetch<{
        records: RecordView[];
        configuration: { policy: unknown };
        metrics: { metrics: Record<string, number> }[];
        feedback: { id: string; correction: string }[];
      }>('/platform/harness'),
    retry: false,
    refetchInterval: 10000,
  });
  async function submit(path: string, body: unknown) {
    setBusy(true);
    setError('');
    try {
      await apiFetch(`/platform/harness/${path}`, { method: 'POST', body });
      await cache.invalidateQueries({ queryKey: ['platform-harness'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The change could not be saved.');
    } finally {
      setBusy(false);
    }
  }
  const rows = records.data?.records ?? [];
  return (
    <LearningLayout
      title="Harness governance"
      description="Review prompt improvements, authorize bounded evaluations, and control rollout. Platform administrator access and authenticator verification are required."
    >
      <a className={action} href="/console/platform">
        Platform access and authenticator
      </a>
      {(error || records.error) && <Notice error>{error || String(records.error)}</Notice>}
      <Panel>
        <h2 className="text-xl font-semibold">Provider policy</h2>
        <p>
          Credentials stay in server environment variables. This policy stores allowlisted secret
          references and routing choices.
        </p>
        <textarea
          aria-label="Provider policy JSON"
          className={control + ' min-h-64 w-full font-mono'}
          value={providerJson || JSON.stringify(records.data?.configuration?.policy ?? {}, null, 2)}
          onChange={(e) => setProviderJson(e.target.value)}
        />
        <button
          className={action}
          disabled={busy || !providerJson}
          onClick={() => {
            try {
              void submit('providers', JSON.parse(providerJson));
            } catch {
              setError('Enter valid provider policy JSON.');
            }
          }}
        >
          Activate reviewed provider policy
        </button>
      </Panel>
      <Panel>
        <h2 className="text-xl font-semibold">Aggregate usage · last seven days</h2>
        <dl>
          {Object.entries(records.data?.metrics?.[0]?.metrics ?? {}).map(([key, value]) => (
            <div key={key} className="flex justify-between gap-4">
              <dt>{key}</dt>
              <dd>{Math.round(value)}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel>
        <h2 className="text-xl font-semibold">Propose an improvement</h2>
        <button
          className={action}
          disabled={busy}
          onClick={() => void submit('proposals', { authorizeBudget: true })}
        >
          Authorize a suggestion from aggregate metrics · up to 2 attempts
        </button>
        <label className="grid gap-2">
          Hypothesis
          <input
            className={control}
            value={hypothesis}
            maxLength={2000}
            onChange={(e) => setHypothesis(e.target.value)}
          />
        </label>
        <label className="grid gap-2">
          Reviewed prompt guidance
          <textarea
            className={control}
            value={guidance}
            maxLength={6000}
            onChange={(e) => setGuidance(e.target.value)}
          />
        </label>
        <button
          className={action}
          disabled={busy || guidance.trim().length < 10 || hypothesis.trim().length < 10}
          onClick={() =>
            void submit('candidates', { guidance, hypothesis, targetMetric: 'passRate' })
          }
        >
          Save candidate
        </button>
      </Panel>
      <Panel>
        <h2 className="text-xl font-semibold">Authorize evaluation</h2>
        <button
          className={action}
          disabled={busy}
          onClick={() =>
            void submit('datasets', { title: 'Synthetic grounding and injection checks' })
          }
        >
          Create reviewed synthetic dataset
        </button>
        <label className="grid gap-2">
          Candidate
          <select
            className={control}
            value={candidateId}
            onChange={(e) => setCandidate(e.target.value)}
          >
            <option value="">Choose candidate</option>
            {rows
              .filter((r) => r.kind === 'candidate')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {String(r.payload.hypothesis)} · {r.id.slice(0, 8)}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-2">
          Dataset
          <select
            className={control}
            value={datasetId}
            onChange={(e) => setDataset(e.target.value)}
          >
            <option value="">Choose dataset</option>
            {rows
              .filter((r) => r.kind === 'dataset' && r.status === 'reviewed')
              .map((r) => (
                <option key={r.id} value={r.id}>
                  {String(r.payload.title)} · {r.id.slice(0, 8)}
                </option>
              ))}
          </select>
        </label>
        <p>
          Compare baseline and candidate on the same cases. Maximum 16 attempts, 64,000 completion
          tokens and 10 active minutes. A candidate must improve pass rate and pass every hard
          check. This does not certify production readiness.
        </p>
        <button
          className={action}
          disabled={busy || !candidateId || !datasetId}
          onClick={() =>
            void submit('evaluations', { candidateId, datasetId, authorizeBudget: true })
          }
        >
          Authorize and run evaluation
        </button>
      </Panel>
      <Panel>
        <h2 className="text-xl font-semibold">Evaluations and releases</h2>
        {rows
          .filter((r) => ['evaluation', 'release', 'provider'].includes(r.kind))
          .map((r) => (
            <article key={r.id} className="border-t border-hairline py-4 space-y-3">
              <strong>
                {r.kind} · {r.status} · {r.id.slice(0, 8)}
              </strong>
              <pre className="overflow-auto whitespace-pre-wrap text-xs">
                {JSON.stringify(r.payload, null, 2)}
              </pre>
              {r.kind === 'evaluation' && r.status === 'passed' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    className={action}
                    disabled={busy}
                    onClick={() => void submit('releases', { evaluationId: r.id, mode: 'canary' })}
                  >
                    Approve 10% canary
                  </button>
                  <button
                    className={action}
                    disabled={busy}
                    onClick={() => void submit('releases', { evaluationId: r.id, mode: 'promote' })}
                  >
                    Promote reviewed canary
                  </button>
                </div>
              )}
              {r.kind === 'release' && r.status === 'retired' && (
                <button
                  className={action}
                  disabled={busy}
                  onClick={() =>
                    void submit('releases', {
                      evaluationId: r.parentId ?? r.id,
                      releaseId: r.id,
                      mode: 'rollback',
                    })
                  }
                >
                  Restore this release
                </button>
              )}
            </article>
          ))}
      </Panel>
    </LearningLayout>
  );
}
