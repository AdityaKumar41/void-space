import { describe, expect, it } from 'vitest';
import { lessonFilter, listQueryUrl, matchesLessonFilter } from '../src/lib/list-query';

describe('dashboard list navigation', () => {
  it('keeps deep-link context when searching and clearing filters', () => {
    const next = listQueryUrl('https://void.test/console/learn?tenant=abc&filter=shared#material', {
      q: 'heart & lungs',
    });
    const parsed = new URL(next, 'https://void.test');
    expect(parsed.searchParams.get('q')).toBe('heart & lungs');
    expect(parsed.searchParams.get('tenant')).toBe('abc');
    expect(parsed.searchParams.get('filter')).toBe('shared');
    expect(parsed.hash).toBe('#material');
    expect(listQueryUrl(next, { q: null, filter: null })).toBe(
      '/console/learn?tenant=abc#material',
    );
  });
  it('safely normalizes unknown filters from old links', () => {
    expect(lessonFilter('shared')).toBe('shared');
    expect(lessonFilter('private-old')).toBe('all');
    expect(lessonFilter(null)).toBe('all');
  });
  it('distinguishes published versions, newer drafts, and shared material', () => {
    const current = {
      title: 'Heart anatomy',
      revision: 3,
      releases: [{ revision: 3, reviewed: true }],
    };
    const newerDraft = { ...current, revision: 4 };
    const unreviewed = { ...current, releases: [{ revision: 3, reviewed: false }] };
    expect(matchesLessonFilter(current, ' HEART ', 'published')).toBe(true);
    expect(matchesLessonFilter(current, '', 'drafts')).toBe(false);
    expect(matchesLessonFilter(newerDraft, '', 'drafts')).toBe(true);
    expect(matchesLessonFilter(newerDraft, '', 'published')).toBe(true);
    expect(matchesLessonFilter(unreviewed, '', 'published')).toBe(false);
    expect(matchesLessonFilter(unreviewed, '', 'drafts')).toBe(true);
    expect(matchesLessonFilter(current, '', 'shared')).toBe(false);
    expect(matchesLessonFilter(current, 'geometry', 'all')).toBe(false);
  });
});
