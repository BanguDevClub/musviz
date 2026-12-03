import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DecodedAudioAsset } from '../audio/decode-client.ts';
import type { ExportSettings } from '../export/codecs.ts';
import { createMockCanvas2DContext } from '../test/canvas-mock.ts';
import type { LoadedImageAsset } from '../utils/image.ts';
import { DEFAULT_DEMO_LYRICS_LRC, DEFAULT_DEMO_LYRICS_YAML } from '../lyrics/parser.ts';
import {
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_LYRICS_CONFIG,
  DEFAULT_VISUALIZER_CONFIG,
  EFFECT_TOGGLE_KEYS,
  createLabelsForTypographyPreset,
  setAllEffectsEnabled,
} from '../visualizer/types.ts';
import { CreditsModal } from './CreditsModal.tsx';
import { InspectorPanel } from './InspectorPanel.tsx';
import { PreviewStage } from './PreviewStage.tsx';
import { SavesModal } from './SavesModal.tsx';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';

function createMockAudioAsset(): DecodedAudioAsset {
  return {
    file: new File([new Uint8Array(8)], 'anthem.mp3', { type: 'audio/mpeg' }),
    fileName: 'anthem.mp3',
    formatName: 'MP3',
    codec: 'mp3',
    sampleRate: 48000,
    numberOfChannels: 2,
    duration: 24,
    channels: [new Float32Array(4800), new Float32Array(4800)],
    monoPcm: new Float32Array(4800),
    waveformPeaks: new Float32Array(64).fill(0.5),
    decodeMode: 'parallel-workers',
    workerCount: 4,
    decodeTimeMs: 142,
    metadata: {
      title: 'Midnight Drive',
      artist: 'BanguDevClub',
      lyrics: '[00:01.00]Embedded lyric line',
      coverDataUrl: 'data:image/png;base64,AAAA',
    },
  };
}

function createMockImageAsset(): LoadedImageAsset {
  return {
    previewUrl: 'data:image/png;base64,AAAA',
    rasterBlob: new Blob([new Uint8Array([1, 2])], { type: 'image/png' }),
    rasterBytes: new Uint8Array([1, 2]),
    rasterMimeType: 'image/png',
    element: { naturalWidth: 800, naturalHeight: 800, width: 800, height: 800 } as HTMLImageElement,
    width: 800,
    height: 800,
    fileName: 'cover.png',
  };
}

describe('ThemeSwitcher', () => {
  it('renders all 6 themes, selects one, and closes on Escape or outside click', () => {
    const onChange = vi.fn();
    render(
      <div>
        <div data-testid="outside">Outside</div>
        <ThemeSwitcher themeId="dark" onChange={onChange} />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: /dark/i });
    fireEvent.click(trigger);
    expect(screen.getAllByRole('option')).toHaveLength(6);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.mouseDown(screen.getByTestId('outside'));
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: /catppuccin mocha/i }));
    expect(onChange).toHaveBeenCalledWith('catppuccin-mocha');
  });
});

