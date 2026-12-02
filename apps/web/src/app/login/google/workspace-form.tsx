'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

import { ErrorNote } from '../../../components/ui/feedback';
import { ApiRequestError, apiFetch } from '../../../lib/api';
import { rememberMemberships, type Membership } from '../../../lib/session';

interface CompleteResponse {
  readonly user?: { readonly tenants: readonly Membership[] };
}

export function GoogleWorkspaceForm({ next }: { next: string }) {
  const router = useRouter();
  const [persona, setPersona] = useState('learner');
  const [ageBand, setAgeBand] = useState('');
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<CompleteResponse>('/auth/google/complete', {
        method: 'POST',
        body: { persona, ageBand },
      });
      if (result.user?.tenants) rememberMemberships(result.user.tenants);
      router.replace(next);
    } catch (caught) {
      const apiError = caught as ApiRequestError;
      setError({
        message:
          apiError.code === 'ONBOARDING_EXPIRED'
            ? 'This Google sign-in expired. Start it again from the sign-in page.'
            : apiError.message,
        code: apiError.code,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="mt-5 space-y-5" onSubmit={(event) => void submit(event)}>
      <label className="block">
        <span>Are you a teacher or a learner?</span>
        <select
          className="mt-2 w-full rounded-control border border-hairline p-3"
          value={persona}
          onChange={(event) => setPersona(event.target.value)}
          disabled={busy}
        >
          <option value="learner">Learner</option>
          <option value="teacher">Teacher</option>
        </select>
      </label>
      <label className="block">
        <span>Age range</span>
        <select
          className="mt-2 w-full rounded-control border border-hairline p-3"
          value={ageBand}
          onChange={(event) => setAgeBand(event.target.value)}
          required
          disabled={busy}
        >
          <option value="">Choose your age range</option>
          <option value="13-17">13–17</option>
          <option value="18+">18 or older</option>
        </select>
      </label>
      {error ? <ErrorNote message={error.message} code={error.code} /> : null}
      <button
        className="inline-flex h-10 w-full items-center justify-center rounded-control border border-brand bg-brand px-4 text-[14px] font-semibold text-white shadow-heat transition-all duration-200 ease-standard hover:border-brand-warm hover:bg-brand-warm"
        type="submit"
        disabled={busy}
      >
        {busy ? 'Creating…' : 'Create personal space'}
      </button>
    </form>
  );
}
