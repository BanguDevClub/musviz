import { describe, expect, it, vi } from 'vitest';
import type { ExportSettings } from '../export/codecs.ts';
import { DEFAULT_VISUALIZER_CONFIG } from '../visualizer/types.ts';
import {
  SAVES_STORAGE_KEY,
  buildSaveExportFileName,
  createSavedConfiguration,
  downloadJsonFile,
  mergeImportedConfigurations,
  parseImportedSavedConfigs,
  readSavedConfigurations,
  serializeSavedConfigsToJson,
  writeSavedConfigurations,
} from './saves.ts';

const SAMPLE_EXPORT: ExportSettings = {
  resolution: '1440p',
  fps: 60,
  container: 'mp4',
  videoCodec: 'avc',
  audioCodec: 'opus',
  quality: 'very-high',
  hardwareAcceleration: 'prefer-hardware',
  workerCount: 4,
};

describe('Saved configurations persistence & JSON import/export', () => {
  it('saves, clones, reads, and preserves multiple named configurations in localStorage', () => {
    localStorage.clear();

    const saveA = createSavedConfiguration({
      name: 'Factory Crimson 60fps',
      themeId: 'dark',
      config: { ...DEFAULT_VISUALIZER_CONFIG, profile: 'bars' },
      exportSettings: SAMPLE_EXPORT,
    });
    const saveB = createSavedConfiguration({
      name: 'Editorial Lyric Mode',
      themeId: 'catppuccin-mocha',
      config: {
        ...DEFAULT_VISUALIZER_CONFIG,
        profile: 'wave',
        lyrics: {
          ...DEFAULT_VISUALIZER_CONFIG.lyrics,
          enabled: true,
          rawText: 'Line one',
        },
      },
      exportSettings: { ...SAMPLE_EXPORT, resolution: '2160p' },
    });

    expect(writeSavedConfigurations([saveA, saveB])).toBe(true);
    const loaded = readSavedConfigurations();
    expect(loaded).toHaveLength(2);
    expect(loaded[0]?.name).toBe('Factory Crimson 60fps');
    expect(loaded[0]?.themeId).toBe('dark');
    expect(loaded[0]?.exportSettings.resolution).toBe('1440p');
    expect(loaded[1]?.name).toBe('Editorial Lyric Mode');
    expect(loaded[1]?.themeId).toBe('catppuccin-mocha');
    expect(loaded[1]?.config.lyrics.enabled).toBe(true);
  });

  it('handles corrupt localStorage and failing storage writes gracefully', () => {
    localStorage.setItem(SAVES_STORAGE_KEY, '{not-json');
    expect(readSavedConfigurations()).toEqual([]);

    const failingStorage = {
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      getItem: () => null,
      removeItem: () => undefined,
      clear: () => undefined,
      key: () => null,
      length: 0,
    } as Storage;

    expect(writeSavedConfigurations([], failingStorage)).toBe(false);
  });

  it('exports and imports JSON across envelope, array, partial VisualizerConfig, and invalid JSON inputs', () => {
    const saveA = createSavedConfiguration({
      name: 'Studio Preset 1',
      themeId: 'catppuccin-frappe',
      config: { ...DEFAULT_VISUALIZER_CONFIG, barCount: 96 },
      exportSettings: SAMPLE_EXPORT,
    });

    const jsonText = serializeSavedConfigsToJson([saveA]);
    const parsedEnvelope = parseImportedSavedConfigs(jsonText, 'presets.json');
    expect(parsedEnvelope.warnings).toHaveLength(0);
    expect(parsedEnvelope.saves).toHaveLength(1);
    expect(parsedEnvelope.saves[0]?.config.barCount).toBe(96);

    const parsedBare = parseImportedSavedConfigs(
      JSON.stringify({ profile: 'orbital', sensitivity: 1.8 }),
      'my-orbital.json',
    );
    expect(parsedBare.warnings).toHaveLength(0);
    expect(parsedBare.saves[0]?.name).toBe('my-orbital');
    expect(parsedBare.saves[0]?.config.profile).toBe('orbital');
    expect(parsedBare.saves[0]?.config.effects.ambientParticles).toBe(true);

    const invalidJson = parseImportedSavedConfigs('{broken');
    expect(invalidJson.saves).toHaveLength(0);
    expect(invalidJson.warnings[0]).toMatch(/not valid JSON/i);

    const wrongObject = parseImportedSavedConfigs(JSON.stringify({ hello: 'world' }));
    expect(wrongObject.saves).toHaveLength(0);
    expect(wrongObject.warnings[0]).toMatch(/No valid MusViz configuration/i);
  });

  it('prevents ID collisions when merging imports and builds clean export filenames', () => {
    const existing = createSavedConfiguration({
      name: 'Existing',
      themeId: 'dark',
      config: DEFAULT_VISUALIZER_CONFIG,
      exportSettings: SAMPLE_EXPORT,
    });
    const duplicateIdImport = { ...existing, name: 'Re-imported' };
    const merged = mergeImportedConfigurations([existing], [duplicateIdImport]);
    expect(merged).toHaveLength(2);
    expect(merged[0]?.id).not.toBe(merged[1]?.id);

    expect(buildSaveExportFileName('Factory Crimson 60fps!')).toBe(
      'factory-crimson-60fps.musviz.json',
    );
    expect(buildSaveExportFileName()).toMatch(/^musviz-saves-\d{4}-\d{2}-\d{2}\.json$/);

    const clickSpy = vi.fn();
    const origCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreate(tagName);
      if (tagName === 'a') {
        el.click = clickSpy;
      }
      return el;
    });
    downloadJsonFile('preset.musviz.json', '{}');
    expect(clickSpy).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });
});
