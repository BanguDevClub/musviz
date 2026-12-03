import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_LYRICS_LRC,
  DEFAULT_DEMO_LYRICS_YAML,
  detectLyricFormat,
  parseClockTimestamp,
  parseLyricsCached,
  parseLyricsText,
  resolveActiveLyricFrame,
} from './parser.ts';

describe('Multi-format lyrics parser', () => {
  it('detects Lyricsfile YAML, LRC, SRT, WebVTT, ASS/SSA, JSON, and plain text formats', () => {
    expect(detectLyricFormat(DEFAULT_DEMO_LYRICS_YAML)).toBe('lyricsfile');
    expect(detectLyricFormat('[00:12.00]Hello world')).toBe('lrc');
    expect(detectLyricFormat('1\n00:00:01,000 --> 00:00:03,000\nLine one')).toBe('srt');
    expect(detectLyricFormat('WEBVTT\n\n00:01.000 --> 00:04.000\nLine one')).toBe('vtt');
    expect(
      detectLyricFormat(
        '[Script Info]\n[Events]\nDialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,Hi',
      ),
    ).toBe('ass');
    expect(detectLyricFormat('[{"time":1.5,"text":"Line one"}]')).toBe('json');
    expect(detectLyricFormat('Just plain untimed line\nAnother verse')).toBe('txt');
    expect(detectLyricFormat('anything', 'song.vtt')).toBe('vtt');
    expect(detectLyricFormat('anything', 'track.lyricsfile.yaml')).toBe('lyricsfile');
  });

  it('parses Lyricsfile 1.0 YAML word timings, overlapping vocals, plain fallback, and spec validations', () => {
    const demoYaml = parseLyricsText(DEFAULT_DEMO_LYRICS_YAML, 'auto', 30);
    expect(demoYaml.format).toBe('lyricsfile');
    expect(demoYaml.warnings).toHaveLength(0);
    expect(demoYaml.cues).toHaveLength(4);
    expect(demoYaml.cues[0]?.words?.length).toBe(7);
    expect(demoYaml.cues[0]?.words?.[0]?.text).toBe('Steam ');
    expect(demoYaml.cues[0]?.words?.[0]?.startTime).toBeCloseTo(0.8, 3);
    expect(demoYaml.cues[0]?.words?.[0]?.endTime).toBeCloseTo(1.35, 3);

    const overlappingYaml = parseLyricsText(
      `version: '1.0'
metadata:
  title: 'Duet Track'
  artist: 'Artists'
lines:
  - text: 'Lead vocal line'
    start_ms: 1000
    end_ms: 4000
  - text: 'Harmony overlay'
    start_ms: 2000
    end_ms: 3500
plain: |
  Fallback text`,
      'lyricsfile',
      20,
    );
    expect(overlappingYaml.cues).toHaveLength(2);
    const frameAt2500 = resolveActiveLyricFrame(overlappingYaml.cues, 2.5, 0);
    expect(frameAt2500.activeIndices).toEqual([0, 1]);

    const plainFallback = parseLyricsText(
      `version: '1.0'
metadata:
  title: 'Plain Only'
  artist: 'Artist'
  duration_ms: 20000
plain: |
  Line one
  Line two`,
      'lyricsfile',
      0,
    );
    expect(plainFallback.cues).toHaveLength(2);
    expect(plainFallback.cues[1]!.endTime).toBeGreaterThan(plainFallback.cues[0]!.endTime);

    const instrumental = parseLyricsText(
      `version: '1.0'
metadata:
  title: 'Instrumental'
  artist: 'Artist'
  instrumental: true`,
      'lyricsfile',
      20,
    );
    expect(instrumental.cues).toHaveLength(0);
    expect(instrumental.warnings[0]).toMatch(/instrumental/i);

    const duplicateKey = parseLyricsText(
      `version: '1.0'
version: '1.0'`,
      'lyricsfile',
      20,
    );
    expect(duplicateKey.warnings[0]).toMatch(/duplicate/i);
  });

  it('parses clock timestamps accurately across mm:ss.xx and hh:mm:ss,mmm', () => {
    expect(parseClockTimestamp('01:02.50')).toBeCloseTo(62.5, 3);
    expect(parseClockTimestamp('00:01:05,250')).toBeCloseTo(65.25, 3);
    expect(parseClockTimestamp('invalid')).toBeNull();
  });

  it('parses standard LRC, repeated timestamps, [offset], and Enhanced LRC word tags', () => {
    const enhanced = parseLyricsText(DEFAULT_DEMO_LYRICS_LRC, 'auto', 30);
    expect(enhanced.format).toBe('lrc');
    expect(enhanced.cues.length).toBe(6);
    expect(enhanced.cues[0]?.words?.length).toBeGreaterThan(3);

    const repeated = parseLyricsText(
      '[offset:500]\n[00:02.00][00:10.00]Echo hook\n[00:05.00]Bridge line',
      'lrc',
      20,
    );
    expect(repeated.cues).toHaveLength(3);
    expect(repeated.cues[0]?.startTime).toBeCloseTo(1.5, 2);
    expect(repeated.cues[0]?.text).toBe('Echo hook');
    expect(repeated.cues[1]?.startTime).toBeCloseTo(4.5, 2);
    expect(repeated.cues[2]?.startTime).toBeCloseTo(9.5, 2);
  });

  it('parses SRT and WebVTT cues cleanly including inline VTT karaoke timestamps', () => {
    const srt = parseLyricsText(
      '1\n00:00:01,500 --> 00:00:04,250\n<i>First</i> line\nsecond line\n\n2\n00:00:05,000 --> 00:00:08,000\nNext verse',
      'auto',
      15,
    );
    expect(srt.format).toBe('srt');
    expect(srt.cues).toHaveLength(2);
    expect(srt.cues[0]?.text).toBe('First line\nsecond line');
    expect(srt.cues[0]?.startTime).toBeCloseTo(1.5, 2);
    expect(srt.cues[0]?.endTime).toBeCloseTo(4.25, 2);

    const vtt = parseLyricsText(
      'WEBVTT\n\nNOTE ignore this\n\n00:02.000 --> 00:05.000 align:center\nOpening <00:03.200><c>rising</c> <00:04.000>chord',
      'auto',
      15,
    );
    expect(vtt.format).toBe('vtt');
    expect(vtt.cues).toHaveLength(1);
    expect(vtt.cues[0]?.words).toHaveLength(3);
    expect(vtt.cues[0]?.words?.[1]?.text).toBe('rising');
    expect(vtt.cues[0]?.words?.[2]?.text).toBe('chord');
  });

  it('parses ASS/SSA dialogue lines with karaoke \\k tags and comma preservation', () => {
    const ass = parseLyricsText(
      `[Script Info]
Title: Test
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.50,Default,,0,0,0,,{\\k50}Red {\\kf100}tower, rising\\Nsecond row`,
      'auto',
      20,
    );
    expect(ass.format).toBe('ass');
    expect(ass.cues).toHaveLength(1);
    expect(ass.cues[0]?.text).toBe('Red tower, rising\nsecond row');
    expect(ass.cues[0]?.words).toHaveLength(2);
    expect(ass.cues[0]?.words?.[0]?.startTime).toBeCloseTo(1.0, 2);
    expect(ass.cues[0]?.words?.[0]?.endTime).toBeCloseTo(1.5, 2);
  });

  it('parses JSON lyrics objects/arrays and reports malformed JSON warnings', () => {
    const jsonOk = parseLyricsText(
      JSON.stringify({
        lines: [
          {
            startTimeMs: 1200,
            endTimeMs: 4200,
            words: [
              { words: 'Hello', startTimeMs: 1200, endTimeMs: 2200 },
              { words: 'MusViz', startTimeMs: 2200, endTimeMs: 4200 },
            ],
          },
          { time: '00:05.00', text: 'Second cue' },
        ],
      }),
      'auto',
      20,
    );
    expect(jsonOk.format).toBe('json');
    expect(jsonOk.cues).toHaveLength(2);
    expect(jsonOk.cues[0]?.text).toBe('Hello MusViz');
    expect(jsonOk.cues[0]?.words).toHaveLength(2);
    expect(jsonOk.cues[1]?.startTime).toBeCloseTo(5.0, 2);

    const badJson = parseLyricsText('{broken json', 'json', 20);
    expect(badJson.cues).toHaveLength(0);
    expect(badJson.warnings.length).toBeGreaterThan(0);
  });

  it('auto-paces plain text lines, caches parses, and resolves active frame windows', () => {
    const txt = parseLyricsText('First verse\nSecond verse\nFinal chorus', 'txt', 30);
    expect(txt.format).toBe('txt');
    expect(txt.cues).toHaveLength(3);
    expect(txt.cues[0]!.startTime).toBeLessThan(txt.cues[1]!.startTime);
    expect(txt.cues[2]!.endTime).toBeGreaterThan(20);

    const cachedA = parseLyricsCached(DEFAULT_DEMO_LYRICS_LRC, 'auto', 30);
    const cachedB = parseLyricsCached(DEFAULT_DEMO_LYRICS_LRC, 'auto', 30);
    expect(cachedA).toBe(cachedB);

    const stateAtCue = resolveActiveLyricFrame(cachedA.cues, 2.1, 0);
    expect(stateAtCue.activeIndex).toBe(0);

    const stateShifted = resolveActiveLyricFrame(cachedA.cues, 0.2, 2.0);
    expect(stateShifted.activeIndex).toBe(0);
    expect(stateShifted.adjustedTime).toBeCloseTo(2.2, 2);
  });
});
