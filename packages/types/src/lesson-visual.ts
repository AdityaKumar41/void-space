import type { LessonPlan } from './dto/lesson-plan';
/** A section's own visual wins. Inheritance prefers the lesson's actual 3D model. */
export function lessonVisualSection(plan: LessonPlan, section: LessonPlan['sections'][number]) {
  if (section.visual) return section.visual.kind === 'none' ? undefined : section;
  if (section.activity && section.activity.scene.kind !== 'none') return section;
  return (
    plan.sections.find((s) => s.activity?.scene.kind === 'model') ??
    plan.sections.find((s) => s.visual && s.visual.kind !== 'none') ??
    plan.sections.find((s) => s.kind !== 'quiz' && s.activity && s.activity.scene.kind !== 'none')
  );
}
