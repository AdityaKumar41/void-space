/** Keep list filters shareable without discarding a deep link's other context. */
export function listQueryUrl(current: string, updates: Record<string, string | null>): string {
  const url = new URL(current, 'https://local.invalid');
  for (const [key, value] of Object.entries(updates)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

export type LessonFilter = 'all' | 'drafts' | 'published' | 'shared';
export function lessonFilter(value: string | null): LessonFilter {
  return value === 'drafts' || value === 'published' || value === 'shared' ? value : 'all';
}
export function matchesLessonFilter(
  plan: { title: string; revision: number; releases: { reviewed: boolean; revision: number }[] },
  search: string,
  filter: LessonFilter,
): boolean {
  return (
    filter !== 'shared' &&
    plan.title.toLowerCase().includes(search.trim().toLowerCase()) &&
    (filter !== 'drafts' ||
      !plan.releases.some((release) => release.reviewed && release.revision === plan.revision)) &&
    (filter !== 'published' || plan.releases.some((release) => release.reviewed))
  );
}