describe('CreditsModal', () => {
  it('renders MIT by BanguDevClub, Multifaros FMA attribution, and library credits', () => {
    const onClose = vi.fn();
    render(<CreditsModal open={true} onClose={onClose} />);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/MIT License • BanguDevClub/i)).toBeInTheDocument();
    expect(screen.getByText(/Multifaros — “The Factory”/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Official Download \(Free Music Archive\)/i }),
    ).toHaveAttribute('href', 'https://freemusicarchive.org/music/Multifaros/The_Factory/');
    expect(screen.getByRole('link', { name: 'Mediabunny' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('SavesModal', () => {
  const baseExport: ExportSettings = {
    resolution: '1080p',
    fps: 30,
    container: 'mp4',
    videoCodec: 'avc',
    audioCodec: 'aac',
    quality: 'high',
    hardwareAcceleration: 'no-preference',
    workerCount: 2,
  };

  it('creates, renames, overwrites, loads, deletes, exports, and imports saved configs', async () => {
    const onClose = vi.fn();
    const onSaveNew = vi.fn(() => true);
    const onLoadSave = vi.fn();
    const onUpdateSave = vi.fn(() => true);
    const onRenameSave = vi.fn(() => true);
    const onDeleteSave = vi.fn();
    const onImportSaves = vi.fn(() => true);

    const existingSave = {
      id: 'save-1',
      name: 'Crimson Studio',
      createdAt: '2026-12-03T12:00:00.000Z',
      updatedAt: '2026-12-03T12:00:00.000Z',
      themeId: 'dark' as const,
      config: DEFAULT_VISUALIZER_CONFIG,
      exportSettings: baseExport,
    };

    render(
      <SavesModal
        open={true}
        saves={[existingSave]}
        activeSaveId="save-1"
        currentThemeId="dark"
        currentConfig={DEFAULT_VISUALIZER_CONFIG}
        currentExportSettings={baseExport}
        onClose={onClose}
        onSaveNew={onSaveNew}
        onLoadSave={onLoadSave}
        onUpdateSave={onUpdateSave}
        onRenameSave={onRenameSave}
        onDeleteSave={onDeleteSave}
        onImportSaves={onImportSaves}
      />,
    );

    // Empty name warns cleanly
    fireEvent.click(screen.getByRole('button', { name: /save to browser/i }));
    expect(screen.getByText(/enter a name/i)).toBeInTheDocument();

    // Save named config
    fireEvent.change(screen.getByLabelText('Configuration Name'), {
      target: { value: 'Night Synth' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save to browser/i }));
    expect(onSaveNew).toHaveBeenCalledWith('Night Synth');

    // Rename inline
    fireEvent.click(screen.getByRole('button', { name: /rename/i }));
    fireEvent.change(screen.getByLabelText('Rename Configuration'), {
      target: { value: 'Updated Crimson' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save name/i }));
    expect(onRenameSave).toHaveBeenCalledWith('save-1', 'Updated Crimson');

    // Overwrite & Load & Delete
    fireEvent.click(screen.getByRole('button', { name: /overwrite/i }));
    expect(onUpdateSave).toHaveBeenCalledWith('save-1');

    fireEvent.click(screen.getByRole('button', { name: /load/i }));
    expect(onLoadSave).toHaveBeenCalledWith(existingSave);

    // Export All + Single JSON download
    const origCreate = document.createElement.bind(document);
    const clickSpy = vi.fn();
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const el = origCreate(tag);
      if (tag === 'a') {
        el.click = clickSpy;
      }
      return el;
    });
    fireEvent.click(screen.getByRole('button', { name: /export all json/i }));
    fireEvent.click(screen.getByRole('button', { name: /^export json$/i }));
    expect(clickSpy).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();

    // Import valid JSON file
    const importFile = new File(
      [JSON.stringify({ name: 'Imported Vinyl', config: { ...DEFAULT_VISUALIZER_CONFIG } })],
      'vinyl.json',
      { type: 'application/json' },
    );
    fireEvent.change(screen.getByLabelText('Import Saves JSON'), {
      target: { files: [importFile] },
    });
    await waitFor(() => expect(onImportSaves).toHaveBeenCalledTimes(1));

    // Delete & Close
    fireEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(onDeleteSave).toHaveBeenCalledWith('save-1');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('InspectorPanel', () => {
  const baseSettings: ExportSettings = {
    resolution: '1080p',
    fps: 30,
    container: 'mp4',
    videoCodec: 'avc',
    audioCodec: 'aac',
    quality: 'high',
    hardwareAcceleration: 'no-preference',
    workerCount: 2,
  };

  it('handles Media, Visualizer, Effects (enable/disable all & reactivity), Layout, and Export tabs', () => {
    const onAudioFileSelected = vi.fn();
    const onImageFileSelected = vi.fn();
    const onUseEmbeddedCover = vi.fn();
    const onLoadSample = vi.fn();
    const onLoadDemo = vi.fn();
    const onResetMedia = vi.fn();
    const onConfigChange = vi.fn();
    const onExportSettingsChange = vi.fn();
    const onResetExport = vi.fn();
    const onStartExport = vi.fn();

    const { container } = render(
      <InspectorPanel
        audio={createMockAudioAsset()}
        image={createMockImageAsset()}
        config={DEFAULT_VISUALIZER_CONFIG}
        palette={['#6366f1', '#22d3ee', '#c084fc']}
        exportSettings={{
          ...baseSettings,
          container: 'webm',
          videoCodec: 'avc',
          audioCodec: 'aac',
        }}
        capabilities={{
          videoEncodable: {
            avc: true,
            hevc: false,
            vp9: true,
            av1: true,
            vp8: true,
            prores: false,
          },
          audioEncodable: {
            aac: false,
            opus: true,
            mp3: false,
            vorbis: true,
            flac: true,
            ac3: false,
            eac3: false,
            dts: false,
            truehd: false,
            'pcm-s16': true,
            'pcm-s16be': true,
            'pcm-s24': true,
            'pcm-s24be': true,
            'pcm-s32': true,
            'pcm-s32be': true,
            'pcm-f32': true,
            'pcm-f32be': true,
            'pcm-f64': true,
            'pcm-f64be': true,
            'pcm-u8': true,
            'pcm-s8': true,
            ulaw: true,
            alaw: true,
          },
        }}
        isDecoding={false}
        decodeError={null}
        isExporting={false}
        exportProgress={null}
        exportResult={{
          blob: new Blob([new Uint8Array(100)], { type: 'video/mp4' }),
          url: 'blob:mock-video',
          fileName: 'output.mp4',
          mimeType: 'video/mp4',
          elapsedMs: 1200,
          totalFrames: 300,
        }}
        exportError={null}
        onAudioFileSelected={onAudioFileSelected}
        onImageFileSelected={onImageFileSelected}
        onUseEmbeddedCover={onUseEmbeddedCover}
        onLoadSample={onLoadSample}
        onLoadDemo={onLoadDemo}
        onResetMedia={onResetMedia}
        onConfigChange={onConfigChange}
        onExportSettingsChange={onExportSettingsChange}
        onResetExport={onResetExport}
        onStartExport={onStartExport}
        onCancelExport={vi.fn()}
      />,
    );

    // Media tab file inputs & sample/demo triggers
    const audioFile = new File([new Uint8Array([1])], 'song.wav', { type: 'audio/wav' });
    const imageFile = new File([new Uint8Array([2])], 'art.png', { type: 'image/png' });
    const fileInputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(fileInputs[0]!, { target: { files: [audioFile] } });
    expect(onAudioFileSelected).toHaveBeenCalledWith(audioFile);
    fireEvent.change(fileInputs[1]!, { target: { files: [imageFile] } });
    expect(onImageFileSelected).toHaveBeenCalledWith(imageFile);

    const dropzones = container.querySelectorAll('.dropzone');
    fireEvent.dragOver(dropzones[0]!);
    fireEvent.drop(dropzones[0]!, { dataTransfer: { files: [audioFile] } });
    expect(onAudioFileSelected).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: /use embedded art/i }));
    expect(onUseEmbeddedCover).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /load sample/i }));
    expect(onLoadSample).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /synth demo/i }));
    expect(onLoadDemo).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /reset media/i }));
    expect(onResetMedia).toHaveBeenCalledTimes(1);

    // Visualizer tab
    fireEvent.click(screen.getByRole('button', { name: /visualizer/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset visualizer/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      profile: DEFAULT_VISUALIZER_CONFIG.profile,
      barCount: DEFAULT_VISUALIZER_CONFIG.barCount,
      syncPaletteWithTheme: DEFAULT_VISUALIZER_CONFIG.syncPaletteWithTheme,
      customColors: DEFAULT_VISUALIZER_CONFIG.customColors,
    });
    fireEvent.click(screen.getByRole('button', { name: /radial circle/i }));
    expect(onConfigChange).toHaveBeenCalledWith({ profile: 'circle' });

    fireEvent.change(screen.getByLabelText(/spectrum density/i), { target: { value: '48' } });
    expect(onConfigChange).toHaveBeenCalledWith({ barCount: 48 });

    fireEvent.click(screen.getByLabelText(/sync visualizer palette with theme/i));
    expect(onConfigChange).toHaveBeenCalledWith({ syncPaletteWithTheme: true });

    fireEvent.click(screen.getByRole('button', { name: /sunset synth/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      syncPaletteWithTheme: false,
      customColors: ['#f43f5e', '#fb923c', '#facc15'],
    });

    // Effects wizard tab
    fireEvent.click(screen.getByRole('button', { name: /^effects$/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset effects/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      sensitivity: DEFAULT_VISUALIZER_CONFIG.sensitivity,
      glowIntensity: DEFAULT_VISUALIZER_CONFIG.glowIntensity,
      effects: DEFAULT_EFFECTS_CONFIG,
    });
    expect(
      screen.getByText(new RegExp(`7 / ${EFFECT_TOGGLE_KEYS.length} active`)),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /enable all effects/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      effects: setAllEffectsEnabled(DEFAULT_EFFECTS_CONFIG, true),
    });

    fireEvent.click(screen.getByRole('button', { name: /disable all effects/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      effects: setAllEffectsEnabled(DEFAULT_EFFECTS_CONFIG, false),
    });

    fireEvent.click(screen.getByLabelText('Audio Reactivity'));
    expect(onConfigChange).toHaveBeenCalledWith({
      effects: { ...DEFAULT_EFFECTS_CONFIG, audioReactive: false },
    });

    fireEvent.change(screen.getByLabelText('Sensitivity'), { target: { value: '1.5' } });
    expect(onConfigChange).toHaveBeenCalledWith({ sensitivity: 1.5 });

    fireEvent.change(screen.getByLabelText('Glow Bloom'), { target: { value: '0.5' } });
    expect(onConfigChange).toHaveBeenCalledWith({ glowIntensity: 0.5 });

    fireEvent.change(screen.getByLabelText('Pulse Strength'), { target: { value: '1.4' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      effects: { ...DEFAULT_EFFECTS_CONFIG, beatPulseAmount: 1.4 },
    });

    // Layout tab
    fireEvent.click(screen.getByRole('button', { name: /layout/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset layout/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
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
    fireEvent.click(screen.getByRole('button', { name: /center vinyl/i }));
    expect(onConfigChange).toHaveBeenCalledWith({ imagePreset: 'center-vinyl' });

    fireEvent.change(screen.getByLabelText(/artwork scale/i), { target: { value: '1.2' } });
    expect(onConfigChange).toHaveBeenCalledWith({ artworkScale: 1.2 });

    fireEvent.change(screen.getByLabelText(/backdrop blur/i), { target: { value: '10' } });
    expect(onConfigChange).toHaveBeenCalledWith({ backdropBlur: 10 });

    fireEvent.change(screen.getByLabelText(/backdrop dim/i), { target: { value: '0.4' } });
    expect(onConfigChange).toHaveBeenCalledWith({ backdropDim: 0.4 });

    fireEvent.change(screen.getByLabelText(/artwork radius/i), { target: { value: '24' } });
    expect(onConfigChange).toHaveBeenCalledWith({ imageCornerRadius: 24 });

    fireEvent.click(screen.getByRole('button', { name: /^Center$/ }));
    expect(onConfigChange).toHaveBeenCalledWith({ labelAlign: 'center' });

    fireEvent.change(screen.getByLabelText(/vertical offset/i), { target: { value: '12' } });
    expect(onConfigChange).toHaveBeenCalledWith({ labelOffsetY: 12 });

    fireEvent.change(screen.getByLabelText(/line spacing/i), { target: { value: '1.4' } });
    expect(onConfigChange).toHaveBeenCalledWith({ labelLineSpacing: 1.4 });

    fireEvent.change(screen.getByLabelText(/typography style/i), { target: { value: 'mono' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      typography: 'mono',
      labels: createLabelsForTypographyPreset('mono'),
    });

    fireEvent.change(screen.getByPlaceholderText(/enter song title/i), {
      target: { value: 'Skyline Pulse' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({ title: 'Skyline Pulse' });

    fireEvent.change(screen.getByLabelText('Song Title Font Family'), {
      target: { value: 'serif' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        title: { ...DEFAULT_VISUALIZER_CONFIG.labels.title, fontFamily: 'serif' },
      },
    });

    fireEvent.change(screen.getByLabelText('Song Title Font Size'), {
      target: { value: '64' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        title: { ...DEFAULT_VISUALIZER_CONFIG.labels.title, fontSize: 64 },
      },
    });

    fireEvent.change(screen.getByLabelText('Artist Font Weight'), {
      target: { value: '800' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        artist: { ...DEFAULT_VISUALIZER_CONFIG.labels.artist, fontWeight: '800' },
      },
    });

    fireEvent.click(screen.getByLabelText('Song Title Uppercase'));
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        title: { ...DEFAULT_VISUALIZER_CONFIG.labels.title, uppercase: true },
      },
    });

    fireEvent.click(screen.getByLabelText('Subtitle / Tag Italic'));
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        subtitle: { ...DEFAULT_VISUALIZER_CONFIG.labels.subtitle, italic: true },
      },
    });

    fireEvent.change(screen.getByLabelText('Artist Color'), {
      target: { value: '#ef4444' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({
      labels: {
        ...DEFAULT_VISUALIZER_CONFIG.labels,
        artist: { ...DEFAULT_VISUALIZER_CONFIG.labels.artist, color: '#ef4444' },
      },
    });

    fireEvent.change(screen.getByPlaceholderText(/enter artist name/i), {
      target: { value: 'Neon Duo' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({ artist: 'Neon Duo' });

    fireEvent.change(screen.getByPlaceholderText(/optional label/i), {
      target: { value: 'EP 2026' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({ subtitle: 'EP 2026' });

    fireEvent.click(screen.getByLabelText(/show progress bar/i));
    expect(onConfigChange).toHaveBeenCalledWith({ showTimeProgress: false });

    // Export tab
    fireEvent.click(screen.getByRole('button', { name: /export/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset export/i }));
    expect(onResetExport).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: /2160p/i }));
    expect(onExportSettingsChange).toHaveBeenCalledWith({ resolution: '2160p' });

    fireEvent.click(screen.getByRole('button', { name: /60 fps/i }));
    expect(onExportSettingsChange).toHaveBeenCalledWith({ fps: 60 });

    fireEvent.change(screen.getByLabelText(/output container/i), { target: { value: 'mov' } });
    expect(onExportSettingsChange).toHaveBeenCalledWith({ container: 'mov' });

    fireEvent.change(screen.getByLabelText(/video codec/i), { target: { value: 'vp9' } });
    expect(onExportSettingsChange).toHaveBeenCalledWith({ videoCodec: 'vp9' });

    fireEvent.change(screen.getByLabelText(/audio codec/i), { target: { value: 'opus' } });
    expect(onExportSettingsChange).toHaveBeenCalledWith({ audioCodec: 'opus' });

    fireEvent.change(screen.getByLabelText(/quality/i), { target: { value: 'very-high' } });
    expect(onExportSettingsChange).toHaveBeenCalledWith({ quality: 'very-high' });

    fireEvent.change(screen.getByLabelText(/acceleration/i), {
      target: { value: 'prefer-hardware' },
    });
    expect(onExportSettingsChange).toHaveBeenCalledWith({
      hardwareAcceleration: 'prefer-hardware',
    });

    fireEvent.change(screen.getByLabelText(/parallel render workers/i), {
      target: { value: '4' },
    });
    expect(onExportSettingsChange).toHaveBeenCalledWith({ workerCount: 4 });

    // Compatibility switch helper + Browser N/A alert
    fireEvent.click(screen.getByRole('button', { name: /switch to mp4/i }));
    expect(onExportSettingsChange).toHaveBeenCalledWith({ container: 'mp4' });
    expect(
      screen.getByText(/browser's WebCodecs implementation does not natively support/i),
    ).toBeInTheDocument();

    const downloadLink = screen.getByRole('link', { name: /download output.mp4/i });
    expect(downloadLink).toHaveAttribute('download', 'output.mp4');
  });

  it('handles the Lyrics wizard step formats, tweaks, effects, and reset', async () => {
    const onConfigChange = vi.fn();

    render(
      <InspectorPanel
        audio={createMockAudioAsset()}
        image={createMockImageAsset()}
        config={{
          ...DEFAULT_VISUALIZER_CONFIG,
          lyrics: {
            ...DEFAULT_LYRICS_CONFIG,
            enabled: true,
            rawText: '[00:01.00]First test lyric',
          },
        }}
        palette={['#dc2626', '#f87171', '#fecaca']}
        exportSettings={baseSettings}
        capabilities={null}
        isDecoding={false}
        decodeError={null}
        isExporting={false}
        exportProgress={null}
        exportResult={null}
        exportError={null}
        onAudioFileSelected={vi.fn()}
        onImageFileSelected={vi.fn()}
        onUseEmbeddedCover={vi.fn()}
        onLoadSample={vi.fn()}
        onLoadDemo={vi.fn()}
        onResetMedia={vi.fn()}
        onConfigChange={onConfigChange}
        onExportSettingsChange={vi.fn()}
        onResetExport={vi.fn()}
        onStartExport={vi.fn()}
        onCancelExport={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /^lyrics$/i }));

    fireEvent.click(screen.getByRole('button', { name: /demo lyricsfile/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: DEFAULT_DEMO_LYRICS_YAML,
        format: 'auto',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /demo lyrics \(\.lrc\)/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: DEFAULT_DEMO_LYRICS_LRC,
        format: 'auto',
      },
    });

    fireEvent.click(screen.getByLabelText('Backdrop Pill Box'));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        backdropBox: false,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Words Only' }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        lineTransitionEnabled: false,
        wordTransitionEnabled: true,
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Lines Only' }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        lineTransitionEnabled: true,
        wordTransitionEnabled: false,
      },
    });

    fireEvent.change(screen.getByLabelText('Word Transition Style'), { target: { value: 'lift' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        wordTransition: 'lift',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /use embedded lyrics/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]Embedded lyric line',
        format: 'auto',
      },
    });

    fireEvent.change(screen.getByLabelText('Lyric Format Parser'), { target: { value: 'srt' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        format: 'srt',
      },
    });

    fireEvent.change(screen.getByLabelText('Lyrics Editor'), {
      target: { value: 'Plain lyric line' },
    });
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: 'Plain lyric line',
      },
    });

    fireEvent.click(screen.getByRole('button', { name: /word synced/i }));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        displayStyle: 'karaoke-word',
      },
    });

    fireEvent.change(screen.getByLabelText('Lyric Sync Offset'), { target: { value: '-0.5' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        timeOffset: -0.5,
      },
    });

    fireEvent.change(screen.getByLabelText('Lyric Font Size'), { target: { value: '48' } });
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        fontSize: 48,
      },
    });

    fireEvent.click(screen.getByLabelText('Lyric RGB Split'));
    expect(onConfigChange).toHaveBeenCalledWith({
      lyrics: {
        ...DEFAULT_LYRICS_CONFIG,
        enabled: true,
        rawText: '[00:01.00]First test lyric',
        chromaticShift: true,
      },
    });

    const lyricFile = new File(['WEBVTT\n\n00:01.000 --> 00:03.000\nUploaded line'], 'caps.vtt', {
      type: 'text/vtt',
    });
    fireEvent.change(screen.getByLabelText('Upload Lyric File'), {
      target: { files: [lyricFile] },
    });
    await waitFor(() =>
      expect(onConfigChange).toHaveBeenCalledWith({
        lyrics: {
          ...DEFAULT_LYRICS_CONFIG,
          enabled: true,
          rawText: 'WEBVTT\n\n00:01.000 --> 00:03.000\nUploaded line',
          format: 'auto',
        },
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /reset lyrics/i }));
    expect(onConfigChange).toHaveBeenCalledWith({ lyrics: DEFAULT_LYRICS_CONFIG });
  });

  it('displays active export progress, cancel control, and error banners', () => {
    const onCancelExport = vi.fn();

    render(
      <InspectorPanel
        audio={createMockAudioAsset()}
        image={null}
        config={DEFAULT_VISUALIZER_CONFIG}
        palette={['#6366f1', '#22d3ee', '#c084fc']}
        exportSettings={baseSettings}
        capabilities={null}
        isDecoding={false}
        decodeError="Decode failed test"
        isExporting={true}
        exportProgress={{
          phase: 'rendering',
          progress: 0.42,
          renderedFrames: 126,
          totalFrames: 300,
          speedMultiplier: 3.25,
          encodedBytes: 2_500_000,
        }}
        exportResult={null}
        exportError="Export failed test"
        onAudioFileSelected={vi.fn()}
        onImageFileSelected={vi.fn()}
        onUseEmbeddedCover={vi.fn()}
        onLoadSample={vi.fn()}
        onLoadDemo={vi.fn()}
        onResetMedia={vi.fn()}
        onConfigChange={vi.fn()}
        onExportSettingsChange={vi.fn()}
        onResetExport={vi.fn()}
        onStartExport={vi.fn()}
        onCancelExport={onCancelExport}
      />,
    );

    expect(screen.getByText('Decode failed test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /export/i }));
    expect(screen.getByText('42%')).toBeInTheDocument();
    expect(screen.getByText(/Frames: 126 \/ 300/i)).toBeInTheDocument();
    expect(screen.getByText(/3.25× realtime/i)).toBeInTheDocument();
    expect(screen.getByText('Export failed test')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /cancel export/i }));
    expect(onCancelExport).toHaveBeenCalledTimes(1);
  });
});

