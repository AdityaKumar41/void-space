'use client';
import Link from 'next/link';
import { useListQuery } from '../../../../lib/use-list-query';
import { Sparkles, ArrowUpRight, LockKeyhole } from 'lucide-react';
import { LessonSources } from '../../../../components/lesson-sources';
import { LearningLayout } from '../../../../components/learning-ui';
export default function Page() {
  const { params, update } = useListQuery();
  const ids = [
    ...new Set(
      (params.get('selected') ?? '').split(',').filter((id) => /^[a-f0-9-]{36}$/i.test(id)),
    ),
  ].slice(0, 20);
  const setIds = (next: string[]) => update({ selected: next.length ? next.join(',') : null });
  return (
    <LearningLayout
      title="My sources"
      description="The material behind your lessons. Keep your notes, documents and references together in one private place."
    >
      <div className="source-workspace-toolbar">
        <span>
          <LockKeyhole size={16} /> Only you can access your originals
        </span>
        {ids.length > 0 && (
          <Link className="learning-primary" href={`/console/learn/agent?sources=${ids.join(',')}`}>
            <Sparkles size={15} /> Use {ids.length} selected{' '}
            {ids.length === 1 ? 'source' : 'sources'} with AI <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      <LessonSources standalone selected={ids} onChange={setIds} />
    </LearningLayout>
  );
}
