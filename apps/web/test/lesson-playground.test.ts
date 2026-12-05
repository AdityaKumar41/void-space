import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import {
  lessonTemplate,
  learnerLessonPlan,
  initialLessonActivityState,
  type LearningActivity,
} from '@void-space/types';
import { LessonActivity } from '../src/components/lesson-activity';
import { LessonAudienceQuestion } from '../src/components/lesson-audience-question';
import { LessonJourney } from '../src/components/lesson-journey';
import { LessonPresentationControls } from '../src/components/lesson-presentation-controls';

const lesson = lessonTemplate({
  topic: 'Using evidence',
  audience: 'Independent learners',
  durationMinutes: 15,
  instructions: '',
  sourceIds: [],
});
const activity = lesson.sections.find((section) => section.kind === 'quiz')!.activity!;

it('renders the actual learner response without requiring the redacted grading keys', () => {
  const safe = learnerLessonPlan(lesson).sections.find(
    (section) => section.kind === 'quiz',
  )!.activity!;
  // The release endpoint sends this deliberately redacted wire shape; it is not the author schema.
  const html = renderToStaticMarkup(
    createElement(LessonActivity, {
      activity: safe as LearningActivity,
      state: initialLessonActivityState(),
      onAction: vi.fn(),
    }),
  );
  expect(html).toContain('Check answer');
  expect(html).toContain('What should you do when the lesson material does not support an answer?');
  expect(html).not.toContain('Consult reviewed sources or ask the author instead of guessing.');
  expect(html).not.toContain('correctIds');
});

it('keeps the audience explanation concealed until a presenter explicitly reveals it', () => {
  const html = renderToStaticMarkup(createElement(LessonAudienceQuestion, { activity }));
  expect(html).toContain('Reveal explanation');
  expect(html).toContain('No answers are submitted');
  expect(html).not.toContain(activity.steps[0]!.explanation);
  expect(html).not.toContain('Check answer');
  expect(html).not.toContain('<input');
});

it('uses persisted completion and a current-step label in the study path', () => {
  const html = renderToStaticMarkup(
    createElement(LessonJourney, {
      sections: lesson.sections,
      currentId: lesson.sections[1]!.id,
      completed: [lesson.sections[0]!.id],
      onNavigate: vi.fn(),
    }),
  );
  expect(html).toContain('1 of 5 complete');
  expect(html).toContain('aria-label="Completed"');
  expect(html).toContain('aria-current="step"');
  expect(html).toContain('Choose lesson section');
});

it('keeps presentation navigation unavailable while the discussion screen is paused', () => {
  const html = renderToStaticMarkup(
    createElement(LessonPresentationControls, {
      section: lesson.sections[1]!,
      sections: lesson.sections,
      index: 1,
      targets: [],
      paused: true,
      onNavigate: vi.fn(),
      onTarget: vi.fn(),
    }),
  );
  expect(html).toMatch(/aria-label="Previous section" disabled=""/);
  expect(html).toMatch(/<select disabled=""/);
  expect(html).toContain('Playback options');
  expect(html).not.toContain('Save &amp; continue');
});

it('renders a section-specific Sketchfab viewer with an accessible model name and attribution', async () => {
  const { LessonSectionVisual } = await import('../src/components/lesson-section-visual');
  const html = renderToStaticMarkup(
    createElement(LessonSectionVisual, {
      visual: { kind: 'sketchfab', uid: 'a'.repeat(32), title: 'Heart internal chambers' },
    }),
  );
  expect(html).toContain('title="3D model: Heart internal chambers"');
  expect(html).toContain('https://sketchfab.com/models/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/embed');
  expect(html).toContain('Model credits &amp; license');
  expect(html).not.toContain('Check answer');
});
it('never renders the old model when a section explicitly disables its visual', () => {
  const html = renderToStaticMarkup(
    createElement(LessonActivity, {
      activity: { ...activity, scene: { kind: 'model', builtin: 'geometry' }, targets: [] },
      state: initialLessonActivityState(),
      onAction: vi.fn(),
      hideVisual: true,
    }),
  );
  expect(html).not.toContain('Interactive 3D');
  expect(html).toContain('Check answer');
});
