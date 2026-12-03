import { AUDIO_CODECS, ALL_FORMATS, BufferSource, Input, VIDEO_CODECS } from 'mediabunny';
import { describe, expect, it } from 'vitest';
import { createDemoAudioFile } from '../audio/demo-track.ts';
import {
  ALL_MEDIABUNNY_AUDIO_CODECS,
  ALL_MEDIABUNNY_VIDEO_CODECS,
  AUDIO_CODEC_META,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  VIDEO_CODEC_META,
  findContainersForCodecs,
  getContainerSupportedCodecs,
  getResolutionDimensions,
} from './codecs.ts';

describe('Mediabunny codec & export configuration', () => {
  it('exposes every video and audio codec allowed by mediabunny', () => {
    expect(ALL_MEDIABUNNY_VIDEO_CODECS).toEqual(VIDEO_CODECS);
    expect(ALL_MEDIABUNNY_AUDIO_CODECS).toEqual(AUDIO_CODECS);

    for (const codec of VIDEO_CODECS) {
      expect(VIDEO_CODEC_META[codec]).toBeDefined();
      expect(VIDEO_CODEC_META[codec].id).toBe(codec);
    }

    for (const codec of AUDIO_CODECS) {
      expect(AUDIO_CODEC_META[codec]).toBeDefined();
      expect(AUDIO_CODEC_META[codec].id).toBe(codec);
    }
  });

  it('supports 720p, 1080p, 1440p, and 2160p resolutions and 15, 30, 60 fps', () => {
    expect(RESOLUTION_PRESETS.map((r) => r.id)).toEqual(['720p', '1080p', '1440p', '2160p']);
    expect(getResolutionDimensions('720p')).toEqual({ width: 1280, height: 720 });
    expect(getResolutionDimensions('1080p')).toEqual({ width: 1920, height: 1080 });
    expect(getResolutionDimensions('1440p')).toEqual({ width: 2560, height: 1440 });
    expect(getResolutionDimensions('2160p')).toEqual({ width: 3840, height: 2160 });
    expect(FPS_OPTIONS).toEqual([15, 30, 60]);
  });

  it('resolves compatible containers across mediabunny codecs', () => {
    const movCodecs = getContainerSupportedCodecs('mov');
    expect(movCodecs.video).toEqual([...VIDEO_CODECS]);
    expect(movCodecs.audio).toEqual([...AUDIO_CODECS]);

    expect(findContainersForCodecs('vp9', 'opus')).toContain('webm');
    expect(findContainersForCodecs('vp9', 'opus')).toContain('mp4');
    expect(findContainersForCodecs('avc', 'ulaw')).toEqual(['mov']);
  });

  it('synthesizes a valid WAV demo track using mediabunny and reads its tags back', async () => {
    const file = await createDemoAudioFile(1.0);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const input = new Input({
      source: new BufferSource(bytes),
      formats: ALL_FORMATS,
    });

    try {
      const track = await input.getPrimaryAudioTrack();
      expect(track).not.toBeNull();
      expect(track?.sampleRate).toBe(48000);
      expect(track?.numberOfChannels).toBe(2);
      const duration = await input.computeDuration();
      expect(duration).toBeCloseTo(1.0, 2);
      const tags = await input.getMetadataTags();
      expect(tags.title).toBe('Neon Horizon (Demo Mix)');
      expect(tags.artist).toBe('BanguDevClub Synth Engine');
    } finally {
      input.dispose();
    }
  });
});
