import { afterEach, expect, it, vi } from 'vitest';
import { runLearningNetwork } from '../src/learning/network';

afterEach(() => vi.unstubAllGlobals());
function fixture(actions = ['respond']) {
  const events: string[] = [];
  const stages = {
    sources: async () => {
      events.push('sources');
    },
    coordinator: async () => {
      events.push('coordinator');
    },
    actions: () => actions,
    act: async (action: string) => {
      events.push(action);
    },
    review: async () => {
      events.push('review');
    },
  };
  return { events, stages };
}
it('runs source, planning, bounded specialists and review without a hidden model call', async () => {
  const fetch = vi.fn(() => {
    throw Error('Unexpected external model call');
  });
  vi.stubGlobal('fetch', fetch);
  const { events, stages } = fixture(['create_lesson', 'label_model']);
  await runLearningNetwork(stages);
  expect(events).toEqual(['sources', 'coordinator', 'create_lesson', 'label_model', 'review']);
  expect(fetch).not.toHaveBeenCalled();
});
it.each([['unknown_tool'], ['respond', 'respond'], ['respond', 'create_lesson', 'label_model']])(
  'rejects an invalid plan before executing tools (%j)',
  async (...actions) => {
    const { events, stages } = fixture(actions);
    await expect(runLearningNetwork(stages)).rejects.toThrow();
    expect(events).toEqual(['sources', 'coordinator']);
  },
);
it('checks cancellation before the next specialist and never reviews a cancelled run', async () => {
  const { events, stages } = fixture();
  let checks = 0;
  await expect(
    runLearningNetwork({
      ...stages,
      beforeStage: async () => {
        if (++checks === 3) throw Error('Generation stopped');
      },
    }),
  ).rejects.toThrow();
  expect(events).toEqual(['sources', 'coordinator']);
});
it('allows one bounded follow-up while preserving the executed action', async () => {
  const { events, stages } = fixture(['create_lesson']);
  const actions = ['create_lesson'];
  await runLearningNetwork({
    ...stages,
    actions: () => actions,
    act: async (action) => {
      events.push(action);
      if (action === 'create_lesson') actions.push('label_model');
    },
  });
  expect(events).toEqual(['sources', 'coordinator', 'create_lesson', 'label_model', 'review']);
});
it('rejects rewriting an executed action and stops before review', async () => {
  const { events, stages } = fixture();
  let actions = ['respond'];
  await expect(
    runLearningNetwork({
      ...stages,
      actions: () => actions,
      act: async (action) => {
        events.push(action);
        actions = ['generate_image'];
      },
    }),
  ).rejects.toThrow();
  expect(events).toEqual(['sources', 'coordinator', 'respond']);
});
it('executes a six-step graph in dependency order and permits distinct image steps', async () => {
  const { events, stages } = fixture();
  const graph = [
    { id: 'second', action: 'generate_image', dependsOn: ['first'] },
    { id: 'first', action: 'respond', dependsOn: [] },
    { id: 'third', action: 'generate_image', dependsOn: ['second'] },
    { id: 'fourth', action: 'find_models', dependsOn: ['third'] },
    { id: 'fifth', action: 'find_lessons', dependsOn: ['fourth'] },
    { id: 'sixth', action: 'respond', dependsOn: ['fifth'] },
  ];
  await runLearningNetwork({
    ...stages,
    maxActions: 6,
    plan: () => graph,
    act: async (_action, id) => {
      events.push(id!);
    },
  });
  expect(events).toEqual([
    'sources',
    'coordinator',
    'first',
    'second',
    'third',
    'fourth',
    'fifth',
    'sixth',
    'review',
  ]);
});
it('rejects dependency cycles before executing a specialist', async () => {
  const { events, stages } = fixture();
  await expect(
    runLearningNetwork({
      ...stages,
      maxActions: 6,
      plan: () => [
        { id: 'a', action: 'respond', dependsOn: ['b'] },
        { id: 'b', action: 'respond', dependsOn: ['a'] },
      ],
    }),
  ).rejects.toThrow('cycle');
  expect(events).toEqual(['sources', 'coordinator']);
});
