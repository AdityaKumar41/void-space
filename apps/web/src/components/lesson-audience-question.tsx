'use client';
import { useState } from 'react';
import type { LearningActivity } from '@void-space/types';
import { Check, ChevronLeft, ChevronRight, Eye, EyeOff } from 'lucide-react';

type Step = LearningActivity['steps'][number];
export function reviewedResponse(step: Step, activity: LearningActivity): string {
  switch (step.kind) {
    case 'choice':
      return step.choices
        .filter((c) => step.correctIds.includes(c.id))
        .map((c) => c.label)
        .join('; ');
    case 'identify':
      return (
        activity.targets.find((t) => t.id === step.targetId)?.label ??
        'See the reviewed explanation.'
      );
    case 'order':
      return step.correctOrder
        .map((id) => step.items.find((item) => item.id === id)?.label)
        .join(' → ');
    case 'match':
      return Object.entries(step.pairs)
        .map(
          ([left, right]) =>
            `${step.left.find((item) => item.id === left)?.label}: ${step.right.find((item) => item.id === right)?.label}`,
        )
        .join('; ');
    case 'operate':
      return step.operation === 'assemble'
        ? 'Restore the arrangement'
        : step.operation === 'isolate'
          ? 'Isolate the selected component'
          : 'Separate the components';
    case 'reflection':
      return 'Compare your reasoning with the explanation below.';
  }
}

/** Classroom discussion only: no learner submissions or scores. */
export function LessonAudienceQuestion({ activity }: { activity: LearningActivity }) {
  const [index, setIndex] = useState(0),
    [revealed, setRevealed] = useState(false),
    [picked, setPicked] = useState<string[]>([]);
  const step = activity.steps[index];
  if (!step) return null;
  const change = (next: number) => {
    setIndex(next);
    setRevealed(false);
    setPicked([]);
  };
  return (
    <section className="audience-question" aria-label="Class discussion">
      <header>
        <span>
          Discuss together · Question {index + 1} of {activity.steps.length}
        </span>
        <span>No answers are submitted</span>
      </header>
      <h3>{step.instruction}</h3>
      {step.kind === 'choice' && (
        <div className="audience-choices" role="group" aria-label="Discuss an answer">
          {step.choices.map((choice, i) => (
            <button
              type="button"
              key={choice.id}
              aria-pressed={picked.includes(choice.id)}
              className={revealed && step.correctIds.includes(choice.id) ? 'is-correct' : ''}
              onClick={() =>
                setPicked((values) =>
                  values.includes(choice.id)
                    ? values.filter((id) => id !== choice.id)
                    : [...values, choice.id],
                )
              }
            >
              <span>
                {revealed && step.correctIds.includes(choice.id) ? (
                  <Check size={20} />
                ) : (
                  String.fromCharCode(65 + i)
                )}
              </span>
              {choice.label}
            </button>
          ))}
        </div>
      )}
      {step.kind === 'order' && (
        <ul className="audience-items">
          {step.items.map((item) => (
            <li key={item.id}>{item.label}</li>
          ))}
        </ul>
      )}
      {step.kind === 'match' && (
        <div className="audience-matches">
          <ul>
            {step.left.map((item) => (
              <li key={item.id}>{item.label}</li>
            ))}
          </ul>
          <ul>
            {step.right.map((item) => (
              <li key={item.id}>{item.label}</li>
            ))}
          </ul>
        </div>
      )}
      {step.kind === 'identify' && (
        <p>Select a component in the visual, then discuss your reasoning.</p>
      )}
      <div className="audience-reveal" aria-live="polite">
        {revealed && (
          <>
            <strong>{reviewedResponse(step, activity)}</strong>
            <p>{step.explanation}</p>
          </>
        )}
      </div>
      <footer>
        <button
          type="button"
          className="lesson-primary"
          aria-expanded={revealed}
          onClick={() => setRevealed(!revealed)}
        >
          {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
          {revealed ? 'Hide explanation' : 'Reveal explanation'}
        </button>
        {activity.steps.length > 1 && (
          <div>
            <button
              type="button"
              aria-label="Previous discussion question"
              disabled={index === 0}
              onClick={() => change(index - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              aria-label="Next discussion question"
              disabled={index === activity.steps.length - 1}
              onClick={() => change(index + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </footer>
    </section>
  );
}
