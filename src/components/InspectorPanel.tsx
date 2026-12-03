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
  IMAGE_PRESETS,
  PALETTE_PRESETS,
  VISUALIZER_PROFILES,
  type TypographyStyle,
  type VisualizerConfig,
} from '../visualizer/types.ts';
import { DownloadIcon, ImageIcon, MusicIcon, SlidersIcon, SparklesIcon } from './Icons.tsx';

type InspectorTab = 'media' | 'visualizer' | 'layout' | 'export';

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
  onLoadDemo: () => void;
  onConfigChange: (patch: Partial<VisualizerConfig>) => void;
  onExportSettingsChange: (patch: Partial<ExportSettings>) => void;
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
  onLoadDemo,
  onConfigChange,
  onExportSettingsChange,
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

  return (
    <aside className="inspector-card" aria-label="Studio Inspector">
      <nav className="tab-strip" aria-label="Inspector sections">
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
        {activeTab === 'media' && (
          <>
            <div className="section-block">
              <h2 className="section-title">
                <span>Audio Source</span>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={onLoadDemo}
                  disabled={isDecoding || isExporting}
                >
                  Load Demo
                </button>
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
              <h2 className="section-title">Audio Reactivity</h2>

              <label className="field">
                <span className="field-label">
                  <span>Sensitivity</span>
                  <span className="field-value">{config.sensitivity.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0.5}
                  max={2.2}
                  step={0.05}
                  value={config.sensitivity}
                  onChange={(e) => onConfigChange({ sensitivity: Number(e.target.value) })}
                />
              </label>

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

              <label className="field">
                <span className="field-label">
                  <span>Glow Bloom</span>
                  <span className="field-value">{Math.round(config.glowIntensity * 100)}%</span>
                </span>
                <input
                  type="range"
                  className="range-input"
                  min={0}
                  max={1}
                  step={0.05}
                  value={config.glowIntensity}
                  onChange={(e) => onConfigChange({ glowIntensity: Number(e.target.value) })}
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
                {PALETTE_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    className="chip-btn"
                    onClick={() =>
                      onConfigChange({
                        syncPaletteWithTheme: false,
                        customColors: preset.colors,
                      })
                    }
                  >
                    {preset.name}
                  </button>
                ))}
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

              <label className="toggle-row">
                <span>Beat-Reactive Pulse</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={config.beatPulse}
                    onChange={(e) => onConfigChange({ beatPulse: e.target.checked })}
                  />
                </span>
              </label>
            </div>

            <div className="section-block">
              <h2 className="section-title">Text Labels</h2>

              <label className="field">
                <span className="field-label">Song Title</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Enter song title"
                  value={config.title}
                  onChange={(e) => onConfigChange({ title: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field-label">Artist</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Enter artist name"
                  value={config.artist}
                  onChange={(e) => onConfigChange({ artist: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field-label">Subtitle / Album / Tag</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="Optional label"
                  value={config.subtitle}
                  onChange={(e) => onConfigChange({ subtitle: e.target.value })}
                />
              </label>

              <label className="field">
                <span className="field-label">Typography Style</span>
                <select
                  className="select-input"
                  value={config.typography}
                  onChange={(e) =>
                    onConfigChange({ typography: e.target.value as TypographyStyle })
                  }
                >
                  <option value="modern">Modern Sans</option>
                  <option value="editorial">Editorial Serif</option>
                  <option value="mono">Techno Monospace</option>
                  <option value="bold-display">Bold Display</option>
                </select>
              </label>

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
