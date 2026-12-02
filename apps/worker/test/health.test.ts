import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, expect, it } from 'vitest';
import { startWorkerHealth } from '../src/lib/health';

let server: Server | undefined;
afterEach(async () => {
  if (server) await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
});

async function probe(check: () => Promise<void>, path = '/health') {
  server = startWorkerHealth(check, 0);
  await once(server, 'listening');
  const address = server.address() as AddressInfo;
  return fetch(`http://127.0.0.1:${address.port}${path}`);
}

it('reports a running consumer with reachable dependencies as ready', async () => {
  const response = await probe(async () => {});
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
});

it('rejects failed dependencies without exposing their error or credentials', async () => {
  const response = await probe(async () => {
    throw new Error('private connection detail');
  });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ status: 'degraded' });
});

it('bounds a dependency check that never resolves', async () => {
  const response = await probe(() => new Promise<void>(() => {}));
  expect(response.status).toBe(503);
});

it('does not expose other worker routes', async () => {
  const response = await probe(async () => {}, '/');
  expect(response.status).toBe(404);
});
