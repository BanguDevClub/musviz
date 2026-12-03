import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_BAND_COUNT,
  ANALYSIS_WAVE_POINTS,
  type AudioAnalysisFrame,
} from '../audio/fft.ts';
import { createMockCanvas2DContext } from '../test/canvas-mock.ts';
import { formatTimecode, renderVisualizerFrame, type AnyCanvas2DContext } from './renderer.ts';
import { DEFAULT_DEMO_LYRICS_LRC, DEFAULT_DEMO_LYRICS_YAML } from '../lyrics/parser.ts';
import {
  DEFAULT_EFFECTS_CONFIG,
  DEFAULT_LYRICS_CONFIG,
  DEFAULT_VISUALIZER_CONFIG,
  EFFECT_TOGGLE_KEYS,
  FONT_FAMILY_OPTIONS,
  IMAGE_PRESETS,
  PALETTE_PRESETS,
  VISUALIZER_PROFILES,
  areAllEffectsEnabled,
  countEnabledEffects,
  createLabelsForTypographyPreset,
  getFontFamilyStack,
  setAllEffectsEnabled,
  type LyricDisplayStyle,
  type LyricWordTransitionEffect,
  type TypographyStyle,
} from './types.ts';

function createSampleAnalysis(): AudioAnalysisFrame {
  const bands = new Float32Array(ANALYSIS_BAND_COUNT);
  for (let i = 0; i < bands.length; i++) {
    bands[i] = 0.2 + 0.6 * Math.abs(Math.sin(i * 0.2));
  }
  const waveform = new Float32Array(ANALYSIS_WAVE_POINTS);
  for (let i = 0; i < waveform.length; i++) {
    waveform[i] = Math.sin(i * 0.3) * 0.7;
  }
  return {
    bands,
    waveform,
    rms: 0.48,
    bass: 0.64,
    mid: 0.42,
    treble: 0.31,
    beat: 0.52,
  };
}

function createMockImage(width = 1000, height = 1000): HTMLImageElement {
  return {
    naturalWidth: width,
    naturalHeight: height,
    width,
    height,
  } as unknown as HTMLImageElement;
}

