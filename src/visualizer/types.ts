import type { LyricFormatId } from '../lyrics/parser.ts';

export type VisualizerProfileId = 'bars' | 'wave' | 'circle' | 'orbital' | 'mirror' | 'particles';

export type ImagePresetId =
  | 'top-left-backdrop'
  | 'center-vinyl'
  | 'split-card'
  | 'bottom-left-minimal'
  | 'backdrop-only'
  | 'framed-center';

export type TypographyStyle = 'modern' | 'editorial' | 'mono' | 'bold-display';

export type LabelKey = 'title' | 'artist' | 'subtitle';

export type LabelAlignMode = 'auto' | 'left' | 'center' | 'right';

export type FontFamilyId = 'sans' | 'display' | 'serif' | 'mono' | 'humanist' | 'typewriter';

export type FontWeightOption = '400' | '500' | '600' | '700' | '800' | '900';

export interface LabelStyleConfig {
  fontFamily: FontFamilyId;
  fontSize: number;
  fontWeight: FontWeightOption;
  letterSpacing: number;
  uppercase: boolean;
  italic: boolean;
  /** 'auto' uses the label's smart default color, or a custom hex color string. */
  color: string;
}

export type LabelsStyleMap = Record<LabelKey, LabelStyleConfig>;

export interface FontFamilyOption {
  id: FontFamilyId;
  label: string;
  stack: string;
}

export const FONT_FAMILY_OPTIONS: FontFamilyOption[] = [
  {
    id: 'sans',
    label: 'Modern Sans',
    stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", "DejaVu Sans", sans-serif',
  },
  {
    id: 'display',
    label: 'Heavy Display',
    stack: 'Impact, "Arial Black", "Liberation Sans Narrow", "DejaVu Sans", sans-serif',
  },
  {
    id: 'serif',
    label: 'Editorial Serif',
    stack: 'Georgia, "Liberation Serif", "Times New Roman", ui-serif, serif',
  },
  {
    id: 'mono',
    label: 'Techno Mono',
    stack:
      '"JetBrains Mono", "Fira Code", "Liberation Mono", "DejaVu Sans Mono", ui-monospace, monospace',
  },
  {
    id: 'humanist',
    label: 'Studio Humanist',
    stack: '"Trebuchet MS", "Gill Sans", Cantarell, "Noto Sans", sans-serif',
  },
  {
    id: 'typewriter',
    label: 'Classic Typewriter',
    stack: '"Courier New", "Nimbus Mono PS", "Liberation Mono", monospace',
  },
];

const FONT_STACK_BY_ID: Record<FontFamilyId, string> = FONT_FAMILY_OPTIONS.reduce(
  (acc, item) => {
    acc[item.id] = item.stack;
    return acc;
  },
  {} as Record<FontFamilyId, string>,
);

/** Resolve a portable Canvas 2D font stack for main-thread and OffscreenCanvas workers. */
export function getFontFamilyStack(id: FontFamilyId): string {
  return FONT_STACK_BY_ID[id] ?? FONT_FAMILY_OPTIONS[0]!.stack;
}

export const FONT_WEIGHT_OPTIONS: { value: FontWeightOption; label: string }[] = [
  { value: '400', label: 'Regular (400)' },
  { value: '500', label: 'Medium (500)' },
  { value: '600', label: 'SemiBold (600)' },
  { value: '700', label: 'Bold (700)' },
  { value: '800', label: 'ExtraBold (800)' },
  { value: '900', label: 'Black (900)' },
];

export interface LabelFieldDefinition {
  key: LabelKey;
  name: string;
  placeholder: string;
  minSize: number;
  maxSize: number;
  defaultAutoColorHex: string;
}

export const LABEL_DEFINITIONS: LabelFieldDefinition[] = [
  {
    key: 'title',
    name: 'Song Title',
    placeholder: 'Enter song title',
    minSize: 20,
    maxSize: 96,
    defaultAutoColorHex: '#f8fafc',
  },
  {
    key: 'artist',
    name: 'Artist',
    placeholder: 'Enter artist name',
    minSize: 14,
    maxSize: 68,
    defaultAutoColorHex: '#f87171',
  },
  {
    key: 'subtitle',
    name: 'Subtitle / Tag',
    placeholder: 'Optional label',
    minSize: 10,
    maxSize: 48,
    defaultAutoColorHex: '#e2e8f0',
  },
];

