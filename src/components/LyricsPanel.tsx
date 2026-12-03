import { useMemo, useRef, type DragEvent } from 'react';
import type { DecodedAudioAsset } from '../audio/decode-client.ts';
import {
  DEFAULT_DEMO_LYRICS_LRC,
  DEFAULT_DEMO_LYRICS_YAML,
  LYRIC_FORMAT_OPTIONS,
  parseLyricsText,
  type LyricFormatId,
} from '../lyrics/parser.ts';
import {
  FONT_FAMILY_OPTIONS,
  FONT_WEIGHT_OPTIONS,
  LYRIC_ALIGN_OPTIONS,
  LYRIC_DISPLAY_OPTIONS,
  LYRIC_POSITION_OPTIONS,
  LYRIC_TRANSITION_OPTIONS,
  LYRIC_WORD_TRANSITION_OPTIONS,
  type FontFamilyId,
  type FontWeightOption,
  type LyricTransitionEffect,
  type LyricWordTransitionEffect,
  type VisualizerLyricsConfig,
} from '../visualizer/types.ts';

interface LyricsPanelProps {
  audio: DecodedAudioAsset | null;
  lyrics: VisualizerLyricsConfig;
  palette: [string, string, string];
  onLyricsChange: (patch: Partial<VisualizerLyricsConfig>) => void;
}

interface LyricEffectCardSpec {
  key: 'glow' | 'beatPulse' | 'textShadow' | 'chromaticShift';
  title: string;
  description: string;
  slider?: {
    label: string;
    min: number;
    max: number;
    step: number;
    format: (v: number) => string;
    getValue: (l: VisualizerLyricsConfig) => number;
    applyValue: (v: number) => Partial<VisualizerLyricsConfig>;
  };
}

const LYRIC_EFFECT_CARDS: LyricEffectCardSpec[] = [
  {
    key: 'glow',
    title: 'Lyric Glow',
    description: 'Luminous halo aura around active lyric text synced to beat energy.',
    slider: {
      label: 'Lyric Glow Strength',
      min: 0,
      max: 1,
      step: 0.05,
      format: (v) => `${Math.round(v * 100)}%`,
      getValue: (l) => l.glowIntensity,
      applyValue: (v) => ({ glowIntensity: v }),
    },
  },
  {
    key: 'beatPulse',
    title: 'Lyric Beat Pulse',
    description: 'Subtle elastic scale bounce on active lyric phrases during bass transients.',
    slider: {
      label: 'Lyric Pulse Strength',
      min: 0.2,
      max: 2.0,
      step: 0.05,
      format: (v) => `${v.toFixed(2)}×`,
      getValue: (l) => l.beatPulseAmount,
      applyValue: (v) => ({ beatPulseAmount: v }),
    },
  },
  {
    key: 'textShadow',
    title: 'Text Drop Shadow',
    description: 'Deep crisp shadow behind characters for effortless legibility.',
  },
  {
    key: 'chromaticShift',
    title: 'Lyric RGB Split',
    description: 'Cyan & magenta horizontal channel split accenting active lines on beats.',
  },
];

const TRANSITION_GRANULARITY_PRESETS: {
  id: 'both' | 'lines' | 'words' | 'none';
  label: string;
  lineEnabled: boolean;
  wordEnabled: boolean;
}[] = [
  { id: 'both', label: 'Lines + Words', lineEnabled: true, wordEnabled: true },
  { id: 'lines', label: 'Lines Only', lineEnabled: true, wordEnabled: false },
  { id: 'words', label: 'Words Only', lineEnabled: false, wordEnabled: true },
  { id: 'none', label: 'Static (None)', lineEnabled: false, wordEnabled: false },
];

