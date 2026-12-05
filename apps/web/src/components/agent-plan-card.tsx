'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, ClipboardList, MessageCircleQuestion } from 'lucide-react';
import { AgentResponse } from './agent-response';
export const actionNames: Record<string, string> = {
  create_lesson: 'Draft your lesson',
  revise_lesson: 'Prepare lesson changes',
  find_lessons: 'Find saved lessons',
  find_models: 'Find a 3D model',
  label_model: 'Propose component labels',
  generate_image: 'Create an illustration',
  respond: 'Review the learning goal',
};
export function AgentPlanCard({
  questions = [],
  steps = [],
  illustrations = [],
  active,
  busy,
  visualRequired,
  visuals,
  ready,
  onAnswer,
  onCreate,
  summary,
}: {
  questions?: string[];
  steps?: { id: string; action: string; instruction?: string }[];
  illustrations?: { rationale: string }[];
  active: boolean;
  busy: boolean;
  visualRequired: boolean;
  visuals?: ReactNode;
  ready: boolean;
  onAnswer: (answer: string) => Promise<void>;
  onCreate: () => void;
  summary?: string;
}) {
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const questionInput = useRef<HTMLTextAreaElement>(null);
  const previousQuestion = useRef(questionIndex);
  useEffect(() => {
    if (previousQuestion.current !== questionIndex) questionInput.current?.focus();
    previousQuestion.current = questionIndex;
  }, [questionIndex]);
  const answerable = questions
    .map((question, index) => ({ question, index }))
    .filter((q) => !visualRequired || !/\b(model|illustrations?|visuals?|3d)\b/i.test(q.question));
  const asking = active && (answerable.length > 0 || visualRequired);
  const title = !active ? 'Earlier plan' : asking ? 'Let’s shape your lesson' : 'Your lesson plan';
  if (!active)
    return (
      <details className="ai-plan-archive">
        <summary>
          <ClipboardList size={14} /> Earlier plan
        </summary>
        {summary && <AgentResponse content={summary} />}
        <ol>
          {steps
            .filter((step) => steps.length === 1 || step.action !== 'respond')
            .map((step) => (
              <li key={step.id}>{actionNames[step.action] ?? 'Prepare your material'}</li>
            ))}
        </ol>
      </details>
    );
  return (
    <section
      className={`ai-plan-card ${!active ? 'is-past' : ''} ${asking ? 'is-asking' : ''}`}
      aria-label={title}
    >
      <header>
        <span className="ai-plan-icon">
          {asking ? <MessageCircleQuestion size={19} /> : <ClipboardList size={19} />}
        </span>
        <div>
          <small>
            {!active
              ? 'Saved in this conversation'
              : asking
                ? 'Your input is needed'
                : 'Ready for your review'}
          </small>
          <h3>{title}</h3>
        </div>
        {!active && <Check size={16} />}
      </header>
      {active && !asking && summary && (
        <div className="ai-plan-summary">
          <p>{summary.length > 260 ? `${summary.slice(0, 260).trim()}…` : summary}</p>
          {summary.length > 260 && (
            <details>
              <summary>Read the full plan</summary>
              <AgentResponse content={summary} />
            </details>
          )}
        </div>
      )}
      <ol className="ai-plan-steps">
        {steps
          .filter((s) => steps.length === 1 || s.action !== 'respond')
          .map((step, index) => (
            <li key={step.id}>
              <span>{index + 1}</span>
              <div>
                <strong>{actionNames[step.action] ?? 'Prepare your material'}</strong>
              </div>
            </li>
          ))}
      </ol>
      {illustrations.length > 0 && (
        <p className="ai-plan-note">
          Includes{' '}
          {illustrations.length === 1 ? 'an illustration' : `${illustrations.length} illustrations`}{' '}
          where it helps explain the lesson.
        </p>
      )}
      {asking && (
        <div className="ai-plan-questions">
          {visualRequired && visuals}
          {answerable.length > 0 && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (questionIndex < answerable.length - 1) {
                  setQuestionIndex((i) => i + 1);
                  return;
                }
                setSubmitting(true);
                try {
                  await onAnswer(
                    answerable
                      .map(({ question, index }) => `${question}\n${answers[index]?.trim()}`)
                      .join('\n\n'),
                  );
                } finally {
                  setSubmitting(false);
                }
              }}
            >
              <span className="ai-question-position" aria-live="polite">
                Question {questionIndex + 1} of {answerable.length}
              </span>
              {answerable.slice(questionIndex, questionIndex + 1).map(({ question, index }) => (
                <label key={index}>
                  <span>{question}</span>
                  <textarea
                    ref={questionInput}
                    rows={2}
                    maxLength={Math.max(100, Math.floor(3500 / answerable.length))}
                    value={answers[index] ?? ''}
                    disabled={busy || submitting}
                    onChange={(e) => setAnswers((a) => ({ ...a, [index]: e.target.value }))}
                    placeholder="Your answer…"
                    required
                  />
                </label>
              ))}
              <div className="ai-question-actions">
                {questionIndex > 0 && (
                  <button
                    type="button"
                    className="ai-secondary"
                    disabled={busy || submitting}
                    onClick={() => setQuestionIndex((i) => i - 1)}
                  >
                    Back
                  </button>
                )}
                <button
                  className="ai-primary"
                  disabled={
                    busy || submitting || !answers[answerable[questionIndex]?.index ?? 0]?.trim()
                  }
                >
                  {submitting
                    ? 'Sending answers…'
                    : questionIndex < answerable.length - 1
                      ? 'Next question'
                      : 'Continue with these answers'}
                  <ArrowRight size={16} />
                </button>
              </div>
              <button
                className="ai-question-defaults"
                type="button"
                disabled={busy || submitting}
                onClick={async () => {
                  setSubmitting(true);
                  try {
                    await onAnswer(
                      answerable
                        .map(
                          ({ question, index }) =>
                            `${question}\n${answers[index]?.trim() || 'Use a sensible default for this detail.'}`,
                        )
                        .join('\n\n'),
                    );
                  } finally {
                    setSubmitting(false);
                  }
                }}
              >
                Use defaults for the remaining details
              </button>
            </form>
          )}
        </div>
      )}
      {active && answerable.length === 0 && (
        <footer>
          <p>
            {visualRequired && !ready
              ? 'Choose how to illustrate your lesson to continue.'
              : 'Creates a private draft you can review and edit.'}
          </p>
          <button className="ai-primary" type="button" disabled={busy || !ready} onClick={onCreate}>
            Create lesson
            <ArrowRight size={16} />
          </button>
        </footer>
      )}
      {!active && <p className="ai-plan-note">Continue with the latest response below.</p>}
    </section>
  );
}