export const LABEL_ALIGN_OPTIONS: { value: LabelAlignMode; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

/** Create coordinated per-label typography styles from a high-level preset. */
export function createLabelsForTypographyPreset(style: TypographyStyle): LabelsStyleMap {
  switch (style) {
    case 'editorial':
      return {
        title: {
          fontFamily: 'serif',
          fontSize: 50,
          fontWeight: '700',
          letterSpacing: 0,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        artist: {
          fontFamily: 'humanist',
          fontSize: 26,
          fontWeight: '600',
          letterSpacing: 1.5,
          uppercase: true,
          italic: false,
          color: 'auto',
        },
        subtitle: {
          fontFamily: 'serif',
          fontSize: 18,
          fontWeight: '500',
          letterSpacing: 0.5,
          uppercase: false,
          italic: true,
          color: 'auto',
        },
      };
    case 'mono':
      return {
        title: {
          fontFamily: 'mono',
          fontSize: 44,
          fontWeight: '700',
          letterSpacing: 1,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        artist: {
          fontFamily: 'typewriter',
          fontSize: 26,
          fontWeight: '700',
          letterSpacing: 0.5,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        subtitle: {
          fontFamily: 'mono',
          fontSize: 17,
          fontWeight: '600',
          letterSpacing: 1,
          uppercase: true,
          italic: false,
          color: 'auto',
        },
      };
    case 'bold-display':
      return {
        title: {
          fontFamily: 'display',
          fontSize: 54,
          fontWeight: '900',
          letterSpacing: 1,
          uppercase: true,
          italic: false,
          color: 'auto',
        },
        artist: {
          fontFamily: 'sans',
          fontSize: 28,
          fontWeight: '800',
          letterSpacing: 0.5,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        subtitle: {
          fontFamily: 'mono',
          fontSize: 17,
          fontWeight: '700',
          letterSpacing: 1,
          uppercase: true,
          italic: false,
          color: 'auto',
        },
      };
    case 'modern':
    default:
      return {
        title: {
          fontFamily: 'sans',
          fontSize: 48,
          fontWeight: '800',
          letterSpacing: 0,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        artist: {
          fontFamily: 'sans',
          fontSize: 28,
          fontWeight: '600',
          letterSpacing: 0,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
        subtitle: {
          fontFamily: 'sans',
          fontSize: 18,
          fontWeight: '600',
          letterSpacing: 0,
          uppercase: false,
          italic: false,
          color: 'auto',
        },
      };
  }
}

export type EffectToggleKey =
  | 'audioReactive'
  | 'glow'
  | 'beatPulse'
  | 'bassFlash'
  | 'ambientParticles'
  | 'mirrorReflection'
  | 'scanlines'
  | 'chromaticShift'
  | 'artworkMotion';

export interface VisualizerEffectsConfig {
  audioReactive: boolean;
  glow: boolean;
  beatPulse: boolean;
  beatPulseAmount: number;
  bassFlash: boolean;
  bassFlashIntensity: number;
  ambientParticles: boolean;
  ambientParticleDensity: number;
  mirrorReflection: boolean;
  reflectionOpacity: number;
  scanlines: boolean;
  scanlinesIntensity: number;
  chromaticShift: boolean;
  chromaticShiftAmount: number;
  artworkMotion: boolean;
  artworkMotionAmount: number;
}

export interface EffectDefinition {
  key: EffectToggleKey;
  name: string;
  description: string;
}

export const EFFECT_DEFINITIONS: EffectDefinition[] = [
  {
    key: 'audioReactive',
    name: 'Audio Reactivity',
    description: 'Drives spectrum bars, waveforms, rings, and energy pulses from decoded audio.',
  },
  {
    key: 'glow',
    name: 'Glow & Bloom',
    description: 'Adds luminous aura shadows to visualizer strokes and framed artwork borders.',
  },
  {
    key: 'beatPulse',
    name: 'Beat Pulse & Zoom',
    description: 'Subtly pulses artwork scale and backdrop zoom on bass hits and transients.',
  },
  {
    key: 'bassFlash',
    name: 'Bass Edge Aura',
    description: 'Radiates beat-synced peripheral color vignette glow around frame edges.',
  },
  {
    key: 'ambientParticles',
    name: 'Ambient Embers',
    description: 'Deterministic floating bokeh particles drifting smoothly across the stage.',
  },
  {
    key: 'mirrorReflection',
    name: 'Mirror Reflection',
    description: 'Soft translucent floor reflection beneath horizontal spectrum and wave profiles.',
  },
  {
    key: 'artworkMotion',
    name: 'Artwork Float',
    description: 'Gentle breathing float and tilt motion on framed cover cards.',
  },
  {
    key: 'chromaticShift',
    name: 'Chromatic RGB Split',
    description: 'Cyan and magenta RGB channel separation pulsing on heavy beats.',
  },
  {
    key: 'scanlines',
    name: 'CRT Scanlines',
    description: 'Crisp retro horizontal scanlines overlay tailored for synthwave & chip music.',
  },
];

export const EFFECT_TOGGLE_KEYS: EffectToggleKey[] = EFFECT_DEFINITIONS.map((d) => d.key);

export type LyricDisplayStyle =
  'karaoke-stack' | 'karaoke-word' | 'single-line' | 'typewriter' | 'floating-card';

export type LyricPosition = 'bottom' | 'center' | 'top';

export type LyricAlign = 'left' | 'center' | 'right';

export type LyricTransitionEffect = 'smooth-slide' | 'fade' | 'pop' | 'none';

export type LyricWordTransitionEffect = 'sweep' | 'pop' | 'lift' | 'fade';

export interface VisualizerLyricsConfig {
  enabled: boolean;
  rawText: string;
  format: LyricFormatId;
  displayStyle: LyricDisplayStyle;
  position: LyricPosition;
  align: LyricAlign;
  offsetY: number;
  timeOffset: number;
  contextLines: number;
  fontFamily: FontFamilyId;
  fontWeight: FontWeightOption;
  fontSize: number;
  lineSpacing: number;
  letterSpacing: number;
  uppercase: boolean;
  italic: boolean;
  /** 'auto' uses bright snow fill or a custom hex color. */
  activeColor: string;
  /** 'auto' follows active palette[1] or a custom hex highlight color. */
  accentColor: string;
  inactiveOpacity: number;
  lineTransitionEnabled: boolean;
  transition: LyricTransitionEffect;
  wordTransitionEnabled: boolean;
  wordTransition: LyricWordTransitionEffect;
  glow: boolean;
  glowIntensity: number;
  beatPulse: boolean;
  beatPulseAmount: number;
  backdropBox: boolean;
  backdropOpacity: number;
  textShadow: boolean;
  chromaticShift: boolean;
}

export interface LyricDisplayOption {
  id: LyricDisplayStyle;
  name: string;
  description: string;
}

export const LYRIC_DISPLAY_OPTIONS: LyricDisplayOption[] = [
  {
    id: 'karaoke-stack',
    name: 'Karaoke Stack',
    description: 'Smooth scrolling stack highlighting the active line between adjacent verses.',
  },
  {
    id: 'karaoke-word',
    name: 'Word Synced',
    description:
      'Highlights individual timed words from Lyricsfile YAML, Enhanced LRC, VTT, or ASS.',
  },
  {
    id: 'single-line',
    name: 'Cinema Subtitle',
    description: 'Clean single active line ideal for uncluttered minimalist visuals.',
  },
  {
    id: 'typewriter',
    name: 'Typewriter',
    description: 'Progressive character reveal synchronized with each lyric cue span.',
  },
  {
    id: 'floating-card',
    name: 'Editorial Highlight',
    description:
      'Emphasizes the active cue with crisp luminous styling and optional card backdrop.',
  },
];

export const LYRIC_POSITION_OPTIONS: { value: LyricPosition; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'center', label: 'Center' },
  { value: 'top', label: 'Top' },
];

export const LYRIC_ALIGN_OPTIONS: { value: LyricAlign; label: string }[] = [
  { value: 'left', label: 'Left' },
  { value: 'center', label: 'Center' },
  { value: 'right', label: 'Right' },
];

export const LYRIC_TRANSITION_OPTIONS: { value: LyricTransitionEffect; label: string }[] = [
  { value: 'smooth-slide', label: 'Smooth Slide & Fade' },
  { value: 'fade', label: 'Soft Crossfade' },
  { value: 'pop', label: 'Beat Pop Scale' },
  { value: 'none', label: 'Instant Cut' },
];

export const LYRIC_WORD_TRANSITION_OPTIONS: { value: LyricWordTransitionEffect; label: string }[] =
  [
    { value: 'sweep', label: 'Smooth Sweep Fill' },
    { value: 'pop', label: 'Word Beat Pop' },
    { value: 'lift', label: 'Word Glide Lift' },
    { value: 'fade', label: 'Word Reveal Fade' },
  ];

export const DEFAULT_LYRICS_CONFIG: VisualizerLyricsConfig = {
  enabled: false,
  rawText: '',
  format: 'auto',
  displayStyle: 'karaoke-stack',
  position: 'bottom',
  align: 'center',
  offsetY: 0,
  timeOffset: 0,
  contextLines: 1,
  fontFamily: 'sans',
  fontWeight: '700',
  fontSize: 36,
  lineSpacing: 1.38,
  letterSpacing: 0,
  uppercase: false,
  italic: false,
  activeColor: 'auto',
  accentColor: 'auto',
  inactiveOpacity: 0.42,
  lineTransitionEnabled: true,
  transition: 'smooth-slide',
  wordTransitionEnabled: true,
  wordTransition: 'sweep',
  glow: true,
  glowIntensity: 0.7,
  beatPulse: true,
  beatPulseAmount: 0.9,
  backdropBox: true,
  backdropOpacity: 0.64,
  textShadow: true,
  chromaticShift: false,
};

export interface VisualizerConfig {
  profile: VisualizerProfileId;
  imagePreset: ImagePresetId;
  title: string;
  artist: string;
  subtitle: string;
  showTimeProgress: boolean;
  typography: TypographyStyle;
  artworkScale: number;
  labelAlign: LabelAlignMode;
  labelOffsetY: number;
  labelLineSpacing: number;
  labels: LabelsStyleMap;
  sensitivity: number;
  barCount: number;
  glowIntensity: number;
  backdropBlur: number;
  backdropDim: number;
  imageCornerRadius: number;
  syncPaletteWithTheme: boolean;
  customColors: [string, string, string];
  effects: VisualizerEffectsConfig;
  lyrics: VisualizerLyricsConfig;
}

export interface ProfileDefinition {
  id: VisualizerProfileId;
  name: string;
  description: string;
}

export interface ImagePresetDefinition {
  id: ImagePresetId;
  name: string;
  badge?: string;
  description: string;
}

export const VISUALIZER_PROFILES: ProfileDefinition[] = [
  {
    id: 'bars',
    name: 'Spectrum Bars',
    description: 'Precision vertical equalizer bars with luminous gradient and peak caps.',
  },
  {
    id: 'wave',
    name: 'Harmonic Wave',
    description: 'Layered smooth oscilloscope curves with translucent ribbon fill.',
  },
  {
    id: 'circle',
    name: 'Radial Circle',
    description: '360-degree symmetrical frequency ring that pulses with the beat.',
  },
  {
    id: 'orbital',
    name: 'Orbital Rings',
    description: 'Concentric rotating frequency arcs driven by bass, mids, and highs.',
  },
  {
    id: 'mirror',
    name: 'Dual Mirror',
    description: 'Symmetrical horizon spectrum reflecting smoothly above and below.',
  },
  {
    id: 'particles',
    name: 'Pulse Starfield',
    description: 'Beat-reactive deterministic particles with shockwave halo and baseline.',
  },
];

export const IMAGE_PRESETS: ImagePresetDefinition[] = [
  {
    id: 'top-left-backdrop',
    name: 'Top-Left & Backdrop',
    badge: 'Primary',
    description: 'Artwork framed on the top-left border and blended in the background.',
  },
  {
    id: 'center-vinyl',
    name: 'Center Vinyl',
    description: 'Spinning vinyl disc centerpiece with blurred atmospheric backdrop.',
  },
  {
    id: 'split-card',
    name: 'Split Showcase',
    description: 'Editorial two-column stage pairing crisp cover art with typography.',
  },
  {
    id: 'bottom-left-minimal',
    name: 'Lower-Third Card',
    description: 'Sleek broadcast lower-left artwork badge with wide stage room.',
  },
  {
    id: 'backdrop-only',
    name: 'Full Backdrop',
    description: 'Frameless dimmed artwork canvas putting focus on visualizer & title.',
  },
  {
    id: 'framed-center',
    name: 'Framed Center',
    description: 'Elevated centered album sleeve above the spectrum baseline.',
  },
];

export const PALETTE_PRESETS: { name: string; colors: [string, string, string] }[] = [
  { name: 'Factory Crimson', colors: ['#dc2626', '#f87171', '#fecaca'] },
  { name: 'Crimson Gold', colors: ['#ef4444', '#f59e0b', '#fda4af'] },
  { name: 'Sunset Synth', colors: ['#f43f5e', '#fb923c', '#facc15'] },
  { name: 'Electric Indigo', colors: ['#6366f1', '#22d3ee', '#c084fc'] },
  { name: 'Catppuccin Mauve', colors: ['#cba6f7', '#89b4fa', '#94e2d5'] },
  { name: 'Emerald Cyber', colors: ['#10b981', '#06b6d4', '#a3e635'] },
  { name: 'Monochrome Ice', colors: ['#f8fafc', '#94a3b8', '#38bdf8'] },
];

export const DEFAULT_EFFECTS_CONFIG: VisualizerEffectsConfig = {
  audioReactive: true,
  glow: true,
  beatPulse: true,
  beatPulseAmount: 1.0,
  bassFlash: true,
  bassFlashIntensity: 0.55,
  ambientParticles: true,
  ambientParticleDensity: 40,
  mirrorReflection: true,
  reflectionOpacity: 0.34,
  scanlines: false,
  scanlinesIntensity: 0.22,
  chromaticShift: false,
  chromaticShiftAmount: 0.9,
  artworkMotion: true,
  artworkMotionAmount: 0.85,
};

export function setAllEffectsEnabled(
  effects: VisualizerEffectsConfig,
  enabled: boolean,
): VisualizerEffectsConfig {
  const next = { ...effects };
  for (const key of EFFECT_TOGGLE_KEYS) {
    next[key] = enabled;
  }
  return next;
}

export function countEnabledEffects(effects: VisualizerEffectsConfig): number {
  let count = 0;
  for (const key of EFFECT_TOGGLE_KEYS) {
    if (effects[key]) {
      count++;
    }
  }
  return count;
}

export function areAllEffectsEnabled(effects: VisualizerEffectsConfig): boolean {
  return countEnabledEffects(effects) === EFFECT_TOGGLE_KEYS.length;
}

export const DEFAULT_VISUALIZER_CONFIG: VisualizerConfig = {
  profile: 'bars',
  imagePreset: 'top-left-backdrop',
  title: 'The Factory',
  artist: 'Multifaros',
  subtitle: 'Chip Music • Free Music Archive (CC BY 3.0)',
  showTimeProgress: true,
  typography: 'modern',
  artworkScale: 1,
  labelAlign: 'auto',
  labelOffsetY: 0,
  labelLineSpacing: 1.22,
  labels: createLabelsForTypographyPreset('modern'),
  sensitivity: 1.15,
  barCount: 64,
  glowIntensity: 0.72,
  backdropBlur: 18,
  backdropDim: 0.56,
  imageCornerRadius: 18,
  syncPaletteWithTheme: false,
  customColors: ['#dc2626', '#f87171', '#fecaca'],
  effects: DEFAULT_EFFECTS_CONFIG,
  lyrics: DEFAULT_LYRICS_CONFIG,
};