export function LyricsPanel({ audio, lyrics, palette, onLyricsChange }: LyricsPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(
    () => parseLyricsText(lyrics.rawText, lyrics.format, audio?.duration ?? 0),
    [audio?.duration, lyrics.format, lyrics.rawText],
  );
  const hasWordTimings = useMemo(
    () => parsed.cues.some((c) => Boolean(c.words && c.words.length > 0)),
    [parsed.cues],
  );

  const loadLyricFile = async (file: File) => {
    const text = await file.text();
    const lower = file.name.toLowerCase();
    const explicitFormat: LyricFormatId =
      lower.endsWith('.lyricsfile.yaml') ||
      lower.endsWith('.lyricsfile.yml') ||
      lower.endsWith('.yaml') ||
      lower.endsWith('.yml')
        ? 'lyricsfile'
        : 'auto';
    onLyricsChange({
      enabled: true,
      rawText: text,
      format: explicitFormat,
    });
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void loadLyricFile(file);
    }
  };

  const activePickerColor = lyrics.activeColor === 'auto' ? '#f8fafc' : lyrics.activeColor;
  const accentPickerColor = lyrics.accentColor === 'auto' ? palette[1] : lyrics.accentColor;

  return (
    <>
      <div className="section-block">
        <h2 className="section-title">
          <span>Lyrics Input &amp; Formats</span>
          <span className="field-value">
            {parsed.format.toUpperCase()} • {parsed.cues.length} cues
          </span>
        </h2>

        <label className="toggle-row">
          <span>Show Lyrics on Stage</span>
          <span className="switch">
            <input
              type="checkbox"
              aria-label="Show Lyrics on Stage"
              checked={lyrics.enabled}
              onChange={(e) => onLyricsChange({ enabled: e.target.checked })}
            />
          </span>
        </label>

        <div className="chip-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            Upload File
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              onLyricsChange({
                enabled: true,
                rawText: DEFAULT_DEMO_LYRICS_YAML,
                format: 'auto',
              })
            }
          >
            Demo Lyricsfile (.yaml)
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() =>
              onLyricsChange({
                enabled: true,
                rawText: DEFAULT_DEMO_LYRICS_LRC,
                format: 'auto',
              })
            }
          >
            Demo Lyrics (.lrc)
          </button>
          {audio?.metadata.lyrics && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() =>
                onLyricsChange({
                  enabled: true,
                  rawText: audio.metadata.lyrics ?? '',
                  format: 'auto',
                })
              }
            >
              Use Embedded Lyrics
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm"
            disabled={!lyrics.rawText.trim()}
            onClick={() => onLyricsChange({ enabled: false, rawText: '' })}
          >
            Clear
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          className="sr-only"
          aria-label="Upload Lyric File"
          accept=".lyricsfile.yaml,.yaml,.yml,.lrc,.srt,.vtt,.ass,.ssa,.json,.txt,text/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void loadLyricFile(file);
            }
            e.target.value = '';
          }}
        />

        <label className="field">
          <span className="field-label">Lyric Format Parser</span>
          <select
            aria-label="Lyric Format Parser"
            className="select-input"
            value={lyrics.format}
            onChange={(e) => onLyricsChange({ format: e.target.value as LyricFormatId })}
          >
            {LYRIC_FORMAT_OPTIONS.map((fmt) => (
              <option key={fmt.id} value={fmt.id}>
                {fmt.label}
              </option>
            ))}
          </select>
        </label>

        <div onDragOver={(e) => e.preventDefault()} onDrop={handleDrop}>
          <textarea
            aria-label="Lyrics Editor"
            className="lyrics-textarea"
            placeholder="Paste or drop .lyricsfile.yaml, .lrc, Enhanced LRC, .srt, .vtt, .ass, .json, or plain text..."
            value={lyrics.rawText}
            onChange={(e) => {
              const nextText = e.target.value;
              const shouldAutoEnable = !lyrics.rawText.trim() && nextText.trim().length > 0;
              onLyricsChange({
                rawText: nextText,
                ...(shouldAutoEnable ? { enabled: true } : {}),
              });
            }}
          />
        </div>

        {parsed.warnings.length > 0 ? (
          <div className="status-box warn">{parsed.warnings[0]}</div>
        ) : (
          lyrics.rawText.trim().length > 0 && (
            <div className="status-box ok">
              <div className="codec-meta-line">
                <span>Detected {parsed.format.toUpperCase()}</span>
                <strong>
                  {parsed.cues.length} cues{hasWordTimings ? ' • Word-synced' : ''}
                </strong>
              </div>
            </div>
          )
        )}
      </div>

      <div className="section-block">
        <h2 className="section-title">Display Style, Box &amp; Timing</h2>

        <div className="preset-grid">
          {LYRIC_DISPLAY_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`preset-card${lyrics.displayStyle === opt.id ? ' active' : ''}`}
              onClick={() => onLyricsChange({ displayStyle: opt.id })}
            >
              <span className="preset-name">{opt.name}</span>
              <span className="preset-desc">{opt.description}</span>
            </button>
          ))}
        </div>

        <div className={`effect-card${lyrics.backdropBox ? ' active' : ''}`}>
          <div className="effect-header">
            <div className="effect-info">
              <span className="effect-name">Backdrop Pill Box</span>
              <span className="effect-desc">
                Translucent dark pill card behind lyrics (turn off for frameless floating text).
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                aria-label="Backdrop Pill Box"
                checked={lyrics.backdropBox}
                onChange={(e) => onLyricsChange({ backdropBox: e.target.checked })}
              />
            </label>
          </div>
          {lyrics.backdropBox && (
            <label className="field">
              <span className="field-label">
                <span>Pill Opacity</span>
                <span className="field-value">{Math.round(lyrics.backdropOpacity * 100)}%</span>
              </span>
              <input
                type="range"
                aria-label="Pill Opacity"
                className="range-input"
                min={0.1}
                max={0.9}
                step={0.02}
                value={lyrics.backdropOpacity}
                onChange={(e) => onLyricsChange({ backdropOpacity: Number(e.target.value) })}
              />
            </label>
          )}
        </div>

        <div className="field-grid">
          <div className="field">
            <span className="field-label">Stage Position</span>
            <div className="chip-row">
              {LYRIC_POSITION_OPTIONS.map((pos) => (
                <button
                  key={pos.value}
                  type="button"
                  aria-pressed={lyrics.position === pos.value}
                  className={`chip-btn${lyrics.position === pos.value ? ' active' : ''}`}
                  onClick={() => onLyricsChange({ position: pos.value })}
                >
                  {pos.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Text Alignment</span>
            <div className="chip-row">
              {LYRIC_ALIGN_OPTIONS.map((al) => (
                <button
                  key={al.value}
                  type="button"
                  aria-pressed={lyrics.align === al.value}
                  className={`chip-btn${lyrics.align === al.value ? ' active' : ''}`}
                  onClick={() => onLyricsChange({ align: al.value })}
                >
                  {al.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">
              <span>Sync Offset</span>
              <span className="field-value">
                {lyrics.timeOffset > 0
                  ? `+${lyrics.timeOffset.toFixed(2)}`
                  : lyrics.timeOffset.toFixed(2)}
                s
              </span>
            </span>
            <input
              type="range"
              aria-label="Lyric Sync Offset"
              className="range-input"
              min={-10}
              max={10}
              step={0.05}
              value={lyrics.timeOffset}
              onChange={(e) => onLyricsChange({ timeOffset: Number(e.target.value) })}
            />
          </label>

          <label className="field">
            <span className="field-label">
              <span>Vertical Offset</span>
              <span className="field-value">
                {lyrics.offsetY > 0 ? `+${lyrics.offsetY}` : lyrics.offsetY}px
              </span>
            </span>
            <input
              type="range"
              aria-label="Lyric Vertical Offset"
              className="range-input"
              min={-180}
              max={180}
              step={4}
              value={lyrics.offsetY}
              onChange={(e) => onLyricsChange({ offsetY: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">
              <span>Context Lines</span>
              <span className="field-value">{lyrics.contextLines}</span>
            </span>
            <input
              type="range"
              aria-label="Lyric Context Lines"
              className="range-input"
              min={0}
              max={3}
              step={1}
              value={lyrics.contextLines}
              onChange={(e) => onLyricsChange({ contextLines: Number(e.target.value) })}
            />
          </label>

          <label className="field">
            <span className="field-label">
              <span>Inactive Fade</span>
              <span className="field-value">{Math.round(lyrics.inactiveOpacity * 100)}%</span>
            </span>
            <input
              type="range"
              aria-label="Inactive Lyric Opacity"
              className="range-input"
              min={0.15}
              max={0.85}
              step={0.05}
              value={lyrics.inactiveOpacity}
              onChange={(e) => onLyricsChange({ inactiveOpacity: Number(e.target.value) })}
            />
          </label>
        </div>
      </div>

      <div className="section-block">
        <h2 className="section-title">Lyric Typography &amp; Colors</h2>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">Font Family</span>
            <select
              aria-label="Lyric Font Family"
              className="select-input"
              value={lyrics.fontFamily}
              onChange={(e) => onLyricsChange({ fontFamily: e.target.value as FontFamilyId })}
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
              aria-label="Lyric Font Weight"
              className="select-input"
              value={lyrics.fontWeight}
              onChange={(e) => onLyricsChange({ fontWeight: e.target.value as FontWeightOption })}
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
            <span>Lyric Font Size</span>
            <span className="field-value">{lyrics.fontSize}px</span>
          </span>
          <input
            type="range"
            aria-label="Lyric Font Size"
            className="range-input"
            min={20}
            max={76}
            step={1}
            value={lyrics.fontSize}
            onChange={(e) => onLyricsChange({ fontSize: Number(e.target.value) })}
          />
        </label>

        <div className="field-grid">
          <label className="field">
            <span className="field-label">
              <span>Line Spacing</span>
              <span className="field-value">{lyrics.lineSpacing.toFixed(2)}×</span>
            </span>
            <input
              type="range"
              aria-label="Lyric Line Spacing"
              className="range-input"
              min={1.05}
              max={1.8}
              step={0.05}
              value={lyrics.lineSpacing}
              onChange={(e) => onLyricsChange({ lineSpacing: Number(e.target.value) })}
            />
          </label>

          <label className="field">
            <span className="field-label">
              <span>Letter Spacing</span>
              <span className="field-value">{lyrics.letterSpacing}px</span>
            </span>
            <input
              type="range"
              aria-label="Lyric Letter Spacing"
              className="range-input"
              min={-1}
              max={10}
              step={0.5}
              value={lyrics.letterSpacing}
              onChange={(e) => onLyricsChange({ letterSpacing: Number(e.target.value) })}
            />
          </label>
        </div>

        <div className="label-tweak-row">
          <div className="label-inline-tools">
            <input
              type="color"
              aria-label="Lyric Text Color"
              className="label-color-input"
              value={activePickerColor}
              onChange={(e) => onLyricsChange({ activeColor: e.target.value })}
            />
            <button
              type="button"
              aria-label="Lyric Auto Text Color"
              className={`chip-btn${lyrics.activeColor === 'auto' ? ' active' : ''}`}
              onClick={() => onLyricsChange({ activeColor: 'auto' })}
            >
              Auto Text
            </button>

            <input
              type="color"
              aria-label="Lyric Accent Color"
              className="label-color-input"
              value={accentPickerColor}
              onChange={(e) => onLyricsChange({ accentColor: e.target.value })}
            />
            <button
              type="button"
              aria-label="Lyric Auto Accent Color"
              className={`chip-btn${lyrics.accentColor === 'auto' ? ' active' : ''}`}
              onClick={() => onLyricsChange({ accentColor: 'auto' })}
            >
              Auto Accent
            </button>
          </div>

          <div className="label-inline-tools">
            <button
              type="button"
              aria-label="Lyric Uppercase"
              aria-pressed={lyrics.uppercase}
              className={`chip-btn${lyrics.uppercase ? ' active' : ''}`}
              onClick={() => onLyricsChange({ uppercase: !lyrics.uppercase })}
            >
              AA
            </button>
            <button
              type="button"
              aria-label="Lyric Italic"
              aria-pressed={lyrics.italic}
              className={`chip-btn${lyrics.italic ? ' active' : ''}`}
              onClick={() => onLyricsChange({ italic: !lyrics.italic })}
            >
              <em>I</em>
            </button>
          </div>
        </div>
      </div>

      <div className="section-block">
        <h2 className="section-title">Transitions &amp; Lyric Effects</h2>

        <div className="field">
          <span className="field-label">Transition Scope</span>
          <div className="chip-row">
            {TRANSITION_GRANULARITY_PRESETS.map((preset) => {
              const isActive =
                lyrics.lineTransitionEnabled === preset.lineEnabled &&
                lyrics.wordTransitionEnabled === preset.wordEnabled;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isActive}
                  className={`chip-btn${isActive ? ' active' : ''}`}
                  onClick={() =>
                    onLyricsChange({
                      lineTransitionEnabled: preset.lineEnabled,
                      wordTransitionEnabled: preset.wordEnabled,
                    })
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`effect-card${lyrics.lineTransitionEnabled ? ' active' : ''}`}>
          <div className="effect-header">
            <div className="effect-info">
              <span className="effect-name">Line Transitions</span>
              <span className="effect-desc">
                Animate entire lyric verses when entering the active stage slot.
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                aria-label="Line Transitions"
                checked={lyrics.lineTransitionEnabled}
                onChange={(e) => onLyricsChange({ lineTransitionEnabled: e.target.checked })}
              />
            </label>
          </div>

          {lyrics.lineTransitionEnabled && (
            <label className="field">
              <span className="field-label">Line Transition Style</span>
              <select
                aria-label="Lyric Transition Effect"
                className="select-input"
                value={lyrics.transition}
                onChange={(e) =>
                  onLyricsChange({ transition: e.target.value as LyricTransitionEffect })
                }
              >
                {LYRIC_TRANSITION_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <div className={`effect-card${lyrics.wordTransitionEnabled ? ' active' : ''}`}>
          <div className="effect-header">
            <div className="effect-info">
              <span className="effect-name">Word Transitions</span>
              <span className="effect-desc">
                Animate each word individually using Lyricsfile YAML or karaoke timestamps.
              </span>
            </div>
            <label className="switch">
              <input
                type="checkbox"
                aria-label="Word Transitions"
                checked={lyrics.wordTransitionEnabled}
                onChange={(e) => onLyricsChange({ wordTransitionEnabled: e.target.checked })}
              />
            </label>
          </div>

          {lyrics.wordTransitionEnabled && (
            <label className="field">
              <span className="field-label">Word Transition Style</span>
              <select
                aria-label="Word Transition Style"
                className="select-input"
                value={lyrics.wordTransition}
                onChange={(e) =>
                  onLyricsChange({ wordTransition: e.target.value as LyricWordTransitionEffect })
                }
              >
                {LYRIC_WORD_TRANSITION_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {LYRIC_EFFECT_CARDS.map((card) => {
          const enabled = lyrics[card.key];
          const sliderVal = card.slider ? card.slider.getValue(lyrics) : 0;
          return (
            <div key={card.key} className={`effect-card${enabled ? ' active' : ''}`}>
              <div className="effect-header">
                <div className="effect-info">
                  <span className="effect-name">{card.title}</span>
                  <span className="effect-desc">{card.description}</span>
                </div>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-label={card.title}
                    checked={enabled}
                    onChange={(e) => onLyricsChange({ [card.key]: e.target.checked })}
                  />
                </label>
              </div>

              {enabled && card.slider && (
                <label className="field">
                  <span className="field-label">
                    <span>{card.slider.label}</span>
                    <span className="field-value">{card.slider.format(sliderVal)}</span>
                  </span>
                  <input
                    type="range"
                    aria-label={card.slider.label}
                    className="range-input"
                    min={card.slider.min}
                    max={card.slider.max}
                    step={card.slider.step}
                    value={sliderVal}
                    onChange={(e) =>
                      onLyricsChange(card.slider!.applyValue(Number(e.target.value)))
                    }
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
