export type VisualizerProfileId = 'bars' | 'wave' | 'circle' | 'orbital' | 'mirror' | 'particles';

export type ImagePresetId =
  | 'top-left-backdrop'
  | 'center-vinyl'
  | 'split-card'
  | 'bottom-left-minimal'
  | 'backdrop-only'
  | 'framed-center';

export type TypographyStyle = 'modern' | 'editorial' | 'mono' | 'bold-display';

export interface VisualizerConfig {
  profile: VisualizerProfileId;
  imagePreset: ImagePresetId;
  title: string;
  artist: string;
  subtitle: string;
  showTimeProgress: boolean;
  typography: TypographyStyle;
  sensitivity: number;
  barCount: number;
  glowIntensity: number;
  backdropBlur: number;
  backdropDim: number;
  imageCornerRadius: number;
  beatPulse: boolean;
  syncPaletteWithTheme: boolean;
  customColors: [string, string, string];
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
  { name: 'Electric Indigo', colors: ['#6366f1', '#22d3ee', '#c084fc'] },
  { name: 'Catppuccin Mauve', colors: ['#cba6f7', '#89b4fa', '#94e2d5'] },
  { name: 'Sunset Synth', colors: ['#f43f5e', '#fb923c', '#facc15'] },
  { name: 'Emerald Cyber', colors: ['#10b981', '#06b6d4', '#a3e635'] },
  { name: 'Crimson Gold', colors: ['#ef4444', '#f59e0b', '#fda4af'] },
  { name: 'Monochrome Ice', colors: ['#f8fafc', '#94a3b8', '#38bdf8'] },
];

export const DEFAULT_VISUALIZER_CONFIG: VisualizerConfig = {
  profile: 'bars',
  imagePreset: 'top-left-backdrop',
  title: 'Neon Horizon',
  artist: 'BanguDevClub',
  subtitle: 'MusViz Studio • 4K Audio Reactive',
  showTimeProgress: true,
  typography: 'modern',
  sensitivity: 1.15,
  barCount: 64,
  glowIntensity: 0.72,
  backdropBlur: 18,
  backdropDim: 0.56,
  imageCornerRadius: 18,
  beatPulse: true,
  syncPaletteWithTheme: true,
  customColors: ['#cba6f7', '#89b4fa', '#94e2d5'],
};
