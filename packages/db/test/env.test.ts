import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('node:fs', () => ({
  existsSync: () => true,
  readFileSync: () => 'DATABASE_URL=postgresql://local-default/db\nTDD_LOCAL_DEFAULT=loaded',
}));

import { loadRootEnv } from '../src/env';

afterEach(() => vi.unstubAllEnvs());

describe('local environment defaults', () => {
  it('preserves the database explicitly supplied by a container or test run', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://isolated-runtime/db');
    vi.stubEnv('TDD_LOCAL_DEFAULT', undefined);
    loadRootEnv();
    expect(process.env.DATABASE_URL).toBe('postgresql://isolated-runtime/db');
    expect(process.env.TDD_LOCAL_DEFAULT).toBe('loaded');
  });

  it('allows an explicit local override', () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://isolated-runtime/db');
    vi.stubEnv('TDD_LOCAL_DEFAULT', undefined);
    loadRootEnv({ override: true });
    expect(process.env.DATABASE_URL).toBe('postgresql://local-default/db');
  });
});
