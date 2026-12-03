import { useRef, useState, type DragEvent } from 'react';
import type { DecodedAudioAsset } from '../audio/decode-client.ts';
import {
  ALL_MEDIABUNNY_COMPRESSED_AUDIO_CODECS,
  ALL_MEDIABUNNY_PCM_CODECS,
  ALL_MEDIABUNNY_VIDEO_CODECS,
  AUDIO_CODEC_META,
  CONTAINER_FORMATS,
  FPS_OPTIONS,
  QUALITY_LEVELS,
  RESOLUTION_PRESETS,
  VIDEO_CODEC_META,
  findContainersForCodecs,
  getContainerSupportedCodecs,
  type CodecCapabilityMap,
  type ContainerId,
  type ExportSettings,
  type HardwareAccelMode,
} from '../export/codecs.ts';
import type { ExportProgressInfo, ExportResult } from '../export/export-client.ts';
import type { LoadedImageAsset } from '../utils/image.ts';
import {
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_LYRICS_CONFIG,
  DEFAULT_VISUALIZER_CONFIG,
  EFFECT_DEFINITIONS,
  EFFECT_TOGGLE_KEYS,
  FONT_FAMILY_OPTIONS,
  FONT_WEIGHT_OPTIONS,
  IMAGE_PRESETS,
  LABEL_ALIGN_OPTIONS,
  LABEL_DEFINITIONS,
  PALETTE_PRESETS,
  VISUALIZER_PROFILES,
  areAllEffectsEnabled,
  countEnabledEffects,
  createLabelsForTypographyPreset,
  setAllEffectsEnabled,
  type EffectToggleKey,
  type FontFamilyId,
  type FontWeightOption,
  type LabelKey,
  type LabelStyleConfig,
  type TypographyStyle,
  type VisualizerConfig,
  type VisualizerEffectsConfig,
  type VisualizerLyricsConfig,
} from '../visualizer/types.ts';
import {
  CaptionsIcon,
  DownloadIcon,
  ImageIcon,
  MusicIcon,
  RotateCcwIcon,
  SlidersIcon,
  SparklesIcon,
  WandIcon,
} from './Icons.tsx';
import { LyricsPanel } from './LyricsPanel.tsx';

type InspectorTab = 'media' | 'visualizer' | 'effects' | 'lyrics' | 'layout' | 'export';

interface EffectSliderSpec {
  label: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  getValue: (config: VisualizerConfig) => number;
  applyValue: (value: number, config: VisualizerConfig) => Partial<VisualizerConfig>;
}

const EFFECT_SLIDERS: Record<EffectToggleKey, EffectSliderSpec> = {
  audioReactive: {
    label: 'Sensitivity',
    min: 0.5,
    max: 2.2,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
    getValue: (c) => c.sensitivity,
    applyValue: (v) => ({ sensitivity: v }),
  },
  glow: {
    label: 'Glow Bloom',
    min: 0,
    max: 1,
    step: 0.05,
    format: (v) => `${Math.round(v * 100)}%`,
    getValue: (c) => c.glowIntensity,
    applyValue: (v) => ({ glowIntensity: v }),
  },
  beatPulse: {
    label: 'Pulse Strength',
    min: 0.2,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
    getValue: (c) => c.effects.beatPulseAmount,
    applyValue: (v, c) => ({ effects: { ...c.effects, beatPulseAmount: v } }),
  },
  bassFlash: {
    label: 'Aura Intensity',
    min: 0.1,
    max: 1.0,
    step: 0.05,
    format: (v) => `${Math.round(v * 100)}%`,
    getValue: (c) => c.effects.bassFlashIntensity,
    applyValue: (v, c) => ({ effects: { ...c.effects, bassFlashIntensity: v } }),
  },
  ambientParticles: {
    label: 'Ember Density',
    min: 12,
    max: 96,
    step: 4,
    format: (v) => `${Math.round(v)} particles`,
    getValue: (c) => c.effects.ambientParticleDensity,
    applyValue: (v, c) => ({ effects: { ...c.effects, ambientParticleDensity: v } }),
  },
  mirrorReflection: {
    label: 'Reflection Opacity',
    min: 0.1,
    max: 0.75,
    step: 0.02,
    format: (v) => `${Math.round(v * 100)}%`,
    getValue: (c) => c.effects.reflectionOpacity,
    applyValue: (v, c) => ({ effects: { ...c.effects, reflectionOpacity: v } }),
  },
  artworkMotion: {
    label: 'Motion Amplitude',
    min: 0.2,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
    getValue: (c) => c.effects.artworkMotionAmount,
    applyValue: (v, c) => ({ effects: { ...c.effects, artworkMotionAmount: v } }),
  },
  chromaticShift: {
    label: 'RGB Split Offset',
    min: 0.2,
    max: 2.0,
    step: 0.05,
    format: (v) => `${v.toFixed(2)}×`,
    getValue: (c) => c.effects.chromaticShiftAmount,
    applyValue: (v, c) => ({ effects: { ...c.effects, chromaticShiftAmount: v } }),
  },
  scanlines: {
    label: 'Scanline Darkness',
    min: 0.05,
    max: 0.5,
    step: 0.02,
    format: (v) => `${Math.round(v * 100)}%`,
    getValue: (c) => c.effects.scanlinesIntensity,
    applyValue: (v, c) => ({ effects: { ...c.effects, scanlinesIntensity: v } }),
  },
};

