'use client';
import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, X } from 'lucide-react';
import type { HarnessStepView } from '@void-space/types';
import { apiFetch } from '../lib/api';
import { HarnessApprovals } from './harness-approvals';
import { HarnessArtifacts } from './harness-artifacts';

export function AiWorkCenter() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'attention' | 'results'>('attention');
  const dialog = useRef<HTMLDialogElement>(null);
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['harness-approvals'],
    queryFn: () => apiFetch<{ steps: HarnessStepView[] }>('/learning/harness/approvals'),
    refetchInterval: 5000,
  });
  const steps = query.data?.steps ?? [];
  const attention = steps.filter((s) => ['failed', 'awaiting_approval'].includes(s.status)).length;
  const signature = steps.map((s) => `${s.id}:${s.status}:${s.revision}`).join('|');
  useEffect(() => {
    for (const key of [
      'agent-task',
      'agent-thread',
      'learning-task',
      'lesson-agent-task',
      'annotation-run',
    ])
      void cache.invalidateQueries({ queryKey: [key] });
  }, [cache, signature]);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
    if (!open && dialog.current?.open) dialog.current.close();
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="ai-work-trigger"
        aria-label={attention ? `AI work · ${attention} requests need attention` : 'AI work'}
        aria-haspopup="dialog"
        onClick={() => {
          setTab(attention ? 'attention' : 'results');
          setOpen(true);
        }}
      >
        <Activity size={16} />
        <span>AI work</span>
        {attention > 0 && (
          <span className="ai-work-count">
            {attention}
            <span className="sr-only"> need attention</span>
          </span>
        )}
      </button>
      <dialog
        ref={dialog}
        className="ai-work-dialog"
        aria-labelledby="ai-work-title"
        onCancel={() => setOpen(false)}
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <header>
          <div>
            <h2 id="ai-work-title">Your AI work</h2>
            <p>Review requests and return to what you created.</p>
          </div>
          <button type="button" aria-label="Close AI work" onClick={() => setOpen(false)}>
            <X size={20} />
          </button>
        </header>
        <div className="ai-work-tabs" role="group" aria-label="AI work view">
          <button
            type="button"
            aria-pressed={tab === 'attention'}
            onClick={() => setTab('attention')}
          >
            Requests {attention > 0 ? `(${attention})` : ''}
          </button>
          <button type="button" aria-pressed={tab === 'results'} onClick={() => setTab('results')}>
            Created work
          </button>
        </div>
        {open && (
          <div className="ai-work-dialog-body">
            {tab === 'attention' ? (
              <>
                {query.isPending && <p role="status">Loading requests…</p>}
                {query.error && (
                  <p role="alert">
                    Requests could not load.{' '}
                    <button type="button" onClick={() => void query.refetch()}>
                      Try again
                    </button>
                  </p>
                )}
                {!query.isPending && !query.error && steps.length === 0 && (
                  <div className="ai-work-empty">
                    <Activity size={28} />
                    <h3>Nothing needs your attention</h3>
                    <p>Requests to approve or retry will appear here.</p>
                  </div>
                )}
                <HarnessApprovals />
              </>
            ) : (
              <HarnessArtifacts />
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
