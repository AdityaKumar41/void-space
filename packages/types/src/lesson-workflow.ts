import { lessonPlanSchema, type LessonPlan } from './dto/lesson-plan';
export type AgentInteractionMode = 'plan' | 'act';
export type LessonVisualPreference = 'ask' | 'model' | 'illustrations' | 'none';
export function needsLessonVisualChoice(context: {
  visualPreference?: LessonVisualPreference;
  model?: unknown;
  asset?: unknown;
  privateModelId?: string;
  plan?: unknown;
}) {
  return (
    !context.model &&
    !context.asset &&
    !context.privateModelId &&
    (!context.visualPreference ||
      context.visualPreference === 'ask' ||
      context.visualPreference === 'model')
  );
}
/** Supplementary illustrations never replace a 3D scene or a scored assessment. */
export function illustrationSections(plan: LessonPlan) {
  return plan.sections
    .filter(
      (s) =>
        ['explanation', 'exploration'].includes(s.kind) &&
        (!s.activity || ['none', 'diagram'].includes(s.activity.scene.kind)),
    )
    .slice(0, 2);
}
export function attachLessonIllustration(
  plan: LessonPlan,
  sectionId: string,
  sourceId: string,
): LessonPlan {
  const target = illustrationSections(plan).find((s) => s.id === sectionId);
  if (!target) throw new Error('This section does not support a supplementary illustration.');
  const activity = target.activity ?? {
    schemaVersion: 2 as const,
    title: target.title,
    summary: target.body.slice(0, 3000),
    level: 'beginner' as const,
    estimatedMinutes: target.minutes,
    objectives: [
      { id: 'visual-reflection', label: 'Explain the illustration using the lesson material.' },
    ],
    blocks: [
      {
        id: 'visual-reading',
        kind: 'visual' as const,
        title: target.title,
        text: target.body,
        sourceRefs: target.sourceRefs,
      },
    ],
    scene: { kind: 'none' as const },
    targets: [],
    steps: [
      {
        id: 'visual-reflection',
        kind: 'reflection' as const,
        title: 'Reflect on the illustration',
        instruction: 'Describe what you observe and compare it with the lesson material.',
        explanation: 'Check the lesson sources and ask the author about uncertain details.',
        objectiveId: 'visual-reflection',
        weight: 0 as const,
        sourceRefs: target.sourceRefs,
      },
    ],
    passingScore: 80,
    reviewed: false,
  };
  return lessonPlanSchema.parse({
    ...plan,
    sourceIds: [...new Set([...plan.sourceIds, sourceId])],
    sections: plan.sections.map((s) =>
      s.id === sectionId
        ? {
            ...s,
            activity: {
              ...activity,
              scene: { kind: 'diagram', imageSourceId: sourceId },
              reviewed: false,
            },
          }
        : s,
    ),
  });
}
