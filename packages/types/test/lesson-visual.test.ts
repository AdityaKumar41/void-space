import { expect, it } from 'vitest';
import { lessonTemplate, lessonPlanSchema, learnerLessonPlan, lessonVisualSection } from '../src';
const plan = () =>
  lessonTemplate({
    topic: 'The human heart',
    audience: 'Independent learners',
    durationMinutes: 15,
    instructions: '',
    sourceIds: [],
  });
it('retains separate Sketchfab model identities on different lesson sections', () => {
  const p = plan();
  p.sections[0]!.visual = { kind: 'sketchfab', uid: 'a'.repeat(32), title: 'Whole heart' };
  p.sections[1]!.visual = { kind: 'sketchfab', uid: 'b'.repeat(32), title: 'Internal chambers' };
  const saved = lessonPlanSchema.parse(p);
  expect(learnerLessonPlan(saved).sections[1]!.visual).toEqual(p.sections[1]!.visual);
  expect(lessonVisualSection(saved, saved.sections[0]!)?.visual).toEqual(p.sections[0]!.visual);
  expect(lessonVisualSection(saved, saved.sections[1]!)?.visual).toEqual(p.sections[1]!.visual);
});
it('prefers the actual 3D lesson model over an earlier illustration when inheriting', () => {
  const p = plan();
  const activity = p.sections[3]!.activity!;
  p.sections[1]!.activity = {
    ...activity,
    scene: { kind: 'diagram', imageSourceId: '10000000-0000-4000-8000-000000000001' },
  };
  p.sections[2]!.activity = {
    ...activity,
    scene: { kind: 'model', privateModelId: '10000000-0000-4000-8000-000000000002' },
  };
  expect(lessonVisualSection(p, p.sections[0]!)?.id).toBe(p.sections[2]!.id);
});
it('respects skipping visuals and rejects arbitrary embed HTML and invalid identities', () => {
  const p = plan();
  p.sections[0]!.visual = { kind: 'none' };
  expect(lessonVisualSection(p, p.sections[0]!)).toBeUndefined();
  expect(
    lessonPlanSchema.safeParse({
      ...p,
      sections: p.sections.map((s, i) =>
        i === 1
          ? {
              ...s,
              visual: { kind: 'sketchfab', uid: 'https://evil.test/embed', title: 'Bad embed' },
            }
          : s,
      ),
    }).success,
  ).toBe(false);
  expect(
    lessonPlanSchema.safeParse({
      ...p,
      sections: p.sections.map((s, i) =>
        i === 1
          ? {
              ...s,
              visual: {
                kind: 'sketchfab',
                uid: 'a'.repeat(32),
                title: 'Model',
                html: '<iframe />',
              },
            }
          : s,
      ),
    }).success,
  ).toBe(false);
});
