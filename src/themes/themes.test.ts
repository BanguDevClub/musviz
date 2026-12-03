import { describe, expect, it } from 'vitest';
import { applyThemeToDocument, THEME_LIST, THEMES } from './themes.ts';
import {
  DEFAULT_VISUALIZER_CONFIG,
  IMAGE_PRESETS,
  PALETTE_PRESETS,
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

  it('applies theme tokens, color-scheme, and theme-color meta tag to the DOM', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#000000';
    document.head.appendChild(meta);

    applyThemeToDocument('catppuccin-mocha');
    expect(document.documentElement.getAttribute('data-theme')).toBe('catppuccin-mocha');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--bg-base')).toBe(
      THEMES['catppuccin-mocha'].bgBase,
    );
    expect(document.documentElement.style.getPropertyValue('--accent')).toBe(
      THEMES['catppuccin-mocha'].accent,
    );
    expect(meta.getAttribute('content')).toBe(THEMES['catppuccin-mocha'].bgBase);

    applyThemeToDocument('catppuccin-latte');
    expect(document.documentElement.getAttribute('data-theme')).toBe('catppuccin-latte');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(meta.getAttribute('content')).toBe(THEMES['catppuccin-latte'].bgBase);

    meta.remove();
  });

  it('sets top-left-backdrop and red Factory Crimson as the initial studio preset', () => {
    expect(DEFAULT_VISUALIZER_CONFIG.imagePreset).toBe('top-left-backdrop');
    expect(DEFAULT_VISUALIZER_CONFIG.syncPaletteWithTheme).toBe(false);
    expect(DEFAULT_VISUALIZER_CONFIG.customColors).toEqual(PALETTE_PRESETS[0]?.colors);
    expect(IMAGE_PRESETS[0]?.id).toBe('top-left-backdrop');
    expect(IMAGE_PRESETS[0]?.badge).toBe('Primary');
    expect(VISUALIZER_PROFILES.length).toBeGreaterThanOrEqual(6);
  });
});
