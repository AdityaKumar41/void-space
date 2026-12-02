import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ query: '', error: null as Error | null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('../src/lib/use-list-query', () => ({
  useListQuery: () => ({ params: new URLSearchParams(state.query), update: vi.fn() }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: { lessons: [] },
    error: state.error,
    isPending: false,
    refetch: vi.fn(),
  }),
}));
import { LessonDiscovery } from '../src/components/lesson-discovery';
beforeEach(() => {
  state.query = '';
  state.error = null;
});
it('shows a retry action without claiming cached empty results are a successful response', () => {
  state.error = new Error('Lessons temporarily unavailable');
  const html = renderToStaticMarkup(createElement(LessonDiscovery));
  expect(html).toContain('Lessons temporarily unavailable');
  expect(html).toContain('Try again');
  expect(html).not.toContain('No public lessons have been shared yet');
  expect(html).not.toContain('Your next discovery is ahead.');
});
it('distinguishes an unmatched search from an empty public catalog', () => {
  state.query = 'q=anatomy';
  const html = renderToStaticMarkup(createElement(LessonDiscovery));
  expect(html).toContain('No lessons match this subject');
  expect(html).toContain('Clear search');
  expect(html).not.toContain('No public lessons have been shared yet');
});
