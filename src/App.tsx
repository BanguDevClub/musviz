import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeAudioFile, type DecodedAudioAsset } from './audio/decode-client.ts';
import { createDemoArtworkDataUrl, createDemoAudioFile } from './audio/demo-track.ts';
import { fetchPublicSampleFiles } from './audio/sample-track.ts';
import { CreditsModal } from './components/CreditsModal.tsx';
import { BookmarkIcon, GitHubIcon, InfoIcon, MusicIcon } from './components/Icons.tsx';
import { InspectorPanel } from './components/InspectorPanel.tsx';
import { PreviewStage } from './components/PreviewStage.tsx';
import { SavesModal } from './components/SavesModal.tsx';
import { ThemeSwitcher } from './components/ThemeSwitcher.tsx';
import {
  probeBrowserCodecCapabilities,
  type CodecCapabilityMap,
  type ExportSettings,
} from './export/codecs.ts';
import {
  startVideoExport,
  type ExportJobHandle,
  type ExportProgressInfo,
  type ExportResult,
} from './export/export-client.ts';
import { applyThemeToDocument, THEMES, type ThemeId } from './themes/themes.ts';
import {
  cloneVisualizerConfig,
  createSavedConfiguration,
  mergeImportedConfigurations,
  readSavedConfigurations,
  writeSavedConfigurations,
  type SavedConfiguration,
} from './storage/saves.ts';
import { loadNormalizedImageAsset, type LoadedImageAsset } from './utils/image.ts';
import { DEFAULT_VISUALIZER_CONFIG, type VisualizerConfig } from './visualizer/types.ts';

const GITHUB_REPO_URL = 'https://github.com/BanguDevClub/musviz';
const THEME_STORAGE_KEY = 'musviz-theme';

function getInitialTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (saved && saved in THEMES) {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'dark';
}

function getDefaultWorkerCount(): number {
  const threads =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency
      ? navigator.hardwareConcurrency
      : 4;
  return Math.max(2, Math.min(4, threads - 1));
}

function createDefaultExportSettings(): ExportSettings {
  return {
    resolution: '1080p',
    fps: 30,
    container: 'mp4',
    videoCodec: 'avc',
    audioCodec: 'aac',
    quality: 'high',
    hardwareAcceleration: 'no-preference',
    workerCount: getDefaultWorkerCount(),
  };
}

function getPreferredSupportedCodecs(caps: CodecCapabilityMap | null): {
  videoCodec?: ExportSettings['videoCodec'];
  audioCodec?: ExportSettings['audioCodec'];
} {
  if (!caps) {
    return {};
  }
  const videoCodec = (['avc', 'vp9', 'vp8', 'av1', 'hevc'] as const).find(
    (c) => caps.videoEncodable[c],
  );
  const audioCodec = (['aac', 'opus', 'flac', 'mp3', 'vorbis', 'pcm-s16'] as const).find(
    (c) => caps.audioEncodable[c],
  );
  return { videoCodec, audioCodec };
}

