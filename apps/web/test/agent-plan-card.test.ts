import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AgentPlanCard } from '../src/components/agent-plan-card';
const base = {
  active: true,
  busy: false,
  visualRequired: false,
  ready: true,
  onAnswer: vi.fn(async () => {}),
  onCreate: vi.fn(),
  steps: [{ id: 'draft', action: 'create_lesson' }],
};
it('presents one labeled question at a time and keeps creation unavailable until the brief is answered', () => {
  const html = renderToStaticMarkup(
    createElement(AgentPlanCard, {
      ...base,
      questions: ['Which outcome matters?', 'What do learners know?'],
    }),
  );
  expect(html).toContain('Question 1 of 2');
  expect(html).toContain('Which outcome matters?');
  expect(html).not.toContain('What do learners know?');
  expect(html).toContain('Next question');
  expect(html).not.toContain('Create lesson');
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Next question/);
  expect(html).toContain('Use defaults for the remaining details');
});
it('retains a previous plan as a disclosure with no active creation control', () => {
  const html = renderToStaticMarkup(
    createElement(AgentPlanCard, {
      ...base,
      active: false,
      summary: 'A lesson about the water cycle.',
    }),
  );
  expect(html).toContain('<details');
  expect(html).toContain('Earlier plan');
  expect(html).toContain('A lesson about the water cycle.');
  expect(html).not.toContain('Create lesson');
  expect(html).not.toContain('create_lesson');
});
it('keeps the creation gate closed when a required choice is unresolved', () => {
  const html = renderToStaticMarkup(
    createElement(AgentPlanCard, { ...base, ready: false, visualRequired: true }),
  );
  expect(html).toContain('Choose how to illustrate your lesson to continue.');
  expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Create lesson/);
});
