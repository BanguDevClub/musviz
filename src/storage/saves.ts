import { AUDIO_CODECS, VIDEO_CODECS } from 'mediabunny';
import type { ExportSettings } from '../export/codecs.ts';
import { THEMES, type ThemeId } from '../themes/themes.ts';
import {
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_LYRICS_CONFIG,
  DEFAULT_VISUALIZER_CONFIG,
  LABEL_DEFINITIONS,
  type VisualizerConfig,
} from '../visualizer/types.ts';

export const SAVES_STORAGE_KEY = 'musviz-saved-configs-v1';
export const SAVES_SCHEMA_VERSION = 1;

export interface SavedConfiguration {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  themeId: ThemeId;
  config: VisualizerConfig;
  exportSettings: ExportSettings;
}

export interface SavedConfigsExportEnvelope {
  app: 'musviz';
  schemaVersion: number;
  exportedAt: string;
  saves: SavedConfiguration[];
}

const VALID_RESOLUTIONS = new Set(['720p', '1080p', '1440p', '2160p']);
const VALID_FPS = new Set([15, 30, 60]);
const VALID_CONTAINERS = new Set(['mp4', 'mov', 'mkv', 'webm', 'ts']);
const VALID_QUALITIES = new Set(['very-low', 'low', 'medium', 'high', 'very-high']);
const VALID_ACCEL = new Set(['no-preference', 'prefer-hardware', 'prefer-software']);
const VALID_VIDEO_CODECS = new Set<string>(VIDEO_CODECS);
const VALID_AUDIO_CODECS = new Set<string>(AUDIO_CODECS);

