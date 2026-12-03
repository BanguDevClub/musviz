import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeAudioFile, type DecodedAudioAsset } from './audio/decode-client.ts';
import { createDemoArtworkDataUrl, createDemoAudioFile } from './audio/demo-track.ts';
import { GitHubIcon, MusicIcon } from './components/Icons.tsx';
import { InspectorPanel } from './components/InspectorPanel.tsx';
import { PreviewStage } from './components/PreviewStage.tsx';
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

function stripExtension(filename: string): string {
  return filename
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

export function App() {
  const [themeId, setThemeId] = useState<ThemeId>(getInitialTheme);
  const [config, setConfig] = useState<VisualizerConfig>(DEFAULT_VISUALIZER_CONFIG);

  const [audio, setAudio] = useState<DecodedAudioAsset | null>(null);
  const [audioSessionId, setAudioSessionId] = useState(0);
  const [image, setImage] = useState<LoadedImageAsset | null>(null);
  const [hasCustomImage, setHasCustomImage] = useState(false);

  const [isDecoding, setIsDecoding] = useState(false);
  const [decodeStatus, setDecodeStatus] = useState<{ progress: number; label: string } | null>(
    null,
  );
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [exportSettings, setExportSettings] = useState<ExportSettings>(() => ({
    resolution: '1080p',
    fps: 30,
    container: 'mp4',
    videoCodec: 'avc',
    audioCodec: 'aac',
    quality: 'high',
    hardwareAcceleration: 'no-preference',
    workerCount: getDefaultWorkerCount(),
  }));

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
    async (file: File, options?: { isDemo?: boolean }) => {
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
          subtitle: decoded.metadata.album || prev.subtitle,
        }));

        if (decoded.metadata.coverDataUrl && !hasCustomImage) {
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
      await handleAudioFileSelected(demoAudio, { isDemo: true });
    } catch (err) {
      setIsDecoding(false);
      setDecodeStatus(null);
      setDecodeError(err instanceof Error ? err.message : String(err));
    }
  }, [handleAudioFileSelected, hasCustomImage, loadImageFromSource]);

  // Load initial demo artwork + demo audio track on startup
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void handleLoadDemo();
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

      // On first capability probe, auto-pick best supported video/audio defaults for this browser
      if (!initialCodecPickedRef.current) {
        initialCodecPickedRef.current = true;
        const preferredVideo = (['avc', 'vp9', 'vp8', 'av1', 'hevc'] as const).find(
          (c) => caps.videoEncodable[c],
        );
        const preferredAudio = (['aac', 'opus', 'flac', 'mp3', 'vorbis', 'pcm-s16'] as const).find(
          (c) => caps.audioEncodable[c],
        );
        setExportSettings((prev) => ({
          ...prev,
          videoCodec: preferredVideo ?? prev.videoCodec,
          audioCodec: preferredAudio ?? prev.audioCodec,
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
          onLoadDemo={() => void handleLoadDemo()}
          onConfigChange={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
          onExportSettingsChange={(patch) => setExportSettings((prev) => ({ ...prev, ...patch }))}
          onStartExport={handleStartExport}
          onCancelExport={handleCancelExport}
        />
      </main>

      <footer className="studio-footer">
        <span>
          MusViz — Built with React 19 &amp;{' '}
          <a
            href="https://mediabunny.dev/"
            target="_blank"
            rel="noopener noreferrer"
            className="footer-link"
          >
            Mediabunny
          </a>{' '}
          (100% client-side decoding &amp; parallel rendering).
        </span>
        <a href={GITHUB_REPO_URL} target="_blank" rel="noopener noreferrer" className="footer-link">
          github.com/BanguDevClub/musviz
        </a>
      </footer>
    </div>
  );
}

export default App;
