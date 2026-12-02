import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { withPlatform, withTenant } from '@void-space/db';
import { createTestApp, cookieHeader, type TestApp } from './helpers';

let ctx: TestApp;
const tenants: string[] = [];
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(async () => {
  for (const id of tenants) await withPlatform((db) => db.tenant.deleteMany({ where: { id } }));
  await ctx?.close();
});
for (const persona of ['teacher', 'learner'] as const) {
  it(`creates an isolated personal ${persona} with the correct permissions and saved profile`, async () => {
    const email = `personal-${randomUUID()}@example.test`;
    const payload = {
      fullName: 'Personal account',
      email,
      password: 'PersonalPilot2026!',
      ageBand: '18+',
      persona,
    };
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/individuals',
      payload,
    });
    expect(response.statusCode, response.body).toBe(201);
    const user = response.json().user;
    tenants.push(user.activeTenantId);
    expect(user.roles).toEqual([persona === 'teacher' ? 'Creator' : 'Learner']);
    const cookie = cookieHeader(response.headers['set-cookie'], 'vs_access');
    const profile = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/learning/workspace/profile',
      headers: { cookie },
    });
    expect(profile.json()).toMatchObject({ workspace: { kind: 'personal' }, persona });
    const me = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { cookie } });
    expect(me.json().user.permissions.includes('learning:manage')).toBe(persona === 'teacher');
    expect(me.json().user.permissions).not.toContain('tenant:manage-users');
    const stored = await withTenant(user.activeTenantId, (db) =>
      db.user.findUniqueOrThrow({ where: { id: user.id } }),
    );
    expect(stored.learningProfile).toMatchObject({ persona, ageBand: '18+' });
    const duplicate = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/individuals',
      payload,
    });
    expect(duplicate.statusCode).toBe(409);
  });
}
it('rejects invalid personas and missing age consent', async () => {
  const payload = {
    fullName: 'Invalid role',
    email: 'bad-role@example.test',
    password: 'PersonalPilot2026!',
    ageBand: '18+',
    persona: 'admin',
  };
  expect(
    (await ctx.app.inject({ method: 'POST', url: '/api/v1/auth/individuals', payload })).statusCode,
  ).toBe(400);
  expect(
    (
      await ctx.app.inject({
        method: 'POST',
        url: '/api/v1/auth/individuals',
        payload: { ...payload, persona: 'teacher', ageBand: undefined },
      })
    ).statusCode,
  ).toBe(400);
});
