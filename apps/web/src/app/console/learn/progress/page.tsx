'use client';
import Link from 'next/link';
import { Route, ArrowUpRight } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useLearningProfile } from '../../../../lib/learning-profile';
import { apiFetch } from '../../../../lib/api';
import { LearningLayout, Notice } from '../../../../components/learning-ui';
export default function Page() {
  const profile = useLearningProfile();
  const teacher = profile.data?.persona === 'teacher';
  const q = useQuery({
    enabled: !!profile.data && !teacher,
    queryKey: ['personal-learning-progress'],
    queryFn: () =>
      apiFetch<{
        lessons: {
          id: string;
          tenantId: string;
          title: string;
          completed: number;
          total: number;
          mistakes: number;
        }[];
      }>('/learning/progress'),
  });
  if (teacher)
    return (
      <LearningLayout
        title="Teaching workspace"
        description="Your teacher account provides lesson creation, review and sharing tools. Learner accounts track personal study progress."
      >
        <Link className="agent-pill primary" href="/console/learn">
          Open teaching materials
        </Link>
      </LearningLayout>
    );
  return (
    <LearningLayout
      title="My progress"
      description="Your own learning history, saved across sessions. Practice feedback is formative, not a professional qualification."
    >
      {profile.error && (
        <Notice error>
          Your account role could not load.{' '}
          <button type="button" className="underline" onClick={() => void profile.refetch()}>
            Try again
          </button>
        </Notice>
      )}
      {!profile.error && (profile.isPending || (q.isFetching && !q.data)) && (
        <Notice>Loading your learning journey…</Notice>
      )}
      {q.error && (
        <Notice error>
          {q.error.message}{' '}
          <button type="button" className="underline" onClick={() => void q.refetch()}>
            Try again
          </button>
        </Notice>
      )}
      <div className="space-y-3">
        {q.data?.lessons.map((l) => (
          <Link
            key={l.id}
            href={`/console/learn/lessons/${l.id}?tenant=${l.tenantId}`}
            className="block rounded-xl border border-hairline p-5 hover:bg-surface-raised"
          >
            <h2 className="font-semibold">{l.title}</h2>
            <p className="mt-2 text-sm text-ink-dim">
              {l.completed === l.total
                ? 'Completed · recap available'
                : `${l.completed}/${l.total} sections completed`}{' '}
              · {l.mistakes ? `${l.mistakes} interactions to revisit` : 'Keep exploring'}
            </p>
            <progress
              className="mt-3 w-full"
              aria-label={`${l.title} completion`}
              value={l.completed}
              max={l.total}
            />
          </Link>
        ))}
      </div>
      {q.data && !q.error && !q.data.lessons.length && (
        <div className="learning-empty">
          <Route size={38} />
          <h2>Your journey starts with one lesson.</h2>
          <p>Explore a model, try a question and come back here to pick up where you stopped.</p>
          <Link href="/console/learn">
            Find your first lesson <ArrowUpRight size={16} />
          </Link>
        </div>
      )}
    </LearningLayout>
  );
}
