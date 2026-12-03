import {
  ALL_FORMATS,
  AUDIO_CODECS,
  BufferSource,
  Input,
  MkvOutputFormat,
  MovOutputFormat,
  Mp4OutputFormat,
  MpegTsOutputFormat,
  VIDEO_CODECS,
  WebMOutputFormat,
} from 'mediabunny';
import { describe, expect, it, vi } from 'vitest';
import { createDemoArtworkDataUrl, createDemoAudioFile } from '../audio/demo-track.ts';
import {
  ALL_MEDIABUNNY_AUDIO_CODECS,
  ALL_MEDIABUNNY_VIDEO_CODECS,
  AUDIO_CODEC_META,
  CONTAINER_FORMATS,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  VIDEO_CODEC_META,
  createOutputFormat,
  findContainersForCodecs,
  getContainerSupportedCodecs,
  getResolutionDimensions,
  isPcmAudioCodec,
  probeBrowserCodecCapabilities,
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

  it('creates all Mediabunny output formats and detects PCM codecs', () => {
    expect(createOutputFormat('mp4')).toBeInstanceOf(Mp4OutputFormat);
    expect(createOutputFormat('mov')).toBeInstanceOf(MovOutputFormat);
    expect(createOutputFormat('mkv')).toBeInstanceOf(MkvOutputFormat);
    expect(createOutputFormat('webm')).toBeInstanceOf(WebMOutputFormat);
    expect(createOutputFormat('ts')).toBeInstanceOf(MpegTsOutputFormat);
    expect(CONTAINER_FORMATS).toHaveLength(5);

    expect(isPcmAudioCodec('pcm-s16')).toBe(true);
    expect(isPcmAudioCodec('ulaw')).toBe(true);
    expect(isPcmAudioCodec('aac')).toBe(false);
    expect(isPcmAudioCodec('opus')).toBe(false);
  });

  it('resolves compatible containers across mediabunny codecs', () => {
    const movCodecs = getContainerSupportedCodecs('mov');
    expect(movCodecs.video).toEqual([...VIDEO_CODECS]);
    expect(movCodecs.audio).toEqual([...AUDIO_CODECS]);

    expect(findContainersForCodecs('vp9', 'opus')).toContain('webm');
    expect(findContainersForCodecs('vp9', 'opus')).toContain('mp4');
    expect(findContainersForCodecs('avc', 'ulaw')).toEqual(['mov']);
  });

  it('probes WebCodecs capabilities and enforces 48kHz for Opus', async () => {
    const originalVideoEncoder = globalThis.VideoEncoder;
    const originalAudioEncoder = globalThis.AudioEncoder;

    const videoIsSupported = vi.fn(async (cfg: VideoEncoderConfig) => ({
      supported: cfg.codec.startsWith('avc1') || cfg.codec.startsWith('vp09'),
    }));
    const audioIsSupported = vi.fn(async (cfg: AudioEncoderConfig) => ({
      supported: cfg.codec === 'opus' ? cfg.sampleRate === 48000 : cfg.codec === 'mp4a.40.2',
    }));

    Object.defineProperty(globalThis, 'VideoEncoder', {
      configurable: true,
      value: { isConfigSupported: videoIsSupported },
    });
    Object.defineProperty(globalThis, 'AudioEncoder', {
      configurable: true,
      value: { isConfigSupported: audioIsSupported },
    });

    try {
      const caps = await probeBrowserCodecCapabilities({
        resolution: '1080p',
        fps: 30,
        quality: 'high',
        sampleRate: 44100,
        numberOfChannels: 2,
        hardwareAcceleration: 'no-preference',
      });

      expect(caps.videoEncodable.avc).toBe(true);
      expect(caps.videoEncodable.vp9).toBe(true);
      expect(caps.videoEncodable.prores).toBe(false);
      expect(caps.audioEncodable.opus).toBe(true);
      expect(caps.audioEncodable.aac).toBe(true);
      expect(caps.audioEncodable['pcm-s16']).toBe(true);
    } finally {
      Object.defineProperty(globalThis, 'VideoEncoder', {
        configurable: true,
        value: originalVideoEncoder,
      });
      Object.defineProperty(globalThis, 'AudioEncoder', {
        configurable: true,
        value: originalAudioEncoder,
      });
    }
  });

  it('synthesizes a valid WAV demo track and SVG artwork with explicit dimensions', async () => {
    const svgUrl = createDemoArtworkDataUrl();
    const decodedSvg = decodeURIComponent(svgUrl.replace('data:image/svg+xml;charset=utf-8,', ''));
    expect(decodedSvg).toContain('width="800"');
    expect(decodedSvg).toContain('height="800"');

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