describe('Visualizer effects helpers & renderer', () => {
  it('enables and disables all effects cleanly via helper utilities', () => {
    const allOn = setAllEffectsEnabled(DEFAULT_EFFECTS_CONFIG, true);
    expect(areAllEffectsEnabled(allOn)).toBe(true);
    expect(countEnabledEffects(allOn)).toBe(EFFECT_TOGGLE_KEYS.length);

    const allOff = setAllEffectsEnabled(allOn, false);
    expect(areAllEffectsEnabled(allOff)).toBe(false);
    expect(countEnabledEffects(allOff)).toBe(0);
  });

  it('formats timecodes cleanly across valid and invalid inputs', () => {
    expect(formatTimecode(0)).toBe('0:00');
    expect(formatTimecode(65)).toBe('1:05');
    expect(formatTimecode(125.9)).toBe('2:05');
    expect(formatTimecode(-3)).toBe('0:00');
    expect(formatTimecode(Number.NaN)).toBe('0:00');
  });

  it('renders top-left-backdrop preset with all effects enabled including scanlines and chromatic split', () => {
    const ctx = createMockCanvas2DContext();
    ctx.measureText.mockImplementation((text: string) => ({ width: text.length * 26 }));
    const img = createMockImage(1200, 1200);

    renderVisualizerFrame({
      ctx: ctx as unknown as AnyCanvas2DContext,
      width: 1920,
      height: 1080,
      currentTime: 4.5,
      duration: 30,
      analysis: createSampleAnalysis(),
      config: {
        ...DEFAULT_VISUALIZER_CONFIG,
        imagePreset: 'top-left-backdrop',
        title:
          'An Extraordinarily Long Track Title That Requires Ellipsis Truncation Inside The Available Top-Left Header Label Space Beyond Sixteen Hundred Pixels Wide',
        artist: 'Multifaros',
        subtitle: 'The Factory',
        effects: setAllEffectsEnabled(DEFAULT_EFFECTS_CONFIG, true),
      },
      palette: ['#6366f1', '#22d3ee', '#c084fc'],
      image: img,
    });

    expect(ctx.drawImage).toHaveBeenCalledTimes(2);
    expect(ctx.fillText).toHaveBeenCalled();
    const renderedStrings = ctx.fillText.mock.calls.map((call) => String(call[0]));
    expect(renderedStrings.some((text) => text.endsWith('…'))).toBe(true);
    expect(renderedStrings).toContain('0:04');
    expect(renderedStrings).toContain('0:30');
  });

  it('renders every visualizer profile and image preset with all effects toggled on and off', () => {
    const analysis = createSampleAnalysis();
    const img = createMockImage(800, 800);

    for (const preset of IMAGE_PRESETS) {
      for (const profile of VISUALIZER_PROFILES) {
        const ctx = createMockCanvas2DContext();
        const allEnabled = preset.id !== 'backdrop-only';
        renderVisualizerFrame({
          ctx: ctx as unknown as AnyCanvas2DContext,
          width: 1280,
          height: 720,
          currentTime: 2.0,
          duration: 18,
          analysis,
          config: {
            ...DEFAULT_VISUALIZER_CONFIG,
            imagePreset: preset.id,
            profile: profile.id,
            showTimeProgress: profile.id !== 'particles',
            effects: setAllEffectsEnabled(DEFAULT_EFFECTS_CONFIG, allEnabled),
          },
          palette: ['#cba6f7', '#89b4fa', '#94e2d5'],
          image: img,
        });

        expect(ctx.clearRect).toHaveBeenCalledWith(0, 0, 1280, 720);
        expect(ctx.fillRect).toHaveBeenCalled();
      }
    }
  });

  it('renders procedural fallback artwork, shorthand hex colors, and all typography presets', () => {
    const styles: TypographyStyle[] = ['modern', 'editorial', 'mono', 'bold-display'];
    const analysis = createSampleAnalysis();

    for (const typography of styles) {
      const ctx = createMockCanvas2DContext();
      renderVisualizerFrame({
        ctx: ctx as unknown as AnyCanvas2DContext,
        width: 1280,
        height: 720,
        currentTime: 1.25,
        duration: 10,
        analysis,
        config: {
          ...DEFAULT_VISUALIZER_CONFIG,
          imagePreset: 'center-vinyl',
          profile: 'wave',
          typography,
          labels: createLabelsForTypographyPreset(typography),
          glowIntensity: 0,
          backdropBlur: 0,
          showTimeProgress: false,
          effects: {
            ...DEFAULT_EFFECTS_CONFIG,
            audioReactive: false,
            glow: false,
          },
        },
        palette: ['#f0f', '#0ff', 'rgb(255, 200, 0)'],
        image: null,
      });

      expect(ctx.drawImage).not.toHaveBeenCalled();
      expect(ctx.fillText).toHaveBeenCalled();
    }
  });

  it('applies per-label font family, font size, weight, spacing, transforms, color, and red initial preset', () => {
    expect(DEFAULT_VISUALIZER_CONFIG.syncPaletteWithTheme).toBe(false);
    expect(DEFAULT_VISUALIZER_CONFIG.customColors).toEqual(PALETTE_PRESETS[0]!.colors);
    expect(PALETTE_PRESETS[0]!.name).toBe('Factory Crimson');

    const ctx = createMockCanvas2DContext();
    const seenFonts: string[] = [];
    const seenTexts: string[] = [];
    ctx.fillText.mockImplementation((text: string) => {
      seenFonts.push(ctx.font);
      seenTexts.push(text);
    });

    renderVisualizerFrame({
      ctx: ctx as unknown as AnyCanvas2DContext,
      width: 1920,
      height: 1080,
      currentTime: 3.0,
      duration: 60,
      analysis: createSampleAnalysis(),
      config: {
        ...DEFAULT_VISUALIZER_CONFIG,
        artworkScale: 1.25,
        labelAlign: 'right',
        labelOffsetY: 16,
        labelLineSpacing: 1.4,
        labels: {
          title: {
            fontFamily: 'serif',
            fontSize: 72,
            fontWeight: '900',
            letterSpacing: 3,
            uppercase: true,
            italic: true,
            color: '#ffedd5',
          },
          artist: {
            fontFamily: 'mono',
            fontSize: 34,
            fontWeight: '700',
            letterSpacing: 1.5,
            uppercase: false,
            italic: false,
            color: '#fda4af',
          },
          subtitle: {
            fontFamily: 'display',
            fontSize: 24,
            fontWeight: '600',
            letterSpacing: 0.5,
            uppercase: false,
            italic: false,
            color: 'auto',
          },
        },
      },
      palette: PALETTE_PRESETS[0]!.colors,
      image: createMockImage(800, 800),
    });

    expect(seenTexts[0]).toBe('THE FACTORY');
    expect(seenFonts[0]).toContain(`italic 900 68px ${getFontFamilyStack('serif')}`);
    expect(seenFonts[1]).toContain(`700 32px ${getFontFamilyStack('mono')}`);
    expect(seenFonts[2]).toContain(`600 23px ${getFontFamilyStack('display')}`);
    expect(FONT_FAMILY_OPTIONS.length).toBeGreaterThanOrEqual(6);
  });

  it('renders synced and word-synced lyrics across display modes, box-off, and line/word transitions', () => {
    const modes: LyricDisplayStyle[] = [
      'karaoke-stack',
      'karaoke-word',
      'single-line',
      'typewriter',
      'floating-card',
    ];
    const wordTransitions: LyricWordTransitionEffect[] = ['sweep', 'pop', 'lift', 'fade'];
    const analysis = createSampleAnalysis();

    for (const displayStyle of modes) {
      const ctx = createMockCanvas2DContext();
      renderVisualizerFrame({
        ctx: ctx as unknown as AnyCanvas2DContext,
        width: 1920,
        height: 1080,
        currentTime: displayStyle === 'karaoke-stack' ? 0.2 : 1.9,
        duration: 30,
        analysis,
        config: {
          ...DEFAULT_VISUALIZER_CONFIG,
          lyrics: {
            ...DEFAULT_LYRICS_CONFIG,
            enabled: true,
            rawText:
              displayStyle === 'karaoke-word' ? DEFAULT_DEMO_LYRICS_YAML : DEFAULT_DEMO_LYRICS_LRC,
            displayStyle,
            backdropBox: displayStyle !== 'single-line',
            lineTransitionEnabled: displayStyle !== 'karaoke-word',
            wordTransitionEnabled: displayStyle !== 'single-line',
            position:
              displayStyle === 'typewriter'
                ? 'top'
                : displayStyle === 'floating-card'
                  ? 'center'
                  : 'bottom',
            align: displayStyle === 'single-line' ? 'left' : 'center',
            transition: displayStyle === 'floating-card' ? 'pop' : 'smooth-slide',
            chromaticShift: displayStyle === 'karaoke-word',
            uppercase: displayStyle === 'single-line',
            italic: displayStyle === 'floating-card',
          },
        },
        palette: PALETTE_PRESETS[0]!.colors,
        image: createMockImage(600, 600),
      });

      expect(ctx.fillText).toHaveBeenCalled();
    }

    // Verify Lyricsfile 1.0 word-only transitions with backdrop box disabled
    for (const wordTransition of wordTransitions) {
      const ctx = createMockCanvas2DContext();
      renderVisualizerFrame({
        ctx: ctx as unknown as AnyCanvas2DContext,
        width: 1280,
        height: 720,
        currentTime: 2.1,
        duration: 30,
        analysis,
        config: {
          ...DEFAULT_VISUALIZER_CONFIG,
          lyrics: {
            ...DEFAULT_LYRICS_CONFIG,
            enabled: true,
            rawText: DEFAULT_DEMO_LYRICS_YAML,
            backdropBox: false,
            lineTransitionEnabled: false,
            wordTransitionEnabled: true,
            wordTransition,
          },
        },
        palette: PALETTE_PRESETS[0]!.colors,
        image: null,
      });

      expect(ctx.fillText).toHaveBeenCalled();
    }
  });
});
