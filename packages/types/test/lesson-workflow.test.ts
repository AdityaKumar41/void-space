import { expect, it } from 'vitest';
import {
  needsLessonVisualChoice,
  illustrationSections,
  attachLessonIllustration,
} from '../src/lesson-workflow';
import { lessonTemplate } from '../src/dto/lesson-template';
const plan = () =>
  lessonTemplate({
    topic: 'Electric circuits',
    audience: 'Learners aged 13+',
    durationMinutes: 30,
    instructions: '',
    sourceIds: [],
  });
it('requires an explicit choice and accepts selected models or deliberate alternatives', () => {
  expect(needsLessonVisualChoice({})).toBe(true);
  expect(needsLessonVisualChoice({ visualPreference: 'model' })).toBe(true);
  expect(needsLessonVisualChoice({ model: { id: 'selected' } })).toBe(false);
  expect(needsLessonVisualChoice({ visualPreference: 'none' })).toBe(false);
  expect(needsLessonVisualChoice({ visualPreference: 'illustrations' })).toBe(false);
});
it('attaches a private illustration while preserving quiz and model activities', () => {
  const original = plan(),
    section = illustrationSections(original)[0]!,
    sourceId = '13be9f82-c828-4d5e-8ce4-83dcdbe99658';
  const updated = attachLessonIllustration(original, section.id, sourceId);
  expect(updated.sourceIds).toContain(sourceId);
  expect(updated.sections.find((s) => s.id === section.id)?.activity?.reviewed).toBe(false);
  expect(updated.sections.find((s) => s.kind === 'quiz')).toEqual(
    original.sections.find((s) => s.kind === 'quiz'),
  );
  expect(() =>
    attachLessonIllustration(
      original,
      original.sections.find((s) => s.kind === 'quiz')!.id,
      sourceId,
    ),
  ).toThrow();
});
