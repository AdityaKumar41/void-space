import { answerLessonQuestion, transcriptReference } from '@void-space/ai/mentor';
import { harnessV2Enabled } from '@void-space/db';
import type { AuthPrincipal } from '@void-space/types';
import type { ApiEnv } from '../../env';
import type { JobProducer } from '../../lib/jobs';
import { enqueueLearningTask } from '../learning-hub/tasks';
export { answerLessonQuestion, transcriptReference };
export async function governedMentorQuestion(
  env: ApiEnv,
  producer: JobProducer,
  p: AuthPrincipal,
  context: Parameters<typeof answerLessonQuestion>[0],
  question: string,
) {
  if (!harnessV2Enabled()) return answerLessonQuestion(context, question, env);
  if (
    !p.permissions.includes('learning:manage') &&
    !p.permissions.includes('learning:generate-private')
  )
    return transcriptReference(context, question);
  const task = await enqueueLearningTask(env, producer, p, 'mentor_answer', { context, question });
  return { ...transcriptReference(context, question), taskId: task.id, approvalRequired: true };
}
