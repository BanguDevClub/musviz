import {
  AUDIO_CODECS,
  MkvOutputFormat,
  MovOutputFormat,
  Mp4OutputFormat,
  MpegTsOutputFormat,
  NON_PCM_AUDIO_CODECS,
  PCM_AUDIO_CODECS,
  Quality,
  VIDEO_CODECS,
  WebMOutputFormat,
  canEncodeAudio,
  canEncodeVideo,
  type AudioCodec,
  type OutputFormat,
  type QualityLevel,
  type VideoCodec,
} from 'mediabunny';

export type ResolutionId = '720p' | '1080p' | '1440p' | '2160p';
export type FpsOption = 15 | 30 | 60;
export type ContainerId = 'mp4' | 'mov' | 'mkv' | 'webm' | 'ts';
export type HardwareAccelMode = 'no-preference' | 'prefer-hardware' | 'prefer-software';

export interface ResolutionPreset {
  id: ResolutionId;
  label: string;
  width: number;
  height: number;
  tag: string;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { id: '720p', label: '720p HD', width: 1280, height: 720, tag: '1280×720' },
  { id: '1080p', label: '1080p Full HD', width: 1920, height: 1080, tag: '1920×1080' },
  { id: '1440p', label: '1440p QHD', width: 2560, height: 1440, tag: '2560×1440' },
  { id: '2160p', label: '2160p 4K UHD', width: 3840, height: 2160, tag: '3840×2160' },
];

export const FPS_OPTIONS: FpsOption[] = [15, 30, 60];

