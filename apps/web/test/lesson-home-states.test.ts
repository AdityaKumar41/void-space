import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({
  persona: 'learner',
  query: '',
  plans: [] as { id: string; title: string; revision: number; releases: never[] }[],
  shared: [] as {
    id: string;
    tenantId: string;
    title: string;
    completed: number;
    total: number;
    durationMinutes: number;
  }[],
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../src/lib/learning-profile', () => ({
  useLearningProfile: () => ({ data: { persona: state.persona } }),
}));
vi.mock('../src/lib/use-list-query', () => ({
  useListQuery: () => ({ params: new URLSearchParams(state.query), update: vi.fn() }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ data: { plans: state.plans, shared: state.shared }, isPending: false }),
}));
import { LessonHome } from '../src/components/lesson-home';
beforeEach(() => {
  state.persona = 'learner';
  state.query = '';
  state.plans = [];
  state.shared = [];
});
const render = () => renderToStaticMarkup(createElement(LessonHome));
it.each(['teacher', 'learner'])(
  'explains an empty shared shelf to a %s and offers recovery',
  (persona) => {
    state.persona = persona;
    state.query = 'filter=shared';
    const html = render();
    expect(html).toContain('No lessons have been shared with you yet');
    expect(html).toContain('Clear filters');
    expect(html).toContain('Open a lesson code');
    expect(html).toContain(persona === 'teacher' ? 'Teaching materials' : 'My lessons');
  },
);
it('does not claim an all-lessons shelf is empty when shared lessons are present', () => {
  state.shared = [
    {
      id: 'shared',
      tenantId: 'tenant',
      title: 'Shared geometry',
      completed: 1,
      total: 3,
      durationMinutes: 15,
    },
  ];
  const html = render();
  expect(html).toContain('Shared geometry');
  expect(html).not.toContain('No lessons match this view');
  expect(html).not.toContain('Start with something you want to explain');
});
it('offers a filter reset for a search with zero matching lessons', () => {
  state.query = 'q=heart';
  state.plans = [{ id: 'geometry', title: 'Geometry', revision: 1, releases: [] }];
  const html = render();
  expect(html).toContain('No lessons match this view');
  expect(html).toContain('Clear filters');
  expect(html).not.toContain('href="/console/learn/drafts/geometry"');
});