const DEFAULT_FALLBACK_EXPORT: ExportSettings = {
  resolution: '1080p',
  fps: 30,
  container: 'mp4',
  videoCodec: 'avc',
  audioCodec: 'aac',
  quality: 'high',
  hardwareAcceleration: 'no-preference',
  workerCount: 2,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function generateSaveId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `save-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Deep-clone mutable nested fields inside VisualizerConfig cleanly. */
export function cloneVisualizerConfig(config: VisualizerConfig): VisualizerConfig {
  return {
    ...config,
    customColors: [...config.customColors] as [string, string, string],
    effects: { ...config.effects },
    lyrics: { ...config.lyrics },
    labels: {
      title: { ...config.labels.title },
      artist: { ...config.labels.artist },
      subtitle: { ...config.labels.subtitle },
    },
  };
}

export function normalizeThemeId(raw: unknown, fallback: ThemeId = 'dark'): ThemeId {
  if (typeof raw === 'string' && raw in THEMES) {
    return raw as ThemeId;
  }
  return fallback;
}

/** Normalize any partial or legacy VisualizerConfig object against current defaults. */
export function normalizeVisualizerConfig(raw: unknown): VisualizerConfig {
  const input = isRecord(raw) ? raw : {};
  const defaults = DEFAULT_VISUALIZER_CONFIG;

  const rawColors = Array.isArray(input.customColors) ? input.customColors : defaults.customColors;
  const customColors: [string, string, string] = [
    typeof rawColors[0] === 'string' ? rawColors[0] : defaults.customColors[0],
    typeof rawColors[1] === 'string' ? rawColors[1] : defaults.customColors[1],
    typeof rawColors[2] === 'string' ? rawColors[2] : defaults.customColors[2],
  ];

  const rawLabels = isRecord(input.labels) ? input.labels : {};
  const labels = { ...cloneVisualizerConfig(defaults).labels };
  for (const def of LABEL_DEFINITIONS) {
    const rawEntry = rawLabels[def.key];
    if (isRecord(rawEntry)) {
      labels[def.key] = {
        ...defaults.labels[def.key],
        ...rawEntry,
      } as VisualizerConfig['labels'][typeof def.key];
    }
  }

  return {
    ...defaults,
    ...(input as Partial<VisualizerConfig>),
    customColors,
    labels,
    effects: {
      ...DEFAULT_EFFECTS_CONFIG,
      ...(isRecord(input.effects) ? (input.effects as Partial<VisualizerConfig['effects']>) : {}),
    },
    lyrics: {
      ...DEFAULT_LYRICS_CONFIG,
      ...(isRecord(input.lyrics) ? (input.lyrics as Partial<VisualizerConfig['lyrics']>) : {}),
    },
  };
}

/** Validate and normalize ExportSettings against Mediabunny codecs and studio constraints. */
export function normalizeExportSettings(
  raw: unknown,
  fallback: ExportSettings = DEFAULT_FALLBACK_EXPORT,
): ExportSettings {
  const input = isRecord(raw) ? raw : {};
  const rawWorkerCount =
    typeof input.workerCount === 'number' ? input.workerCount : fallback.workerCount;
  return {
    resolution: VALID_RESOLUTIONS.has(String(input.resolution))
      ? (input.resolution as ExportSettings['resolution'])
      : fallback.resolution,
    fps: VALID_FPS.has(Number(input.fps))
      ? (Number(input.fps) as ExportSettings['fps'])
      : fallback.fps,
    container: VALID_CONTAINERS.has(String(input.container))
      ? (input.container as ExportSettings['container'])
      : fallback.container,
    videoCodec: VALID_VIDEO_CODECS.has(String(input.videoCodec))
      ? (input.videoCodec as ExportSettings['videoCodec'])
      : fallback.videoCodec,
    audioCodec: VALID_AUDIO_CODECS.has(String(input.audioCodec))
      ? (input.audioCodec as ExportSettings['audioCodec'])
      : fallback.audioCodec,
    quality: VALID_QUALITIES.has(String(input.quality))
      ? (input.quality as ExportSettings['quality'])
      : fallback.quality,
    hardwareAcceleration: VALID_ACCEL.has(String(input.hardwareAcceleration))
      ? (input.hardwareAcceleration as ExportSettings['hardwareAcceleration'])
      : fallback.hardwareAcceleration,
    workerCount: Math.max(1, Math.min(6, Math.round(rawWorkerCount))),
  };
}

function normalizeSaveEntry(raw: unknown, fallbackName = 'Preset'): SavedConfiguration | null {
  if (!isRecord(raw)) {
    return null;
  }

  // Support both wrapped SavedConfiguration and bare VisualizerConfig JSON objects
  const rawConfig: Record<string, unknown> | null = isRecord(raw.config)
    ? raw.config
    : 'profile' in raw
      ? raw
      : null;
  if (!rawConfig) {
    return null;
  }

  const normalizedConfig = normalizeVisualizerConfig(rawConfig);
  const nameRaw = typeof raw.name === 'string' ? raw.name.trim() : '';
  const explicitTitle = typeof rawConfig.title === 'string' ? rawConfig.title.trim() : '';
  const name = nameRaw || explicitTitle || fallbackName;
  const nowIso = new Date().toISOString();

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : generateSaveId(),
    name,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso,
    themeId: normalizeThemeId(raw.themeId, 'dark'),
    config: normalizedConfig,
    exportSettings: normalizeExportSettings(raw.exportSettings),
  };
}

function getSafeStorage(storage?: Storage): Storage | null {
  if (storage) {
    return storage;
  }
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Load all saved studio configurations from browser localStorage safely. */
export function readSavedConfigurations(storage?: Storage): SavedConfiguration[] {
  const store = getSafeStorage(storage);
  if (!store) {
    return [];
  }
  try {
    const raw = store.getItem(SAVES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    const items = Array.isArray(parsed)
      ? parsed
      : isRecord(parsed) && Array.isArray(parsed.saves)
        ? parsed.saves
        : [];
    const results: SavedConfiguration[] = [];
    for (const item of items) {
      const normalized = normalizeSaveEntry(item);
      if (normalized) {
        results.push(normalized);
      }
    }
    return results;
  } catch {
    return [];
  }
}

/** Persist all saved studio configurations into browser localStorage safely. */
export function writeSavedConfigurations(saves: SavedConfiguration[], storage?: Storage): boolean {
  const store = getSafeStorage(storage);
  if (!store) {
    return false;
  }
  try {
    const envelope: SavedConfigsExportEnvelope = {
      app: 'musviz',
      schemaVersion: SAVES_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      saves,
    };
    store.setItem(SAVES_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}

/** Create a new immutable SavedConfiguration snapshot from live studio state. */
export function createSavedConfiguration(params: {
  name: string;
  themeId: ThemeId;
  config: VisualizerConfig;
  exportSettings: ExportSettings;
}): SavedConfiguration {
  const nowIso = new Date().toISOString();
  const cleanName = params.name.trim() || 'Untitled Preset';
  return {
    id: generateSaveId(),
    name: cleanName,
    createdAt: nowIso,
    updatedAt: nowIso,
    themeId: params.themeId,
    config: cloneVisualizerConfig(params.config),
    exportSettings: { ...params.exportSettings },
  };
}

/** Serialize one or more saved configurations into a portable JSON file payload. */
export function serializeSavedConfigsToJson(saves: SavedConfiguration[]): string {
  const envelope: SavedConfigsExportEnvelope = {
    app: 'musviz',
    schemaVersion: SAVES_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    saves: saves.map((s) => ({
      ...s,
      config: cloneVisualizerConfig(s.config),
      exportSettings: { ...s.exportSettings },
    })),
  };
  return JSON.stringify(envelope, null, 2);
}

/** Parse imported JSON text supporting multi-save envelopes, arrays, single saves, or raw configs. */
export function parseImportedSavedConfigs(
  rawJson: string,
  fallbackName?: string,
): { saves: SavedConfiguration[]; warnings: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { saves: [], warnings: ['Selected file is not valid JSON.'] };
  }

  let candidates: unknown[];
  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (isRecord(parsed) && Array.isArray(parsed.saves)) {
    candidates = parsed.saves;
  } else {
    candidates = [parsed];
  }

  const baseName = fallbackName?.replace(/\.[^/.]+$/, '').trim() || 'Imported Preset';
  const imported: SavedConfiguration[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const entry = normalizeSaveEntry(
      candidates[i],
      candidates.length > 1 ? `${baseName} ${i + 1}` : baseName,
    );
    if (entry) {
      imported.push(entry);
    }
  }

  if (imported.length === 0) {
    return {
      saves: [],
      warnings: ['No valid MusViz configuration found in the imported JSON file.'],
    };
  }
  return { saves: imported, warnings: [] };
}

/** Merge newly imported configurations onto existing saves without ID collisions. */
export function mergeImportedConfigurations(
  existing: SavedConfiguration[],
  imported: SavedConfiguration[],
): SavedConfiguration[] {
  const usedIds = new Set(existing.map((s) => s.id));
  const prepared = imported.map((item) => {
    let nextId = item.id;
    while (usedIds.has(nextId)) {
      nextId = generateSaveId();
    }
    usedIds.add(nextId);
    return {
      ...item,
      id: nextId,
    };
  });
  return [...prepared, ...existing];
}

export function buildSaveExportFileName(saveName?: string): string {
  if (!saveName) {
    const day = new Date().toISOString().slice(0, 10);
    return `musviz-saves-${day}.json`;
  }
  const slug =
    saveName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'preset';
  return `${slug}.musviz.json`;
}

/** Trigger a client-side JSON file download cleanly and release temporary Blob URLs. */
export function downloadJsonFile(filename: string, jsonContent: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