export const QUALITY_LEVELS: { id: QualityLevel; label: string }[] = [
  { id: 'very-low', label: 'Very Low' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Balanced' },
  { id: 'high', label: 'High' },
  { id: 'very-high', label: 'Ultra' },
];

export interface ContainerDefinition {
  id: ContainerId;
  label: string;
  extension: string;
  mimeType: string;
  description: string;
}

export const CONTAINER_FORMATS: ContainerDefinition[] = [
  {
    id: 'mp4',
    label: 'MP4 (ISOBMFF)',
    extension: '.mp4',
    mimeType: 'video/mp4',
    description: 'Universal playback with Fast Start metadata placement.',
  },
  {
    id: 'mov',
    label: 'QuickTime MOV',
    extension: '.mov',
    mimeType: 'video/quicktime',
    description: 'Supports every video and audio codec allowed by Mediabunny.',
  },
  {
    id: 'mkv',
    label: 'Matroska MKV',
    extension: '.mkv',
    mimeType: 'video/x-matroska',
    description: 'Flexible open container supporting virtually all codecs.',
  },
  {
    id: 'webm',
    label: 'WebM',
    extension: '.webm',
    mimeType: 'video/webm',
    description: 'Open web container for VP8/VP9/AV1 with Opus/Vorbis.',
  },
  {
    id: 'ts',
    label: 'MPEG-TS',
    extension: '.ts',
    mimeType: 'video/MP2T',
    description: 'Broadcast transport stream for AVC/HEVC and AAC/MP3/Dolby.',
  },
];

export interface CodecMeta<T extends string> {
  id: T;
  label: string;
  group: string;
  note: string;
}

export const VIDEO_CODEC_META: Record<VideoCodec, CodecMeta<VideoCodec>> = {
  avc: { id: 'avc', label: 'H.264 / AVC', group: 'Standard', note: 'Broadest hardware support' },
  hevc: {
    id: 'hevc',
    label: 'H.265 / HEVC',
    group: 'High Efficiency',
    note: 'Compact 4K encoding',
  },
  vp9: { id: 'vp9', label: 'VP9', group: 'Open Web', note: 'Great quality & web compatibility' },
  av1: { id: 'av1', label: 'AV1', group: 'Next-Gen', note: 'Best compression efficiency' },
  vp8: { id: 'vp8', label: 'VP8', group: 'Legacy Web', note: 'Lightweight WebM codec' },
  prores: {
    id: 'prores',
    label: 'Apple ProRes',
    group: 'Studio Mezzanine',
    note: 'Requires ProRes encoder registration or MOV',
  },
};

export const AUDIO_CODEC_META: Record<AudioCodec, CodecMeta<AudioCodec>> = {
  aac: { id: 'aac', label: 'AAC', group: 'Compressed', note: 'Universal MP4/MOV audio' },
  opus: { id: 'opus', label: 'Opus', group: 'Compressed', note: 'Auto-resampled to 48 kHz' },
  mp3: { id: 'mp3', label: 'MP3', group: 'Compressed', note: 'MPEG Layer III' },
  vorbis: { id: 'vorbis', label: 'Vorbis', group: 'Compressed', note: 'Open WebM/MKV audio' },
  flac: { id: 'flac', label: 'FLAC', group: 'Lossless Compressed', note: 'Lossless compression' },
  ac3: {
    id: 'ac3',
    label: 'Dolby Digital (AC-3)',
    group: 'Surround / Broadcast',
    note: 'Requires AC-3 coder',
  },
  eac3: {
    id: 'eac3',
    label: 'Dolby Digital Plus (E-AC-3)',
    group: 'Surround / Broadcast',
    note: 'Requires E-AC-3 coder',
  },
  dts: { id: 'dts', label: 'DTS', group: 'Surround / Broadcast', note: 'Requires DTS coder' },
  truehd: {
    id: 'truehd',
    label: 'Dolby TrueHD',
    group: 'Surround / Broadcast',
    note: 'Requires TrueHD coder',
  },
  'pcm-s16': {
    id: 'pcm-s16',
    label: 'PCM 16-bit LE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s16be': {
    id: 'pcm-s16be',
    label: 'PCM 16-bit BE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s24': {
    id: 'pcm-s24',
    label: 'PCM 24-bit LE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s24be': {
    id: 'pcm-s24be',
    label: 'PCM 24-bit BE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s32': {
    id: 'pcm-s32',
    label: 'PCM 32-bit LE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s32be': {
    id: 'pcm-s32be',
    label: 'PCM 32-bit BE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-f32': {
    id: 'pcm-f32',
    label: 'PCM 32-bit Float LE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-f32be': {
    id: 'pcm-f32be',
    label: 'PCM 32-bit Float BE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-f64': {
    id: 'pcm-f64',
    label: 'PCM 64-bit Float LE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-f64be': {
    id: 'pcm-f64be',
    label: 'PCM 64-bit Float BE',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-u8': {
    id: 'pcm-u8',
    label: 'PCM 8-bit Unsigned',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  'pcm-s8': {
    id: 'pcm-s8',
    label: 'PCM 8-bit Signed',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  ulaw: {
    id: 'ulaw',
    label: 'PCM G.711 μ-law',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
  alaw: {
    id: 'alaw',
    label: 'PCM G.711 A-law',
    group: 'Uncompressed PCM',
    note: 'Built-in Mediabunny encoder',
  },
};

export const ALL_MEDIABUNNY_VIDEO_CODECS: readonly VideoCodec[] = VIDEO_CODECS;
export const ALL_MEDIABUNNY_AUDIO_CODECS: readonly AudioCodec[] = AUDIO_CODECS;
export const ALL_MEDIABUNNY_PCM_CODECS: readonly AudioCodec[] = PCM_AUDIO_CODECS;
export const ALL_MEDIABUNNY_COMPRESSED_AUDIO_CODECS: readonly AudioCodec[] = NON_PCM_AUDIO_CODECS;

export function createOutputFormat(container: ContainerId): OutputFormat {
  switch (container) {
    case 'mov':
      return new MovOutputFormat({ fastStart: 'in-memory' });
    case 'mkv':
      return new MkvOutputFormat();
    case 'webm':
      return new WebMOutputFormat();
    case 'ts':
      return new MpegTsOutputFormat({ timestampOffset: 1 });
    case 'mp4':
    default:
      return new Mp4OutputFormat({ fastStart: 'in-memory' });
  }
}

export function getContainerSupportedCodecs(container: ContainerId): {
  video: VideoCodec[];
  audio: AudioCodec[];
} {
  const format = createOutputFormat(container);
  return {
    video: format.getSupportedVideoCodecs(),
    audio: format.getSupportedAudioCodecs(),
  };
}

export function findContainersForCodecs(
  videoCodec: VideoCodec,
  audioCodec: AudioCodec,
): ContainerId[] {
  return CONTAINER_FORMATS.filter((c) => {
    const supported = getContainerSupportedCodecs(c.id);
    return supported.video.includes(videoCodec) && supported.audio.includes(audioCodec);
  }).map((c) => c.id);
}

export function isPcmAudioCodec(codec: AudioCodec): boolean {
  return (PCM_AUDIO_CODECS as readonly string[]).includes(codec);
}

export interface CodecCapabilityMap {
  videoEncodable: Record<VideoCodec, boolean>;
  audioEncodable: Record<AudioCodec, boolean>;
}

export async function probeBrowserCodecCapabilities(params: {
  resolution: ResolutionId;
  fps: FpsOption;
  quality: QualityLevel;
  sampleRate: number;
  numberOfChannels: number;
  hardwareAcceleration: HardwareAccelMode;
}): Promise<CodecCapabilityMap> {
  const res = RESOLUTION_PRESETS.find((r) => r.id === params.resolution) ?? RESOLUTION_PRESETS[1]!;
  const qualityObj = new Quality(params.quality);
  const channels = Math.min(2, Math.max(1, params.numberOfChannels));

  const videoEntries = await Promise.all(
    VIDEO_CODECS.map(async (codec) => {
      try {
        const ok = await canEncodeVideo(codec, {
          width: res.width,
          height: res.height,
          frameRate: params.fps,
          quality: qualityObj,
          hardwareAcceleration: params.hardwareAcceleration,
        });
        return [codec, ok] as const;
      } catch {
        return [codec, false] as const;
      }
    }),
  );

  const audioEntries = await Promise.all(
    AUDIO_CODECS.map(async (codec) => {
      try {
        const targetSampleRate = codec === 'opus' ? 48000 : params.sampleRate || 48000;
        const ok = await canEncodeAudio(
          codec,
          isPcmAudioCodec(codec)
            ? { numberOfChannels: channels, sampleRate: targetSampleRate }
            : { numberOfChannels: channels, sampleRate: targetSampleRate, quality: qualityObj },
        );
        return [codec, ok] as const;
      } catch {
        return [codec, false] as const;
      }
    }),
  );

  return {
    videoEncodable: Object.fromEntries(videoEntries) as Record<VideoCodec, boolean>,
    audioEncodable: Object.fromEntries(audioEntries) as Record<AudioCodec, boolean>,
  };
}

export interface ExportSettings {
  resolution: ResolutionId;
  fps: FpsOption;
  container: ContainerId;
  videoCodec: VideoCodec;
  audioCodec: AudioCodec;
  quality: QualityLevel;
  hardwareAcceleration: HardwareAccelMode;
  workerCount: number;
}

export function getResolutionDimensions(id: ResolutionId): { width: number; height: number } {
  const found = RESOLUTION_PRESETS.find((r) => r.id === id);
  return found ? { width: found.width, height: found.height } : { width: 1920, height: 1080 };
}
