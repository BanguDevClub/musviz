import { describe, expect, it } from 'vitest';
import { THEME_LIST, THEMES } from './themes.ts';
import {
  DEFAULT_VISUALIZER_CONFIG,
  IMAGE_PRESETS,
  VISUALIZER_PROFILES,
} from '../visualizer/types.ts';

describe('Themes & visualizer presets', () => {
  it('defines all 6 themes (Dark, Light, and 4 Catppuccin variants)', () => {
    expect(THEME_LIST).toHaveLength(6);
    expect(Object.keys(THEMES)).toEqual([
      'dark',
      'light',
      'catppuccin-latte',
      'catppuccin-frappe',
      'catppuccin-macchiato',
      'catppuccin-mocha',
    ]);

    for (const theme of THEME_LIST) {
      expect(theme.vizPalette).toHaveLength(3);
      expect(theme.swatches).toHaveLength(4);
    }
  });

  it('sets top-left-backdrop as the primary default image preset', () => {
    expect(DEFAULT_VISUALIZER_CONFIG.imagePreset).toBe('top-left-backdrop');
    expect(IMAGE_PRESETS[0]?.id).toBe('top-left-backdrop');
    expect(IMAGE_PRESETS[0]?.badge).toBe('Primary');
    expect(VISUALIZER_PROFILES.length).toBeGreaterThanOrEqual(6);
  });
});