describe('PreviewStage', () => {
  it('renders idle state and active decoding status cleanly', () => {
    const mockCtx = createMockCanvas2DContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    render(
      <PreviewStage
        audio={null}
        image={null}
        config={DEFAULT_VISUALIZER_CONFIG}
        palette={['#6366f1', '#22d3ee', '#c084fc']}
        isDecoding={true}
        decodeStatus={{ progress: 0.65, label: 'Decoding audio' }}
      />,
    );

    expect(screen.getByText(/No audio loaded/i)).toBeInTheDocument();
    expect(screen.getByText(/Decoding audio \(65%\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /play/i })).toBeDisabled();
  });

  it('handles play, pause, restart, spacebar, seek, volume, and fullscreen safely', async () => {
    const mockCtx = createMockCanvas2DContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    const closeMock = vi.fn(async () => {
      fakeAudioCtx.state = 'closed';
    });
    const startMock = vi.fn();
    const stopMock = vi.fn();
    const setValueAtTime = vi.fn();
    const lastSourceRef: { onended: (() => void) | null } = { onended: null };

    const fakeAudioCtx = {
      state: 'suspended' as AudioContextState,
      currentTime: 2,
      resume: vi.fn(async () => {
        fakeAudioCtx.state = 'running';
      }),
      close: closeMock,
      createBuffer: vi.fn(() => ({
        getChannelData: () => new Float32Array(4800),
      })),
      createGain: vi.fn(() => ({
        gain: { setValueAtTime },
        connect: vi.fn(),
      })),
      createBufferSource: vi.fn(() => {
        const node = {
          buffer: null,
          connect: vi.fn(),
          start: startMock,
          stop: stopMock,
          disconnect: vi.fn(),
          set onended(fn: (() => void) | null) {
            lastSourceRef.onended = fn;
          },
          get onended() {
            return lastSourceRef.onended;
          },
        };
        return node;
      }),
      destination: {},
    };

    vi.stubGlobal(
      'AudioContext',
      class {
        constructor() {
          return fakeAudioCtx as unknown as AudioContext;
        }
      },
    );

    const requestFullscreen = vi.fn(async () => undefined);
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });

    const { unmount } = render(
      <PreviewStage
        audio={createMockAudioAsset()}
        image={createMockImageAsset()}
        config={DEFAULT_VISUALIZER_CONFIG}
        palette={['#6366f1', '#22d3ee', '#c084fc']}
        isDecoding={false}
        decodeStatus={null}
      />,
    );

    expect(screen.getByText('0:00 / 0:24')).toBeInTheDocument();
    expect(screen.getByText(/parallel decode/i)).toBeInTheDocument();

    expect(startMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /play/i }));
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(1));
    expect(fakeAudioCtx.resume).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { code: 'Space' });
    await waitFor(() => expect(screen.getByRole('button', { name: /play/i })).toBeInTheDocument());

    fireEvent.keyDown(window, { code: 'Space' });
    await waitFor(() => expect(screen.getByRole('button', { name: /pause/i })).toBeInTheDocument());

    const scrubber = screen.getByRole('slider', { name: /audio timeline scrubber/i });
    vi.spyOn(scrubber, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 200,
      top: 0,
      right: 200,
      bottom: 50,
      height: 50,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(scrubber, { clientX: 100 });
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(3));

    fireEvent.keyDown(scrubber, { key: 'ArrowLeft' });
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(4));

    fireEvent.change(screen.getByLabelText(/playback volume/i), { target: { value: '0.4' } });
    expect(setValueAtTime).toHaveBeenCalledWith(0.4, 2);

    fireEvent.click(screen.getByRole('button', { name: /fullscreen/i }));
    expect(requestFullscreen).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /restart/i }));
    await waitFor(() => expect(startMock).toHaveBeenCalledTimes(5));

    unmount();
    expect(closeMock).toHaveBeenCalledTimes(1);
  });
});
