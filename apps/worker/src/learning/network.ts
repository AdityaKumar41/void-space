import { createAgent, createNetwork, openai } from '@inngest/agent-kit';
/** Deterministic routing bounds the network; specialists retain the existing validated provider adapter. */
export async function runLearningNetwork(stages: {
  sources: () => Promise<void>;
  coordinator: () => Promise<void>;
  actions: () => string[];
  act: (action: string, stepId?: string) => Promise<void>;
  plan?: () => { id: string; action: string; dependsOn: string[] }[];
  maxActions?: number;
  review: () => Promise<void>;
  beforeStage?: () => Promise<void>;
}) {
  const specialist = (name: string, run: () => Promise<void>) =>
    createAgent({
      name,
      system:
        'Use only the supplied, permission-checked learning tools. Produce private reviewable drafts.',
      lifecycle: {
        onStart: async ({ prompt, history }) => {
          // Calls use our provider abstraction, retaining its free-model policy, validation and fallback.
          await stages.beforeStage?.();
          await run();
          return { prompt, history: history ?? [], stop: true };
        },
      },
    });
  const source = specialist('Source specialist', stages.sources);
  const coordinator = specialist('Learning coordinator', stages.coordinator);
  const reviewer = specialist('Draft reviewer', stages.review);
  const toolNames = [
    'respond',
    'create_lesson',
    'revise_lesson',
    'find_lessons',
    'find_models',
    'label_model',
    'generate_image',
  ];
  let currentStepId: string | undefined;
  const tools = toolNames.map((action) =>
    specialist(`Learning tool: ${action}`, () => stages.act(action, currentStepId)),
  );
  let phase = 0;
  let actionIndex = 0;
  const executed: string[] = [];
  // AgentKit requires a model descriptor even when lifecycle hooks delegate all inference.
  // No request is sent through this descriptor: each specialist uses generateText instead.
  const network = createNetwork({
    defaultModel: openai({ model: 'void-space-provider-adapter' }),
    name: 'Void Space private learning',
    agents: [source, coordinator, ...tools, reviewer],
    maxIter: (stages.maxActions ?? 2) + 4,
    router: () => {
      if (phase === 0) {
        phase++;
        return source;
      }
      if (phase === 1) {
        phase++;
        return coordinator;
      }
      const graph = stages.plan?.();
      const sorted = graph ? orderHarnessGraph(graph) : undefined;
      const actions = sorted ? sorted.map((s) => s.action) : stages.actions();
      if (actions.length > (stages.maxActions ?? 2))
        throw new Error('Learning run exceeds its action budget.');
      if (actions.some((action) => !toolNames.includes(action)))
        throw new Error('Unsupported learning tool');
      if (!graph && new Set(actions).size !== actions.length)
        throw new Error('Duplicate learning actions are not allowed.');
      if (executed.some((action, index) => actions[index] !== action))
        throw new Error('Learning plan changed an already executed action.');
      if (actionIndex < actions.length) {
        currentStepId = sorted?.[actionIndex]?.id;
        const action = actions[actionIndex++]!;
        executed.push(action);
        const agent = tools[toolNames.indexOf(action)];
        if (!agent) throw new Error('Unsupported learning tool');
        return agent;
      }
      if (phase === 2) {
        phase++;
        return reviewer;
      }
      return undefined;
    },
  });
  await network.run('Complete this private learning request using the selected material.');
}
export type Checkpoint = <T>(
  id: string,
  run: () => Promise<T>,
  metadata?: { kind: string; intent: unknown; dependsOn?: string[] },
) => Promise<T>;

export function orderHarnessGraph<T extends { id: string; action: string; dependsOn: string[] }>(
  steps: T[],
): T[] {
  if (steps.length > 6 || new Set(steps.map((s) => s.id)).size !== steps.length)
    throw new Error('The learning graph requires at most six unique steps.');
  const remaining = new Map(steps.map((s) => [s.id, s])),
    done = new Set<string>(),
    sorted: T[] = [];
  for (const step of steps)
    if (step.dependsOn.some((id) => !remaining.has(id)))
      throw new Error('Unknown learning dependency.');
  while (remaining.size) {
    const ready = [...remaining.values()].find((s) => s.dependsOn.every((id) => done.has(id)));
    if (!ready) throw new Error('The learning graph contains a cycle.');
    sorted.push(ready);
    done.add(ready.id);
    remaining.delete(ready.id);
  }
  return sorted;
}