function stripExtension(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

export function App() {
  const [themeId, setThemeId] = useState<ThemeId>(getInitialTheme);
  const [config, setConfig] = useState<VisualizerConfig>(DEFAULT_VISUALIZER_CONFIG);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [savesOpen, setSavesOpen] = useState(false);
  const [saves, setSaves] = useState<SavedConfiguration[]>(() => readSavedConfigurations());
  const [activeSaveId, setActiveSaveId] = useState<string | null>(null);

  const [audio, setAudio] = useState<DecodedAudioAsset | null>(null);
  const [audioSessionId, setAudioSessionId] = useState(0);
  const [image, setImage] = useState<LoadedImageAsset | null>(null);
  const [hasCustomImage, setHasCustomImage] = useState(false);

  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeStatus, setDecodeStatus] = useState<{ progress: number; label: string } | null>(
    null,
  );
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [exportSettings, setExportSettings] = useState<ExportSettings>(createDefaultExportSettings);

  const [capabilities, setCapabilities] = useState<CodecCapabilityMap | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgressInfo | null>(null);
  const [exportResult, setExportResult] = useState<ExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const exportJobRef = useRef<ExportJobHandle | null>(null);
  const initialCodecPickedRef = useRef(false);

  useEffect(() => {
    applyThemeToDocument(themeId);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeId);
    } catch {
      // Ignore storage errors
    }
  }, [themeId]);

  const activePalette = useMemo<[string, string, string]>(() => {
    return config.syncPaletteWithTheme ? THEMES[themeId].vizPalette : config.customColors;
  }, [config.customColors, config.syncPaletteWithTheme, themeId]);

  const replaceExportResult = useCallback((next: ExportResult | null) => {
    setExportResult((prev) => {
      if (prev?.url && prev.url !== next?.url) {
        URL.revokeObjectURL(prev.url);
      }
      return next;
    });
  }, []);

  const loadImageFromSource = useCallback(async (source: File | string, fileName: string) => {
    const loaded = await loadNormalizedImageAsset(source, fileName);
    setImage((prev) => {
      if (
        prev?.previewUrl &&
        prev.previewUrl.startsWith('blob:') &&
        prev.previewUrl !== loaded.previewUrl
      ) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return loaded;
    });
  }, []);

  const handleAudioFileSelected = useCallback(
    async (
      file: File,
      options?: { isDemo?: boolean; keepProvidedCover?: boolean; subtitleFallback?: string },
    ) => {
      setIsDecoding(true);
      setDecodeError(null);
      setDecodeStatus({ progress: 0.02, label: 'Initializing Mediabunny decoder...' });

      try {
        const decoded = await decodeAudioFile(file, (progress, label) => {
          setDecodeStatus({ progress, label });
        });
        setAudio(decoded);
        setAudioSessionId((id) => id + 1);

        const fallbackTitle = stripExtension(file.name) || 'Untitled Track';
        setConfig((prev) => ({
          ...prev,
          title: decoded.metadata.title || fallbackTitle,
          artist: decoded.metadata.artist || (options?.isDemo ? 'BanguDevClub' : 'Unknown Artist'),
          subtitle: options?.subtitleFallback ?? decoded.metadata.album ?? prev.subtitle,
          lyrics:
            !prev.lyrics.rawText.trim() && decoded.metadata.lyrics?.trim()
              ? {
                  ...prev.lyrics,
                  enabled: true,
                  rawText: decoded.metadata.lyrics,
                  format: 'auto',
                }
              : prev.lyrics,
        }));

        if (decoded.metadata.coverDataUrl && !hasCustomImage && !options?.keepProvidedCover) {
          await loadImageFromSource(decoded.metadata.coverDataUrl, 'embedded-cover.jpg');
        }
      } catch (err) {
        setDecodeError(err instanceof Error ? err.message : String(err));
      } finally {
        setIsDecoding(false);
        setDecodeStatus(null);
      }
    },
    [hasCustomImage, loadImageFromSource],
  );

  const handleImageFileSelected = useCallback(
    async (file: File) => {
      try {
        setHasCustomImage(true);
        await loadImageFromSource(file, file.name);
      } catch (err) {
        setDecodeError(err instanceof Error ? err.message : String(err));
      }
    },
    [loadImageFromSource],
  );

  const handleUseEmbeddedCover = useCallback(() => {
    if (!audio?.metadata.coverDataUrl) {
      return;
    }
    setHasCustomImage(false);
    void loadImageFromSource(audio.metadata.coverDataUrl, 'embedded-cover.jpg');
  }, [audio, loadImageFromSource]);

  const handleLoadDemo = useCallback(async () => {
    setDecodeError(null);
    setIsDecoding(true);
    setDecodeStatus({ progress: 0.05, label: 'Synthesizing demo WAV with Mediabunny...' });
    try {
      const [demoAudio] = await Promise.all([
        createDemoAudioFile(18),
        !hasCustomImage
          ? loadImageFromSource(createDemoArtworkDataUrl(), 'neon-horizon-cover.svg')
          : Promise.resolve(),
      ]);
      await handleAudioFileSelected(demoAudio, {
        isDemo: true,
        keepProvidedCover: !hasCustomImage,
      });
    } catch (err) {
      setIsDecoding(false);
      setDecodeStatus(null);
      setDecodeError(err instanceof Error ? err.message : String(err));
    }
  }, [handleAudioFileSelected, hasCustomImage, loadImageFromSource]);

  const handleLoadSample = useCallback(
    async (fallbackToSynthDemo = false, forceCover = false) => {
      setDecodeError(null);
      setIsDecoding(true);
      setDecodeStatus({ progress: 0.04, label: 'Loading sample track & artwork...' });
      try {
        const sample = await fetchPublicSampleFiles();
        if (forceCover || !hasCustomImage) {
          await loadImageFromSource(sample.imageFile, sample.imageFile.name);
        }
        await handleAudioFileSelected(sample.audioFile, {
          keepProvidedCover: true,
          subtitleFallback: 'Chip Music • Free Music Archive (CC BY 3.0)',
        });
      } catch (err) {
        if (fallbackToSynthDemo) {
          await handleLoadDemo();
          return;
        }
        setIsDecoding(false);
        setDecodeStatus(null);
        setDecodeError(err instanceof Error ? err.message : String(err));
      }
    },
    [handleAudioFileSelected, handleLoadDemo, hasCustomImage, loadImageFromSource],
  );

  const handleResetMedia = useCallback(() => {
    setHasCustomImage(false);
    void handleLoadSample(true, true);
  }, [handleLoadSample]);

  // Load bundled public sample (falling back to synthesized demo if unavailable) on startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void handleLoadSample(true);
    }, 0);
    return () => window.clearTimeout(timer);
    // Intentionally run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Probe Mediabunny / WebCodecs encoding capabilities dynamically
  useEffect(() => {
    let active = true;
    void probeBrowserCodecCapabilities({
      resolution: exportSettings.resolution,
      fps: exportSettings.fps,
      quality: exportSettings.quality,
      sampleRate: audio?.sampleRate ?? 48000,
      numberOfChannels: audio?.numberOfChannels ?? 2,
      hardwareAcceleration: exportSettings.hardwareAcceleration,
    }).then((caps) => {
      if (!active) {
        return;
      }
      setCapabilities(caps);

      if (!initialCodecPickedRef.current) {
        initialCodecPickedRef.current = true;
        const preferred = getPreferredSupportedCodecs(caps);
        setExportSettings((prev) => ({
          ...prev,
          videoCodec: preferred.videoCodec ?? prev.videoCodec,
          audioCodec: preferred.audioCodec ?? prev.audioCodec,
        }));
      }
    });
    return () => {
      active = false;
    };
  }, [
    audio?.numberOfChannels,
    audio?.sampleRate,
    exportSettings.fps,
    exportSettings.hardwareAcceleration,
    exportSettings.quality,
    exportSettings.resolution,
  ]);

  const handleStartExport = useCallback(() => {
    if (!audio || isExporting) {
      return;
    }
    setExportError(null);
    replaceExportResult(null);
    setIsExporting(true);
    setExportProgress({
      phase: 'analyzing',
      progress: 0,
      renderedFrames: 0,
      totalFrames: Math.ceil(audio.duration * exportSettings.fps),
      speedMultiplier: 0,
      encodedBytes: 0,
    });

    const job = startVideoExport({
      audio,
      imageBlob: image?.rasterBlob ?? null,
      imageBytes: image?.rasterBytes,
      imageMimeType: image?.rasterMimeType,
      config,
      palette: activePalette,
      settings: exportSettings,
      onProgress: (info) => setExportProgress(info),
    });

    exportJobRef.current = job;
    void job.promise
      .then((result) => {
        replaceExportResult(result);
        setExportProgress(null);
      })
      .catch((err) => {
        setExportError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        setIsExporting(false);
        exportJobRef.current = null;
      });
  }, [activePalette, audio, config, exportSettings, image, isExporting, replaceExportResult]);

  const handleCancelExport = useCallback(() => {
    exportJobRef.current?.cancel();
  }, []);

  const handleResetExport = useCallback(() => {
    const defaults = createDefaultExportSettings();
    const preferred = getPreferredSupportedCodecs(capabilities);
    setExportError(null);
    setExportProgress(null);
    replaceExportResult(null);
    setExportSettings({
      ...defaults,
      videoCodec: preferred.videoCodec ?? defaults.videoCodec,
      audioCodec: preferred.audioCodec ?? defaults.audioCodec,
    });
  }, [capabilities, replaceExportResult]);

  const commitSaves = useCallback((next: SavedConfiguration[]): boolean => {
    setSaves(next);
    return writeSavedConfigurations(next);
  }, []);

  const handleSaveNew = useCallback(
    (name: string): boolean => {
      const entry = createSavedConfiguration({ name, themeId, config, exportSettings });
      setActiveSaveId(entry.id);
      return commitSaves([entry, ...saves]);
    },
    [commitSaves, config, exportSettings, saves, themeId],
  );

  const handleLoadSave = useCallback((save: SavedConfiguration) => {
    setThemeId(save.themeId);
    setConfig(cloneVisualizerConfig(save.config));
    setExportSettings({ ...save.exportSettings });
    setActiveSaveId(save.id);
    setSavesOpen(false);
  }, []);

  const handleUpdateSave = useCallback(
    (id: string): boolean => {
      const nowIso = new Date().toISOString();
      const next = saves.map((item) =>
        item.id === id
          ? {
              ...item,
              updatedAt: nowIso,
              themeId,
              config: cloneVisualizerConfig(config),
              exportSettings: { ...exportSettings },
            }
          : item,
      );
      setActiveSaveId(id);
      return commitSaves(next);
    },
    [commitSaves, config, exportSettings, saves, themeId],
  );

  const handleRenameSave = useCallback(
    (id: string, name: string): boolean => {
      const nowIso = new Date().toISOString();
      const next = saves.map((item) =>
        item.id === id ? { ...item, name, updatedAt: nowIso } : item,
      );
      return commitSaves(next);
    },
    [commitSaves, saves],
  );

  const handleDeleteSave = useCallback(
    (id: string) => {
      if (activeSaveId === id) {
        setActiveSaveId(null);
      }
      commitSaves(saves.filter((item) => item.id !== id));
    },
    [activeSaveId, commitSaves, saves],
  );

  const handleImportSaves = useCallback(
    (imported: SavedConfiguration[]): boolean => {
      const merged = mergeImportedConfigurations(saves, imported);
      return commitSaves(merged);
    },
    [commitSaves, saves],
  );

  return (
    <div className="app-shell">
      <header className="studio-header">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            <MusicIcon size={18} />
          </div>
          <div className="brand-title-wrap">
            <div className="brand-title">
              <span>MusViz</span>
              <span className="brand-badge">Mediabunny Studio</span>
            </div>
            <span className="brand-subtitle">
              Parallel WebCodecs music visualizer &amp; 4K video exporter
            </span>
          </div>
        </div>

        <div className="header-actions">
          <ThemeSwitcher themeId={themeId} onChange={setThemeId} />
          <button
            type="button"
            className="btn"
            onClick={() => setSavesOpen(true)}
            aria-label="Open saved configurations"
          >
            <BookmarkIcon size={15} />
            <span>Saves</span>
            {saves.length > 0 && <span className="brand-badge">{saves.length}</span>}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setCreditsOpen(true)}
            aria-label="Open credits and licenses"
          >
            <InfoIcon size={15} />
            <span>Credits</span>
          </button>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            aria-label="MusViz GitHub repository"
          >
            <GitHubIcon size={16} />
            <span>GitHub</span>
          </a>
        </div>
      </header>

      <main className="studio-workspace">
        <PreviewStage
          key={audioSessionId}
          audio={audio}
          image={image}
          config={config}
          palette={activePalette}
          isDecoding={isDecoding}
          decodeStatus={decodeStatus}
        />

        <InspectorPanel
          audio={audio}
          image={image}
          config={config}
          palette={activePalette}
          exportSettings={exportSettings}
          capabilities={capabilities}
          isDecoding={isDecoding}
          decodeError={decodeError}
          isExporting={isExporting}
          exportProgress={exportProgress}
          exportResult={exportResult}
          exportError={exportError}
          onAudioFileSelected={(file) => void handleAudioFileSelected(file)}
          onImageFileSelected={(file) => void handleImageFileSelected(file)}
          onUseEmbeddedCover={handleUseEmbeddedCover}
          onLoadSample={() => void handleLoadSample(false)}
          onLoadDemo={() => void handleLoadDemo()}
          onResetMedia={handleResetMedia}
          onConfigChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
          onExportSettingsChange={(patch) => setExportSettings((prev) => ({ ...prev, ...patch }))}
          onResetExport={handleResetExport}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
        />
      </main>

      <footer className="studio-footer">
        <span>
          MusViz — MIT License by BanguDevClub • Powered by{' '}
          <a
            href="https://mediabunny.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            Mediabunny
          </a>
          .
        </span>
        <div className="footer-links">
          <button type="button" className="link-btn" onClick={() => setSavesOpen(true)}>
            Saved Configs
          </button>
          <button type="button" className="link-btn" onClick={() => setCreditsOpen(true)}>
            Credits &amp; Licenses
          </button>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            github.com/BanguDevClub/musviz
          </a>
        </div>
      </footer>

      <CreditsModal open={creditsOpen} onClose={() => setCreditsOpen(false)} />
      <SavesModal
        open={savesOpen}
        saves={saves}
        activeSaveId={activeSaveId}
        currentThemeId={themeId}
        currentConfig={config}
        currentExportSettings={exportSettings}
        onClose={() => setSavesOpen(false)}
        onSaveNew={handleSaveNew}
        onLoadSave={handleLoadSave}
        onUpdateSave={handleUpdateSave}
        onRenameSave={handleRenameSave}
        onDeleteSave={handleDeleteSave}
        onImportSaves={handleImportSaves}
      />
    </div>
  );
}

export default App;
