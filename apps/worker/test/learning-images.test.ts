import { it, expect, vi } from 'vitest';
import sharp from 'sharp';
import { fluxImage, generateLearningImage } from '../src/learning/images';
it('refuses paused image jobs before contacting a provider or creating a source', async () => {
  vi.stubEnv('AI_IMAGE_ENABLED', 'false');
  try {
    await expect(
      generateLearningImage('unused', 'unused', 'unused', { prompt: 'Synthetic cube' }),
    ).rejects.toThrow('unavailable for now');
  } finally {
    vi.unstubAllEnvs();
  }
});
const config = { url: 'https://images.example/api/image/generate', model: 'flux' };
it('accepts private base64 image data and validates pixels', async () => {
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffcc22' } })
    .png()
    .toBuffer();
  const f = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json({ images: [`data:image/png;base64,${bytes.toString('base64')}`] }),
    );
  const output = await fluxImage('A sphere beside a cube', config, f);
  expect((await sharp(output).metadata()).format).toBe('png');
  expect(JSON.parse(String(f.mock.calls[0]![1]!.body))).toMatchObject({
    model: 'flux',
    prompt: 'A sphere beside a cube',
  });
});
it('reports missing Flux and refuses arbitrary remote image URLs', async () => {
  await expect(
    fluxImage(
      'A blue sphere',
      config,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ error: 'secret-provider-details' }, { status: 500 })),
    ),
  ).rejects.toThrow('Check the configured image model');
  await expect(
    fluxImage(
      'A blue sphere',
      config,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ image: 'http://169.254.169.254/private' })),
    ),
  ).rejects.toThrow('not a remote URL');
});
it('rejects non-image response content', async () => {
  await expect(
    fluxImage(
      'A blue sphere',
      config,
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ images: ['aGVsbG8='] })),
    ),
  ).rejects.toThrow('readable image');
});
it('rejects executable vector image formats instead of rasterizing provider SVG', async () => {
  const svg = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2"/></svg>',
  );
  await expect(
    fluxImage(
      'A blue sphere',
      config,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(svg, { headers: { 'content-type': 'image/svg+xml' } })),
    ),
  ).rejects.toThrow('readable image');
});
it('uses the OpenAI image contract and defaults to one 1024-pixel image', async () => {
  const bytes = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#3366ff' } })
    .png()
    .toBuffer();
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(Response.json({ data: [{ b64_json: bytes.toString('base64') }] }));
  await fluxImage('A blue cube', config, fetch);
  expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body))).toEqual({
    model: 'flux',
    prompt: 'A blue cube',
    size: '1024x1024',
    n: 1,
    response_format: 'b64_json',
  });
});
it('rejects URL images outside the approved origin before any download', async () => {
  await expect(
    fluxImage(
      'A blue cube',
      config,
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          Response.json({ data: [{ url: 'https://unapproved.example/image.png' }] }),
        ),
    ),
  ).rejects.toThrow('approved origin');
});
