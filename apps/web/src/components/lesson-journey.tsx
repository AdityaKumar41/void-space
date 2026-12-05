'use client';
import type { LessonPlan } from '@void-space/types';
import { Check, ChevronRight } from 'lucide-react';
import { LessonSectionMark } from './lesson-section-mark';

export function LessonJourney({
  sections,
  currentId,
  completed = [],
  disabled = false,
  author = false,
  onNavigate,
}: {
  sections: LessonPlan['sections'];
  currentId: string;
  completed?: string[];
  disabled?: boolean;
  author?: boolean;
  onNavigate: (id: string) => void;
}) {
  return (
    <nav className="lesson-journey" aria-label={author ? 'Lesson outline' : 'Your study path'}>
      <header>
        <strong>{author ? 'Lesson outline' : 'Your study path'}</strong>
        <span>
          {author
            ? `${sections.length} sections`
            : `${completed.length} of ${sections.length} complete`}
        </span>
      </header>
      {!author && (
        <progress aria-label="Lesson completion" max={sections.length} value={completed.length} />
      )}
      <label className="journey-select">
        <span className="sr-only">Choose lesson section</span>
        <select value={currentId} disabled={disabled} onChange={(e) => onNavigate(e.target.value)}>
          {sections.map((s, i) => (
            <option key={s.id} value={s.id}>
              {i + 1}. {s.title}
            </option>
          ))}
        </select>
      </label>
      <ol>
        {sections.map((section, index) => (
          <li key={section.id}>
            <button
              type="button"
              aria-current={currentId === section.id ? 'step' : undefined}
              disabled={disabled}
              onClick={() => onNavigate(section.id)}
            >
              <span
                className="journey-number"
                aria-label={completed.includes(section.id) ? 'Completed' : `Section ${index + 1}`}
              >
                {completed.includes(section.id) ? <Check size={16} /> : index + 1}
              </span>
              <span className="journey-label">
                <strong>{section.title}</strong>
                <span>
                  <LessonSectionMark kind={section.kind} />
                  {section.kind} · {section.minutes} min
                </span>
              </span>
              {currentId === section.id && <ChevronRight size={15} aria-hidden="true" />}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
