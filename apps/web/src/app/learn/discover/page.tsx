import Link from 'next/link';
import { API_INTERNAL_URL } from '../../../lib/api';
export const dynamic = 'force-dynamic';
export default async function Page() {
  let lessons: { id: string; title: string; summary: string; durationMinutes: number }[] = [],
    error = '';
  try {
    const r = await fetch(`${API_INTERNAL_URL}/api/v1/learning/public-lessons`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) throw new Error();
    lessons = (await r.json()).lessons;
  } catch {
    error = 'Public lessons could not load. Please try again.';
  }
  return (
    <main id="main" className="agent-workspace agent-onboarding">
      <section className="mx-auto max-w-5xl space-y-6 rounded-2xl bg-white p-8">
        <Link href="/learn">← Void Space learning</Link>
        <h1 className="text-3xl font-semibold">Public lessons</h1>
        <p>
          Explore lessons shared by teachers and independent authors. Authors review their own
          material before publishing.
        </p>
        {error && <p role="alert">{error}</p>}
        {lessons.map((l) => (
          <Link
            href={`/learn/lessons/${l.id}`}
            key={l.id}
            className="block rounded-xl border border-hairline p-5"
          >
            <h2 className="text-xl font-semibold">{l.title}</h2>
            <p className="mt-2 text-ink-dim">{l.summary}</p>
            <span className="mt-3 block text-sm">
              {l.durationMinutes} minutes · Explore lesson →
            </span>
          </Link>
        ))}
        {!lessons.length && !error && (
          <p>
            No public lessons yet.{' '}
            <Link className="underline" href="/learn/signup">
              Create your learning workspace
            </Link>
            .
          </p>
        )}
      </section>
    </main>
  );
}
