import type { NextRequest } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Stream large model uploads through the dev web origin without Next's rewrite buffer. */
export async function POST(request: NextRequest) {
  const target = new URL(
    '/api/v1/learning/library/upload',
    process.env.API_INTERNAL_URL ?? 'http://localhost:4000',
  );
  const headers = new Headers();
  for (const name of ['content-type', 'cookie', 'accept', 'x-request-id']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const upstream = await fetch(target, {
      method: 'POST',
      headers,
      body: request.body,
      duplex: 'half',
      cache: 'no-store',
    } as RequestInit & { duplex: 'half' });
    const responseHeaders = new Headers();
    for (const name of ['content-type', 'retry-after', 'x-request-id']) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append('set-cookie', cookie);
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json(
      { code: 'UPLOAD_PROXY_UNAVAILABLE', message: 'Upload service is unavailable. Please retry.' },
      { status: 502 },
    );
  }
}
