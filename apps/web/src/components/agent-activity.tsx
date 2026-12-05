'use client';
import { Check, ChevronDown, CircleAlert, LoaderCircle, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
export interface AgentActivityStep {
  id: string;
  label: string;
  status: 'working' | 'complete' | 'failed';
  detail?: string;
  updatedAt?: string;
}
export function AgentActivity({
  steps,
  status,
  compact = false,
}: {
  steps: AgentActivityStep[];
  status: string;
  compact?: boolean;
}) {
  const displaySteps = steps.filter(
    (step) =>
      !step.id.startsWith('usage-') &&
      !(
        ['tool-create_lesson', 'tool-revise_lesson'].includes(step.id) &&
        steps.some((s) => s.id === 'write')
      ) &&
      !(step.id === 'tool-generate_image' && steps.some((s) => s.id === 'image')),
  );
  const [expanded, setExpanded] = useState(!['completed', 'cancelled'].includes(status)),
    working = [...steps].reverse().find((s) => s.status === 'working'),
    complete = status === 'completed',
    failed = status === 'failed';
  const [now, setNow] = useState(() => Date.now());
  const active = !['completed', 'failed', 'cancelled', 'awaiting_approval', 'expired'].includes(
    status,
  );
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const waitingLong = active && !!working?.updatedAt && now - Date.parse(working.updatedAt) > 20000;

  const title =
    status === 'awaiting_approval'
      ? 'Waiting for your approval'
      : status === 'expired'
        ? 'Approval expired'
        : status === 'cancelled'
          ? 'Generation stopped'
          : failed
            ? 'The agent needs your attention'
            : complete
              ? 'Ready for your review'
              : (working?.label ?? 'Getting started');
  return (
    <section
      className={'agent-activity ai-run-progress ' + (compact ? 'is-compact' : '')}
      aria-label="Agent activity"
    >
      <button
        className="agent-activity-summary"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span className={'agent-activity-symbol ' + (failed ? 'has-error' : '')}>
          {failed ? (
            <CircleAlert size={18} />
          ) : status === 'cancelled' ? (
            <Square size={18} />
          ) : complete ? (
            <Check size={18} />
          ) : (
            <LoaderCircle size={18} className={active ? 'animate-spin' : ''} />
          )}
        </span>
        <span>
          <strong>{title}</strong>
          <small>
            {status === 'cancelled'
              ? 'Your saved inputs remain available'
              : complete
                ? 'Your work is saved'
                : failed
                  ? 'Your request and material are saved'
                  : status === 'awaiting_approval'
                    ? 'Review the generation approval above to continue'
                    : 'Working with your request and selected material'}
          </small>
        </span>
        <ChevronDown className={expanded ? 'is-expanded' : ''} size={16} />
      </button>
      {waitingLong && (
        <p className="agent-activity-wait" role="status">
          This step is taking longer. You can leave this page and return to History; your request is
          saved.
        </p>
      )}
      {expanded && (
        <ol className="agent-activity-steps" aria-live="polite">
          {(displaySteps.length
            ? displaySteps
            : [
                {
                  id: 'queued',
                  label: failed
                    ? 'Your request could not finish'
                    : complete
                      ? 'Your work is ready'
                      : 'Waiting for the learning agent',
                  status: failed
                    ? ('failed' as const)
                    : complete
                      ? ('complete' as const)
                      : ('working' as const),
                },
              ]
          ).map((raw) => {
            const step = {
              ...raw,
              status:
                status === 'cancelled' && raw.status === 'working'
                  ? 'cancelled'
                  : failed && raw.status === 'working'
                    ? 'failed'
                    : raw.status,
            };
            return (
              <li className={step.status} key={step.id}>
                <span>
                  {step.status === 'complete' ? (
                    <Check size={13} />
                  ) : step.status === 'failed' ? (
                    <CircleAlert size={13} />
                  ) : step.status === 'cancelled' ? (
                    <Square size={13} />
                  ) : (
                    <LoaderCircle className="animate-spin" size={13} />
                  )}
                </span>
                <div>
                  <p>{step.label}</p>
                  {step.detail && <small>{step.detail}</small>}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {expanded && steps.some((s) => s.id.startsWith('usage-')) && (
        <details className="ai-execution-details">
          <summary>Model usage</summary>
          {steps
            .filter((s) => s.id.startsWith('usage-'))
            .map((s) => (
              <p key={s.id}>{s.detail}</p>
            ))}
        </details>
      )}
    </section>
  );
}