interface InspectorPanelProps {
  audio: DecodedAudioAsset | null;
  image: LoadedImageAsset | null;
  config: VisualizerConfig;
  palette: [string, string, string];
  exportSettings: ExportSettings;
  capabilities: CodecCapabilityMap | null;
  isDecoding: boolean;
  decodeError: string | null;
  isExporting: boolean;
  exportProgress: ExportProgressInfo | null;
  exportResult: ExportResult | null;
  exportError: string | null;
  onAudioFileSelected: (file: File) => void;
  onImageFileSelected: (file: File) => void;
  onUseEmbeddedCover: () => void;
  onLoadSample: () => void;
  onLoadDemo: () => void;
  onResetMedia: () => void;
  onConfigChange: (patch: Partial<VisualizerConfig>) => void;
  onExportSettingsChange: (patch: Partial<ExportSettings>) => void;
  onResetExport: () => void;
  onStartExport: () => void;
  onCancelExport: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function InspectorPanel({
  audio,
  image,
  config,
  palette,
  exportSettings,
  capabilities,
  isDecoding,
  decodeError,
  isExporting,
  exportProgress,
  exportResult,
  exportError,
  onAudioFileSelected,
  onImageFileSelected,
  onUseEmbeddedCover,
  onLoadSample,
  onLoadDemo,
  onResetMedia,
  onConfigChange,
  onExportSettingsChange,
  onResetExport,
  onStartExport,
  onCancelExport,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('media');
  const [dragTarget, setDragTarget] = useState<'audio' | 'image' | null>(null);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (kind: 'audio' | 'image') => (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragTarget(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) {
      return;
    }
    if (kind === 'audio') {
      onAudioFileSelected(file);
    } else {
      onImageFileSelected(file);
    }
  };

  const containerSupport = getContainerSupportedCodecs(exportSettings.container);
  const videoInContainer = containerSupport.video.includes(exportSettings.videoCodec);
  const audioInContainer = containerSupport.audio.includes(exportSettings.audioCodec);
  const videoEncodable = capabilities
    ? capabilities.videoEncodable[exportSettings.videoCodec]
    : true;
  const audioEncodable = capabilities
    ? capabilities.audioEncodable[exportSettings.audioCodec]
    : true;

  const compatibleContainers = findContainersForCodecs(
    exportSettings.videoCodec,
    exportSettings.audioCodec,
  );
  const canStartExport =
    Boolean(audio) &&
    !isDecoding &&
    !isExporting &&
    videoInContainer &&
    audioInContainer &&
    videoEncodable &&
    audioEncodable;

  const enabledEffectCount = countEnabledEffects(config.effects);
  const allEffectsEnabled = areAllEffectsEnabled(config.effects);

  const updateEffects = (patch: Partial<VisualizerEffectsConfig>) => {
    onConfigChange({ effects: { ...config.effects, ...patch } });
  };

  const updateLabelStyle = (key: LabelKey, patch: Partial<LabelStyleConfig>) => {
    onConfigChange({
      labels: {
        ...config.labels,
        [key]: { ...config.labels[key], ...patch },
      },
    });
  };

  const resetVisualizerStep = () => {
    onConfigChange({
      profile: DEFAULT_VISUALIZER_CONFIG.profile,
      barCount: DEFAULT_VISUALIZER_CONFIG.barCount,
      syncPaletteWithTheme: DEFAULT_VISUALIZER_CONFIG.syncPaletteWithTheme,
      customColors: DEFAULT_VISUALIZER_CONFIG.customColors,
    });
  };

  const resetEffectsStep = () => {
    onConfigChange({
      sensitivity: DEFAULT_VISUALIZER_CONFIG.sensitivity,
      glowIntensity: DEFAULT_VISUALIZER_CONFIG.glowIntensity,
      effects: { ...DEFAULT_EFFECTS_CONFIG },
    });
  };

  const resetLyricsStep = () => {
    onConfigChange({
      lyrics: { ...DEFAULT_LYRICS_CONFIG },
    });
  };

  const updateLyrics = (patch: Partial<VisualizerLyricsConfig>) => {
    onConfigChange({ lyrics: { ...config.lyrics, ...patch } });
  };

  const resetLayoutStep = () => {
    onConfigChange({
      imagePreset: DEFAULT_VISUALIZER_CONFIG.imagePreset,
      artworkScale: DEFAULT_VISUALIZER_CONFIG.artworkScale,
      backdropBlur: DEFAULT_VISUALIZER_CONFIG.backdropBlur,
      backdropDim: DEFAULT_VISUALIZER_CONFIG.backdropDim,
      imageCornerRadius: DEFAULT_VISUALIZER_CONFIG.imageCornerRadius,
      typography: DEFAULT_VISUALIZER_CONFIG.typography,
      labelAlign: DEFAULT_VISUALIZER_CONFIG.labelAlign,
      labelOffsetY: DEFAULT_VISUALIZER_CONFIG.labelOffsetY,
      labelLineSpacing: DEFAULT_VISUALIZER_CONFIG.labelLineSpacing,
      labels: createLabelsForTypographyPreset(DEFAULT_VISUALIZER_CONFIG.typography),
      showTimeProgress: DEFAULT_VISUALIZER_CONFIG.showTimeProgress,
    });
  };

  const stepToolbarMeta: Record<
    InspectorTab,
    { title: string; resetLabel: string; onReset: () => void; disabled?: boolean }
  > = {
    media: {
      title: 'Step 1 • Media Source',
      resetLabel: 'Reset Media',
      onReset: onResetMedia,
      disabled: isDecoding || isExporting,
    },
    visualizer: {
      title: 'Step 2 • Visualizer Style',
      resetLabel: 'Reset Visualizer',
      onReset: resetVisualizerStep,
    },
    effects: {
      title: 'Step 3 • Visual Effects',
      resetLabel: 'Reset Effects',
      onReset: resetEffectsStep,
    },
    lyrics: {
      title: 'Step 4 • Timed Lyrics',
      resetLabel: 'Reset Lyrics',
      onReset: resetLyricsStep,
    },
    layout: {
      title: 'Step 5 • Layout & Labels',
      resetLabel: 'Reset Layout',
      onReset: resetLayoutStep,
    },
    export: {
      title: 'Step 6 • Render & Export',
      resetLabel: 'Reset Export',
      onReset: onResetExport,
      disabled: isExporting,
    },
  };
  const currentStepMeta = stepToolbarMeta[activeTab];

  return (
    <aside className="inspector-card" aria-label="Studio Inspector">
      <nav className="tab-strip" aria-label="Inspector wizard steps">
        <button
          type="button"
          className={`tab-btn${activeTab === 'media' ? ' active' : ''}`}
          onClick={() => setActiveTab('media')}
        >
          <MusicIcon size={16} />
          <span>Media</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'visualizer' ? ' active' : ''}`}
          onClick={() => setActiveTab('visualizer')}
        >
          <SparklesIcon size={16} />
          <span>Visualizer</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'effects' ? ' active' : ''}`}
          onClick={() => setActiveTab('effects')}
        >
          <WandIcon size={16} />
          <span>Effects</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'lyrics' ? ' active' : ''}`}
          onClick={() => setActiveTab('lyrics')}
        >
          <CaptionsIcon size={16} />
          <span>Lyrics</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'layout' ? ' active' : ''}`}
          onClick={() => setActiveTab('layout')}
        >
          <SlidersIcon size={16} />
          <span>Layout</span>
        </button>
        <button
          type="button"
          className={`tab-btn${activeTab === 'export' ? ' active' : ''}`}
          onClick={() => setActiveTab('export')}
        >
          <DownloadIcon size={16} />
          <span>Export</span>
        </button>
      </nav>

      <div className="inspector-body">
        <div className="step-toolbar">
          <span className="step-toolbar-title">{currentStepMeta.title}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={currentStepMeta.onReset}
            disabled={currentStepMeta.disabled}
          >
            <RotateCcwIcon size={13} />
            <span>{currentStepMeta.resetLabel}</span>
          </button>
        </div>

        {activeTab === 'media' && (
          <>
            <div className="section-block">
              <h2 className="section-title">
                <span>Audio Source</span>
                <div className="chip-row">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onLoadSample}
                    disabled={isDecoding || isExporting}
                  >
                    Load Sample
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onLoadDemo}
                    disabled={isDecoding || isExporting}
                  >
                    Synth Demo
                  </button>
                </div>
              </h2>

              <div
                className={`dropzone${dragTarget === 'audio' ? ' dragging' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => audioInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    audioInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTarget('audio');
                }}
                onDragLeave={() => setDragTarget(null)}
                onDrop={handleDrop('audio')}
              >
                <MusicIcon size={22} />
                <span className="dropzone-title">
                  {audio ? audio.fileName : 'Drop audio file or click to upload'}
                </span>
                <span className="dropzone-sub">MP3, WAV, FLAC, M4A, AAC, OGG, Opus, WebM, MP4</span>
                <input
                  ref={audioInputRef}
                  type="file"
                  className="sr-only"
                  accept="audio/*,video/*,.mp3,.wav,.flac,.ogg,.aac,.m4a,.opus,.webm,.mp4,.mov,.mkv,.ts"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onAudioFileSelected(file);
                    }
                    e.target.value = '';
                  }}
                />
              </div>

              {decodeError && <div className="status-box error">{decodeError}</div>}

              {audio && (
                <div className="status-box ok">
                  <div className="codec-meta-line">
                    <span>Container / Codec</span>
                    <strong>
                      {audio.formatName} • {(audio.codec ?? 'pcm').toUpperCase()}
                    </strong>
                  </div>
                  <div className="codec-meta-line">
                    <span>PCM Stream</span>
                    <strong>
                      {audio.sampleRate} Hz • {audio.numberOfChannels} ch •{' '}
                      {audio.duration.toFixed(1)}s
                    </strong>
                  </div>
                  <div className="codec-meta-line">
                    <span>Mediabunny Decode</span>
                    <strong>
                      {audio.decodeMode === 'parallel-workers'
                        ? `${audio.workerCount} parallel workers`
                        : '1 worker'}{' '}
                      ({audio.decodeTimeMs} ms)
                    </strong>
                  </div>
                </div>
              )}
            </div>

            <div className="section-block">
              <h2 className="section-title">
                <span>Artwork Image</span>
                {audio?.metadata.coverDataUrl && (
                  <button type="button" className="btn btn-sm" onClick={onUseEmbeddedCover}>
                    Use Embedded Art
                  </button>
                )}
              </h2>

              <div
                className={`dropzone${dragTarget === 'image' ? ' dragging' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => imageInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    imageInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragTarget('image');
                }}
                onDragLeave={() => setDragTarget(null)}
                onDrop={handleDrop('image')}
              >
                <ImageIcon size={22} />
                <span className="dropzone-title">
                  {image ? image.fileName : 'Drop cover artwork or click to upload'}
                </span>
                <span className="dropzone-sub">PNG, JPG, WebP, SVG, AVIF</span>
                <input
                  ref={imageInputRef}
                  type="file"
                  className="sr-only"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      onImageFileSelected(file);
                    }
                    e.target.value = '';
                  }}
                />
              </div>

              {image && (
                <div className="status-box">
                  <div className="thumb-row">
                    <img src={image.previewUrl} alt="Uploaded artwork" className="thumb-preview" />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.8rem' }}>{image.fileName}</div>
                      <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                        {image.width} × {image.height} px • Preset: {config.imagePreset}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'visualizer' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Visualizer Profile</h2>
              <div className="preset-grid">
                {VISUALIZER_PROFILES.map((profile) => {
                  const active = config.profile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      className={`preset-card${active ? ' active' : ''}`}
                      onClick={() => onConfigChange({ profile: profile.id })}
                    >
                      <span className="preset-name">{profile.name}</span>
                      <span className="preset-desc">{profile.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">Spectrum Geometry</h2>
              <label className="field">
                <span className="field-label">
                  <span>Spectrum Density</span>
                  <span className="field-value">{config.barCount} bands</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={24}
                  max={96}
                  step={4}
                  value={config.barCount}
                  onChange={(e) => onConfigChange({ barCount: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="section-block">
              <h2 className="section-title">Visualizer Colors</h2>

              <label className="toggle-row">
                <span>Sync Visualizer Palette with Theme</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={config.syncPaletteWithTheme}
                    onChange={(e) => onConfigChange({ syncPaletteWithTheme: e.target.checked })}
                  />
                </span>
              </label>

              <div className="chip-row">
                {PALETTE_PRESETS.map((preset) => {
                  const isActive =
                    !config.syncPaletteWithTheme &&
                    preset.colors.every((hex, i) => config.customColors[i] === hex);
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      className={`chip-btn${isActive ? ' active' : ''}`}
                      onClick={() =>
                        onConfigChange({
                          syncPaletteWithTheme: false,
                          customColors: preset.colors,
                        })
                      }
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>

              <div className="field-grid">
                {(['Primary', 'Secondary', 'Highlight'] as const).map((label, idx) => (
                  <label key={label} className="field">
                    <span className="field-label">{label}</span>
                    <input
                      type="color"
                      value={palette[idx]}
                      onChange={(e) => {
                        const next: [string, string, string] = [...palette] as [
                          string,
                          string,
                          string,
                        ];
                        next[idx] = e.target.value;
                        onConfigChange({
                          syncPaletteWithTheme: false,
                          customColors: next,
                        });
                      }}
                      style={{
                        width: '100%',
                        height: '32px',
                        border: '1px solid var(--border-color)',
                        borderRadius: '6px',
                        background: 'transparent',
                        cursor: 'pointer',
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {activeTab === 'effects' && (
          <>
            <div className="section-block">
              <h2 className="section-title">
                <span>Effects Pipeline</span>
                <span className="field-value">
                  {enabledEffectCount} / {EFFECT_TOGGLE_KEYS.length} active
                </span>
              </h2>
              <div className="chip-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={allEffectsEnabled}
                  onClick={() =>
                    onConfigChange({ effects: setAllEffectsEnabled(config.effects, true) })
                  }
                >
                  Enable All Effects
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={enabledEffectCount === 0}
                  onClick={() =>
                    onConfigChange({ effects: setAllEffectsEnabled(config.effects, false) })
                  }
                >
                  Disable All Effects
                </button>
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">Audio Reactivity &amp; Visual FX</h2>
              {EFFECT_DEFINITIONS.map((def) => {
                const enabled = config.effects[def.key];
                const slider = EFFECT_SLIDERS[def.key];
                const sliderValue = slider.getValue(config);
                return (
                  <div key={def.key} className={`effect-card${enabled ? ' active' : ''}`}>
                    <div className="effect-header">
                      <div className="effect-info">
                        <span className="effect-name">{def.name}</span>
                        <span className="effect-desc">{def.description}</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          aria-label={def.name}
                          checked={enabled}
                          onChange={(e) => updateEffects({ [def.key]: e.target.checked })}
                        />
                      </label>
                    </div>

                    {enabled && (
                      <label className="field">
                        <span className="field-label">
                          <span>{slider.label}</span>
                          <span className="field-value">{slider.format(sliderValue)}</span>
                        </span>
                        <input
                          type="range"
                          className="range-input"
                          aria-label={slider.label}
                          min={slider.min}
                          max={slider.max}
                          step={slider.step}
                          value={sliderValue}
                          onChange={(e) =>
                            onConfigChange(slider.applyValue(Number(e.target.value), config))
                          }
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {activeTab === 'lyrics' && (
          <LyricsPanel
            audio={audio}
            lyrics={config.lyrics}
            palette={palette}
            onLyricsChange={updateLyrics}
          />
        )}

        {activeTab === 'layout' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Image Layout Presets</h2>
              <div className="preset-grid">
                {IMAGE_PRESETS.map((preset) => {
                  const active = config.imagePreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      className={`preset-card${active ? ' active' : ''}`}
                      onClick={() => onConfigChange({ imagePreset: preset.id })}
                    >
                      <span className="preset-name">
                        <span>{preset.name}</span>
                        {preset.badge && <span className="brand-badge">{preset.badge}</span>}
                      </span>
                      <span className="preset-desc">{preset.description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">Backdrop &amp; Frame</h2>

              <label className="field">
                <span className="field-label">
                  <span>Artwork Scale</span>
                  <span className="field-value">{config.artworkScale.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0.65}
                  max={1.45}
                  step={0.05}
                  value={config.artworkScale}
                  onChange={(e) => onConfigChange({ artworkScale: Number(e.target.value) })}
                />
              </label>

              <label className="field">
                <span className="field-label">
                  <span>Backdrop Blur</span>
                  <span className="field-value">{config.backdropBlur}px</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0}
                  max={36}
                  step={1}
                  value={config.backdropBlur}
                  onChange={(e) => onConfigChange({ backdropBlur: Number(e.target.value) })}
                />
              </label>

              <label className="field">
                <span className="field-label">
                  <span>Backdrop Dim</span>
                  <span className="field-value">{Math.round(config.backdropDim * 100)}%</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0.1}
                  max={0.9}
                  step={0.02}
                  value={config.backdropDim}
                  onChange={(e) => onConfigChange({ backdropDim: Number(e.target.value) })}
                />
              </label>

              <label className="field">
                <span className="field-label">
                  <span>Artwork Radius</span>
                  <span className="field-value">{config.imageCornerRadius}px</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0}
                  max={48}
                  step={2}
                  value={config.imageCornerRadius}
                  onChange={(e) => onConfigChange({ imageCornerRadius: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="section-block">
              <h2 className="section-title">Text Labels &amp; Typography</h2>

              <label className="field">
                <span className="field-label">Typography Style</span>
                <select
                  className="select-input"
                  value={config.typography}
                  onChange={(e) => {
                    const nextStyle = e.target.value as TypographyStyle;
                    onConfigChange({
                      typography: nextStyle,
                      labels: createLabelsForTypographyPreset(nextStyle),
                    });
                  }}
                >
                  <option value="modern">Modern Sans</option>
                  <option value="editorial">Editorial Serif</option>
                  <option value="mono">Techno Monospace</option>
                  <option value="bold-display">Bold Display</option>
                </select>
              </label>

              <div className="field">
                <span className="field-label">Label Alignment</span>
                <div className="chip-row">
                  {LABEL_ALIGN_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      className={`chip-btn${config.labelAlign === opt.value ? ' active' : ''}`}
                      onClick={() => onConfigChange({ labelAlign: opt.value })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field-grid">
                <label className="field">
                  <span className="field-label">
                    <span>Vertical Offset</span>
                    <span className="field-value">
                      {config.labelOffsetY > 0 ? `+${config.labelOffsetY}` : config.labelOffsetY}px
                    </span>
                  </span>
                  <input
                    type="range"
                    className="range-input"
                    min={-80}
                    max={80}
                    step={2}
                    value={config.labelOffsetY}
                    onChange={(e) => onConfigChange({ labelOffsetY: Number(e.target.value) })}
                  />
                </label>

                <label className="field">
                  <span className="field-label">
                    <span>Line Spacing</span>
                    <span className="field-value">{config.labelLineSpacing.toFixed(2)}×</span>
                  </span>
                  <input
                    type="range"
                    className="range-input"
                    min={0.9}
                    max={1.65}
                    step={0.05}
                    value={config.labelLineSpacing}
                    onChange={(e) => onConfigChange({ labelLineSpacing: Number(e.target.value) })}
                  />
                </label>
              </div>

              {LABEL_DEFINITIONS.map((def) => {
                const style = config.labels[def.key];
                const pickerColor =
                  style.color === 'auto'
                    ? def.key === 'artist'
                      ? palette[1]
                      : def.defaultAutoColorHex
                    : style.color;
                const familyLabel =
                  FONT_FAMILY_OPTIONS.find((opt) => opt.id === style.fontFamily)?.label ??
                  style.fontFamily;
                return (
                  <div key={def.key} className="label-card">
                    <div className="label-card-header">
                      <span className="label-card-title">{def.name}</span>
                      <span className="field-value">
                        {familyLabel} • {style.fontSize}px
                      </span>
                    </div>

                    <input
                      type="text"
                      aria-label={def.name}
                      className="text-input"
                      placeholder={def.placeholder}
                      value={config[def.key]}
                      onChange={(e) => onConfigChange({ [def.key]: e.target.value })}
                    />

                    <div className="field-grid">
                      <label className="field">
                        <span className="field-label">Font Family</span>
                        <select
                          aria-label={`${def.name} Font Family`}
                          className="select-input"
                          value={style.fontFamily}
                          onChange={(e) =>
                            updateLabelStyle(def.key, {
                              fontFamily: e.target.value as FontFamilyId,
                            })
                          }
                        >
                          {FONT_FAMILY_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="field">
                        <span className="field-label">Weight</span>
                        <select
                          aria-label={`${def.name} Font Weight`}
                          className="select-input"
                          value={style.fontWeight}
                          onChange={(e) =>
                            updateLabelStyle(def.key, {
                              fontWeight: e.target.value as FontWeightOption,
                            })
                          }
                        >
                          {FONT_WEIGHT_OPTIONS.map((w) => (
                            <option key={w.value} value={w.value}>
                              {w.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="field">
                      <span className="field-label">
                        <span>Font Size</span>
                        <span className="field-value">{style.fontSize}px</span>
                      </span>
                      <input
                        type="range"
                        aria-label={`${def.name} Font Size`}
                        className="range-input"
                        min={def.minSize}
                        max={def.maxSize}
                        step={1}
                        value={style.fontSize}
                        onChange={(e) =>
                          updateLabelStyle(def.key, { fontSize: Number(e.target.value) })
                        }
                      />
                    </label>

                    <label className="field">
                      <span className="field-label">
                        <span>Letter Spacing</span>
                        <span className="field-value">{style.letterSpacing}px</span>
                      </span>
                      <input
                        type="range"
                        aria-label={`${def.name} Letter Spacing`}
                        className="range-input"
                        min={-2}
                        max={12}
                        step={0.5}
                        value={style.letterSpacing}
                        onChange={(e) =>
                          updateLabelStyle(def.key, { letterSpacing: Number(e.target.value) })
                        }
                      />
                    </label>

                    <div className="label-tweak-row">
                      <div className="label-inline-tools">
                        <input
                          type="color"
                          aria-label={`${def.name} Color`}
                          className="label-color-input"
                          value={pickerColor}
                          onChange={(e) => updateLabelStyle(def.key, { color: e.target.value })}
                        />
                        <button
                          type="button"
                          aria-label={`${def.name} Auto Color`}
                          className={`chip-btn${style.color === 'auto' ? ' active' : ''}`}
                          onClick={() => updateLabelStyle(def.key, { color: 'auto' })}
                        >
                          Auto
                        </button>
                      </div>

                      <div className="label-inline-tools">
                        <button
                          type="button"
                          aria-label={`${def.name} Uppercase`}
                          aria-pressed={style.uppercase}
                          className={`chip-btn${style.uppercase ? ' active' : ''}`}
                          onClick={() => updateLabelStyle(def.key, { uppercase: !style.uppercase })}
                        >
                          AA
                        </button>
                        <button
                          type="button"
                          aria-label={`${def.name} Italic`}
                          aria-pressed={style.italic}
                          className={`chip-btn${style.italic ? ' active' : ''}`}
                          onClick={() => updateLabelStyle(def.key, { italic: !style.italic })}
                        >
                          <em>I</em>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

              <label className="toggle-row">
                <span>Show Progress Bar &amp; Timecode</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={config.showTimeProgress}
                    onChange={(e) => onConfigChange({ showTimeProgress: e.target.checked })}
                  />
                </span>
              </label>
            </div>
          </>
        )}

        {activeTab === 'export' && (
          <>
            <div className="section-block">
              <h2 className="section-title">Resolution &amp; Frame Rate</h2>

              <div className="field">
                <span className="field-label">Video Resolution</span>
                <div className="chip-row">
                  {RESOLUTION_PRESETS.map((res) => (
                    <button
                      key={res.id}
                      type="button"
                      className={`chip-btn${exportSettings.resolution === res.id ? ' active' : ''}`}
                      onClick={() => onExportSettingsChange({ resolution: res.id })}
                    >
                      {res.id} ({res.tag})
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <span className="field-label">Frame Rate (FPS)</span>
                <div className="chip-row">
                  {FPS_OPTIONS.map((fps) => (
                    <button
                      key={fps}
                      type="button"
                      className={`chip-btn${exportSettings.fps === fps ? ' active' : ''}`}
                      onClick={() => onExportSettingsChange({ fps })}
                    >
                      {fps} fps
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="section-block">
              <h2 className="section-title">Container &amp; Mediabunny Codecs</h2>

              <label className="field">
                <span className="field-label">Output Container</span>
                <select
                  className="select-input"
                  value={exportSettings.container}
                  onChange={(e) =>
                    onExportSettingsChange({ container: e.target.value as ContainerId })
                  }
                >
                  {CONTAINER_FORMATS.map((fmt) => (
                    <option key={fmt.id} value={fmt.id}>
                      {fmt.label} ({fmt.extension})
                    </option>
                  ))}
                </select>
              </label>

              <label className="field">
                <span className="field-label">
                  <span>Video Codec</span>
                  <span
                    className={
                      !videoInContainer ? 'badge-warn' : videoEncodable ? 'badge-ok' : 'badge-bad'
                    }
                  >
                    {!videoInContainer
                      ? 'Not in container'
                      : videoEncodable
                        ? 'Supported'
                        : 'Browser N/A'}
                  </span>
                </span>
                <select
                  className="select-input"
                  value={exportSettings.videoCodec}
                  onChange={(e) =>
                    onExportSettingsChange({
                      videoCodec: e.target.value as ExportSettings['videoCodec'],
                    })
                  }
                >
                  {ALL_MEDIABUNNY_VIDEO_CODECS.map((codec) => {
                    const meta = VIDEO_CODEC_META[codec];
                    const inContainer = containerSupport.video.includes(codec);
                    const supported = capabilities ? capabilities.videoEncodable[codec] : true;
                    const suffix = !inContainer
                      ? ' [Switch Container]'
                      : !supported
                        ? ' [Unsupported in Browser]'
                        : '';
                    return (
                      <option key={codec} value={codec}>
                        {meta.label} ({codec}){suffix}
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="field">
                <span className="field-label">
                  <span>Audio Codec</span>
                  <span
                    className={
                      !audioInContainer ? 'badge-warn' : audioEncodable ? 'badge-ok' : 'badge-bad'
                    }
                  >
                    {!audioInContainer
                      ? 'Not in container'
                      : audioEncodable
                        ? 'Supported'
                        : 'Browser N/A'}
                  </span>
                </span>
                <select
                  className="select-input"
                  value={exportSettings.audioCodec}
                  onChange={(e) =>
                    onExportSettingsChange({
                      audioCodec: e.target.value as ExportSettings['audioCodec'],
                    })
                  }
                >
                  <optgroup label="Compressed & Lossless Codecs">
                    {ALL_MEDIABUNNY_COMPRESSED_AUDIO_CODECS.map((codec) => {
                      const meta = AUDIO_CODEC_META[codec];
                      const inContainer = containerSupport.audio.includes(codec);
                      const supported = capabilities ? capabilities.audioEncodable[codec] : true;
                      const suffix = !inContainer
                        ? ' [Switch Container]'
                        : !supported
                          ? ' [Unsupported in Browser]'
                          : '';
                      return (
                        <option key={codec} value={codec}>
                          {meta.label} ({codec}){suffix}
                        </option>
                      );
                    })}
                  </optgroup>
                  <optgroup label="Uncompressed PCM (Built-in Mediabunny Encoders)">
                    {ALL_MEDIABUNNY_PCM_CODECS.map((codec) => {
                      const meta = AUDIO_CODEC_META[codec];
                      const inContainer = containerSupport.audio.includes(codec);
                      const suffix = !inContainer ? ' [Use MOV / MP4 / MKV]' : '';
                      return (
                        <option key={codec} value={codec}>
                          {meta.label} ({codec}){suffix}
                        </option>
                      );
                    })}
                  </optgroup>
                </select>
              </label>

              {(!videoInContainer || !audioInContainer) && (
                <div className="status-box warn">
                  <span>
                    Selected container ({exportSettings.container.toUpperCase()}) does not support{' '}
                    {!videoInContainer ? exportSettings.videoCodec : exportSettings.audioCodec}.
                  </span>
                  {compatibleContainers.length > 0 && (
                    <div className="chip-row">
                      {compatibleContainers.map((c) => (
                        <button
                          key={c}
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onExportSettingsChange({ container: c })}
                        >
                          Switch to {c.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {(!videoEncodable || !audioEncodable) && (
                <div className="status-box warn">
                  <span>
                    Your browser&apos;s WebCodecs implementation does not natively support encoding{' '}
                    {!videoEncodable ? exportSettings.videoCodec.toUpperCase() : ''}{' '}
                    {!videoEncodable && !audioEncodable ? 'or ' : ''}
                    {!audioEncodable ? exportSettings.audioCodec.toUpperCase() : ''} at this
                    configuration. Built-in PCM audio codecs and supported hardware video codecs
                    like H.264/VP9/VP8 are ready to export.
                  </span>
                </div>
              )}

              <div className="field-grid">
                <label className="field">
                  <span className="field-label">Quality</span>
                  <select
                    className="select-input"
                    value={exportSettings.quality}
                    onChange={(e) =>
                      onExportSettingsChange({
                        quality: e.target.value as ExportSettings['quality'],
                      })
                    }
                  >
                    {QUALITY_LEVELS.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="field-label">Acceleration</span>
                  <select
                    className="select-input"
                    value={exportSettings.hardwareAcceleration}
                    onChange={(e) =>
                      onExportSettingsChange({
                        hardwareAcceleration: e.target.value as HardwareAccelMode,
                      })
                    }
                  >
                    <option value="no-preference">Auto</option>
                    <option value="prefer-hardware">Prefer GPU</option>
                    <option value="prefer-software">Software</option>
                  </select>
                </label>
              </div>

              <label className="field">
                <span className="field-label">
                  <span>Parallel Render Workers</span>
                  <span className="field-value">{exportSettings.workerCount} workers</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={1}
                  max={6}
                  step={1}
                  value={exportSettings.workerCount}
                  onChange={(e) => onExportSettingsChange({ workerCount: Number(e.target.value) })}
                />
              </label>
            </div>

            <div className="section-block">
              <h2 className="section-title">Render &amp; Export</h2>

              {!isExporting ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canStartExport}
                  onClick={onStartExport}
                >
                  <DownloadIcon size={16} />
                  <span>
                    Export {exportSettings.resolution} @ {exportSettings.fps}fps (
                    {exportSettings.container.toUpperCase()})
                  </span>
                </button>
              ) : (
                <button type="button" className="btn btn-danger" onClick={onCancelExport}>
                  Cancel Export
                </button>
              )}

              {exportProgress && (
                <div className="status-box">
                  <div className="codec-meta-line">
                    <span style={{ textTransform: 'capitalize', fontWeight: 700 }}>
                      {exportProgress.phase}...
                    </span>
                    <strong>{Math.round(exportProgress.progress * 100)}%</strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{ width: `${Math.round(exportProgress.progress * 100)}%` }}
                    />
                  </div>
                  <div className="codec-meta-line">
                    <span>
                      Frames: {exportProgress.renderedFrames} / {exportProgress.totalFrames}
                    </span>
                    <span>
                      {exportProgress.speedMultiplier > 0
                        ? `${exportProgress.speedMultiplier.toFixed(2)}× realtime`
                        : 'Preparing...'}{' '}
                      • {formatBytes(exportProgress.encodedBytes)}
                    </span>
                  </div>
                </div>
              )}

              {exportError && <div className="status-box error">{exportError}</div>}

              {exportResult && (
                <div className="status-box ok">
                  <div className="codec-meta-line">
                    <span>Export Complete</span>
                    <strong>
                      {formatBytes(exportResult.blob.size)} in{' '}
                      {(exportResult.elapsedMs / 1000).toFixed(1)}s
                    </strong>
                  </div>
                  <video
                    src={exportResult.url}
                    controls
                    style={{
                      width: '100%',
                      borderRadius: '8px',
                      background: '#000',
                      maxHeight: '170px',
                    }}
                  />
                  <a
                    href={exportResult.url}
                    download={exportResult.fileName}
                    className="btn btn-primary"
                  >
                    <DownloadIcon size={15} />
                    <span>Download {exportResult.fileName}</span>
                  </a>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
