import { describe, expect, it, vi } from 'vitest';
import {
  SAMPLE_AUDIO_FILENAME,
  SAMPLE_IMAGE_FILENAME,
  fetchPublicSampleFiles,
} from './sample-track.ts';

describe('Public sample media loader', () => {
  it('fetches bundled sample MP3 and WebP cover image as File instances', async () => {
    const audioPayload = new Uint8Array(2048).fill(7);
    const imagePayload = new Uint8Array([82, 73, 70, 70]);

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes(encodeURIComponent(SAMPLE_AUDIO_FILENAME))) {
        return new Response(audioPayload, {
          status: 200,
          headers: { 'Content-Type': 'audio/mpeg' },
        });
      }
      if (url.includes(encodeURIComponent(SAMPLE_IMAGE_FILENAME))) {
        return new Response(imagePayload, {
          status: 200,
          headers: { 'Content-Type': 'image/webp' },
        });
      }
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const files = await fetchPublicSampleFiles();
    expect(files.audioFile.name).toBe(SAMPLE_AUDIO_FILENAME);
    expect(files.audioFile.type).toBe('audio/mpeg');
    expect(files.audioFile.size).toBe(2048);

    expect(files.imageFile.name).toBe(SAMPLE_IMAGE_FILENAME);
    expect(files.imageFile.type).toBe('image/webp');
    expect(files.imageFile.size).toBe(4);
  });

  it('rejects cleanly when sample assets fail or return HTML fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<html>404</html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    );

    await expect(fetchPublicSampleFiles()).rejects.toThrow(/invalid payload/i);
  });
});
