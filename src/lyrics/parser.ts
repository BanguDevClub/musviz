export type LyricFormatId = 'auto' | 'lyricsfile' | 'lrc' | 'srt' | 'vtt' | 'ass' | 'json' | 'txt';
export type DetectedLyricFormat = Exclude<LyricFormatId, 'auto'>;

export interface LyricWordToken {
  text: string;
  startTime: number;
  endTime: number;
}

export interface LyricCue {
  id: number;
  startTime: number;
  endTime: number;
  text: string;
  words?: LyricWordToken[];
}

export interface ParsedLyricsResult {
  format: DetectedLyricFormat;
  cues: LyricCue[];
  warnings: string[];
}

export interface LyricFormatMeta {
  id: LyricFormatId;
  label: string;
  extensions: string;
}

export const LYRIC_FORMAT_OPTIONS: LyricFormatMeta[] = [
  {
    id: 'auto',
    label: 'Auto-Detect Format',
    extensions: '.lyricsfile.yaml,.yaml,.yml,.lrc,.srt,.vtt,.ass,.ssa,.json,.txt',
  },
  {
    id: 'lyricsfile',
    label: 'Lyricsfile YAML (.lyricsfile.yaml)',
    extensions: '.lyricsfile.yaml,.yaml,.yml',
  },
  { id: 'lrc', label: 'LRC / Enhanced LRC (.lrc)', extensions: '.lrc' },
  { id: 'srt', label: 'SubRip (.srt)', extensions: '.srt' },
  { id: 'vtt', label: 'WebVTT (.vtt)', extensions: '.vtt' },
  { id: 'ass', label: 'ASS / SSA (.ass, .ssa)', extensions: '.ass,.ssa' },
  { id: 'json', label: 'JSON Synced Lyrics (.json)', extensions: '.json' },
  { id: 'txt', label: 'Plain Text Auto-Pace (.txt)', extensions: '.txt' },
];

export const DEFAULT_DEMO_LYRICS_YAML = `version: '1.0'

metadata:
  title: 'The Factory'
  artist: 'Multifaros'
  language: 'en'
  instrumental: false

lines:
  - text: 'Steam pistons rising in the crimson sky'
    start_ms: 800
    end_ms: 4200
    words:
      - text: 'Steam '
        start_ms: 800
        end_ms: 1350
      - text: 'pistons '
        start_ms: 1350
        end_ms: 1950
      - text: 'rising '
        start_ms: 1950
        end_ms: 2600
      - text: 'in '
        start_ms: 2600
        end_ms: 2950
      - text: 'the '
        start_ms: 2950
        end_ms: 3250
      - text: 'crimson '
        start_ms: 3250
        end_ms: 3900
      - text: 'sky'
        start_ms: 3900
        end_ms: 4200
  - text: 'Steel wheels turning while the gears align'
    start_ms: 4800
    end_ms: 8200
    words:
      - text: 'Steel '
        start_ms: 4800
        end_ms: 5350
      - text: 'wheels '
        start_ms: 5350
        end_ms: 5900
      - text: 'turning '
        start_ms: 5900
        end_ms: 6550
      - text: 'while '
        start_ms: 6550
        end_ms: 7000
      - text: 'the '
        start_ms: 7000
        end_ms: 7350
      - text: 'gears '
        start_ms: 7350
        end_ms: 7900
      - text: 'align'
        start_ms: 7900
        end_ms: 8200
  - text: 'Chip waves pulsing through the factory floor'
    start_ms: 8900
    end_ms: 12500
    words:
      - text: 'Chip '
        start_ms: 8900
        end_ms: 9400
      - text: 'waves '
        start_ms: 9400
        end_ms: 9950
      - text: 'pulsing '
        start_ms: 9950
        end_ms: 10650
      - text: 'through '
        start_ms: 10650
        end_ms: 11150
      - text: 'the '
        start_ms: 11150
        end_ms: 11600
      - text: 'factory '
        start_ms: 11600
        end_ms: 12100
      - text: 'floor'
        start_ms: 12100
        end_ms: 12500
  - text: 'Every beat awakens brighter than before'
    start_ms: 13200
    end_ms: 16800
    words:
      - text: 'Every '
        start_ms: 13200
        end_ms: 13800
      - text: 'beat '
        start_ms: 13800
        end_ms: 14300
      - text: 'awakens '
        start_ms: 14300
        end_ms: 15100
      - text: 'brighter '
        start_ms: 15100
        end_ms: 15900
      - text: 'than '
        start_ms: 15900
        end_ms: 16350
      - text: 'before'
        start_ms: 16350
        end_ms: 16800

plain: |
  Steam pistons rising in the crimson sky
  Steel wheels turning while the gears align
  Chip waves pulsing through the factory floor
  Every beat awakens brighter than before
`;

export const DEFAULT_DEMO_LYRICS_LRC = `[ti:The Factory (Visualizer Demo)]
[ar:Multifaros]
[00:00.80]<00:00.80>Steam <00:01.35>pistons <00:01.95>rising <00:02.60>in <00:02.95>the <00:03.25>crimson <00:03.90>sky
[00:04.80]<00:04.80>Steel <00:05.35>wheels <00:05.90>turning <00:06.55>while <00:07.00>the <00:07.35>gears <00:07.90>align
[00:08.90]<00:08.90>Chip <00:09.40>waves <00:09.95>pulsing <00:10.65>through <00:11.15>the <00:11.60>factory <00:12.35>floor
[00:13.20]<00:13.20>Every <00:13.80>beat <00:14.30>awakens <00:15.10>brighter <00:15.90>than <00:16.40>before
[00:17.50]<00:17.50>Neon <00:18.10>embers <00:18.75>floating <00:19.45>on <00:19.85>the <00:20.25>night <00:20.85>shift
[00:21.80]Upload .lrc, .srt, .vtt, .ass, .json, or plain lyrics anytime
`;

function parseFraction(digits?: string): number {
  if (!digits) {
    return 0;
  }
  const clean = digits.slice(0, 6);
  const value = Number.parseInt(clean, 10);
  if (!Number.isFinite(value)) {
    return 0;
  }
  return value / Math.pow(10, clean.length);
}

/** Parse clock strings such as `01:23.45`, `01:23,450`, or `00:01:23.450`. */
export function parseClockTimestamp(raw: string): number | null {
  const trimmed = raw.trim();
  const match = trimmed.match(/^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,:](\d{1,6}))?$/);
  if (!match) {
    return null;
  }
  const hours = match[1] ? Number.parseInt(match[1], 10) : 0;
  const mins = Number.parseInt(match[2]!, 10);
  const secs = Number.parseInt(match[3]!, 10);
  const frac = parseFraction(match[4]);
  if (!Number.isFinite(hours) || !Number.isFinite(mins) || !Number.isFinite(secs)) {
    return null;
  }
  return hours * 3600 + mins * 60 + secs + frac;
}

function stripHtmlMarkup(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[^>]+>/g, '')
    .replace(/\{\\[^}]*\}/g, '')
    .trim();
}

function finalizeCues(rawCues: Omit<LyricCue, 'id'>[], trackDuration = 0): LyricCue[] {
  const filtered = rawCues
    .filter((c) => c.text.trim().length > 0 && Number.isFinite(c.startTime))
    .sort((a, b) => a.startTime - b.startTime);

  return filtered.map((cue, index) => {
    const startTime = Math.max(0, cue.startTime);
    const nextStart = filtered[index + 1]?.startTime;
    let endTime = cue.endTime;

    if (!Number.isFinite(endTime) || endTime <= startTime) {
      if (nextStart !== undefined && nextStart > startTime) {
        endTime = Math.min(nextStart, startTime + 10);
      } else if (trackDuration > startTime + 0.5) {
        endTime = Math.min(trackDuration, startTime + 5);
      } else {
        endTime = startTime + 4;
      }
    }

    let words = cue.words;
    if (words && words.length > 0) {
      words = words
        .filter((w) => w.text.length > 0)
        .map((w, wIdx, arr) => {
          const wStart = Math.max(startTime, w.startTime);
          const nextWordStart = arr[wIdx + 1]?.startTime;
          const hasExplicitEnd = Number.isFinite(w.endTime) && w.endTime >= wStart;
          const wEnd = hasExplicitEnd
            ? w.endTime
            : nextWordStart !== undefined && nextWordStart > wStart
              ? nextWordStart
              : endTime;
          return {
            text: w.text,
            startTime: wStart,
            endTime: Math.max(wStart + 0.02, Math.min(endTime, wEnd)),
          };
        });
    }

    return {
      id: index + 1,
      startTime,
      endTime: Math.max(startTime + 0.15, endTime),
      text: cue.text.trim(),
      words: words && words.length > 0 ? words : undefined,
    };
  });
}

/** Detect lyric format automatically from filename extension or raw text contents. */
export function detectLyricFormat(rawText: string, fileName?: string): DetectedLyricFormat {
  const lowerName = fileName?.toLowerCase();
  if (lowerName?.endsWith('.lyricsfile.yaml') || lowerName?.endsWith('.lyricsfile.yml')) {
    return 'lyricsfile';
  }
  const ext = lowerName?.split('.').pop();
  if (ext === 'yaml' || ext === 'yml') return 'lyricsfile';
  if (ext === 'lrc') return 'lrc';
  if (ext === 'srt') return 'srt';
  if (ext === 'vtt') return 'vtt';
  if (ext === 'ass' || ext === 'ssa') return 'ass';
  if (ext === 'json') return 'json';

  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return 'txt';
  }
  if (/^WEBVTT\b/i.test(trimmed)) {
    return 'vtt';
  }
  if (/^\[Script Info\]/im.test(trimmed) || /^Dialogue:\s*\d+,/im.test(trimmed)) {
    return 'ass';
  }
  if (
    /^\d{1,2}:\d{2}:\d{2}[.,]\d{2,3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[.,]\d{2,3}/m.test(trimmed) ||
    /^\d{1,2}:\d{2}[.,]\d{2,3}\s*-->\s*\d{1,2}:\d{2}[.,]\d{2,3}/m.test(trimmed)
  ) {
    return 'srt';
  }
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[{') && trimmed.endsWith(']'))
  ) {
    return 'json';
  }
  if (
    /^\s*(?:---+\s*\n\s*)?(?:version:\s*['"]?1(?:\.\d+)?['"]?|metadata:\s*(?:#.*)?$|lines:\s*(?:#.*)?$)/m.test(
      trimmed,
    ) &&
    (/^\s*lines:\s*$/m.test(trimmed) ||
      /^\s*plain:\s*/m.test(trimmed) ||
      /\bstart_ms:\s*\d+/m.test(trimmed))
  ) {
    return 'lyricsfile';
  }
  if (/\[\d{1,3}:\d{2}(?:[:.]\d{1,3})?\]/.test(trimmed)) {
    return 'lrc';
  }
  return 'txt';
}

function parseEnhancedLrcWords(
  payload: string,
  lineStartTime: number,
  offsetDeltaSec: number,
): { plainText: string; words?: LyricWordToken[] } {
  const tagRegex = /<(\d{1,3}):(\d{2})(?:[:.](\d{1,3}))?>/g;
  const matches = Array.from(payload.matchAll(tagRegex));
  if (matches.length === 0) {
    return { plainText: payload.trim() };
  }

  const words: LyricWordToken[] = [];
  const plainParts: string[] = [];

  for (let i = 0; i < matches.length; i++) {
    const match = matches[i]!;
    const nextMatch = matches[i + 1];
    const startIdx = (match.index ?? 0) + match[0].length;
    const endIdx = nextMatch?.index ?? payload.length;
    const chunk = payload.slice(startIdx, endIdx).replace(/^\s+/, '');
    const mins = Number.parseInt(match[1]!, 10);
    const secs = Number.parseInt(match[2]!, 10);
    const frac = parseFraction(match[3]);
    const tokenStart = Math.max(lineStartTime, mins * 60 + secs + frac - offsetDeltaSec);
    if (chunk.length > 0) {
      plainParts.push(chunk.trimEnd());
      words.push({
        text: chunk.trimEnd(),
        startTime: tokenStart,
        endTime: tokenStart + 0.35,
      });
    } else if (words.length > 0) {
      // Closing timestamp tag caps the end time of the preceding word cleanly
      const prev = words[words.length - 1]!;
      prev.endTime = Math.max(prev.startTime + 0.05, tokenStart);
    }
  }

  const plainText = plainParts.join(' ').replace(/\s+/g, ' ').trim();
  return { plainText, words: words.length > 0 ? words : undefined };
}

function parseLrc(rawText: string, trackDuration: number): ParsedLyricsResult {
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:[:.](\d{1,3}))?\]/g;
  const offsetMatch = rawText.match(/\[offset:\s*([+-]?\d+)\s*\]/i);
  const offsetDeltaSec = offsetMatch ? Number.parseInt(offsetMatch[1]!, 10) / 1000 : 0;

  const rawCues: Omit<LyricCue, 'id'>[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    const timestamps: number[] = [];
    let lastIndex = 0;
    for (const m of trimmed.matchAll(tagRegex)) {
      const mins = Number.parseInt(m[1]!, 10);
      const secs = Number.parseInt(m[2]!, 10);
      const frac = parseFraction(m[3]);
      timestamps.push(Math.max(0, mins * 60 + secs + frac - offsetDeltaSec));
      lastIndex = (m.index ?? 0) + m[0].length;
    }
    if (timestamps.length === 0) {
      continue;
    }
    const payload = trimmed.slice(lastIndex).trim();
    if (!payload) {
      continue;
    }
    for (const startTime of timestamps) {
      const parsedPayload = parseEnhancedLrcWords(payload, startTime, offsetDeltaSec);
      if (parsedPayload.plainText) {
        rawCues.push({
          startTime,
          endTime: Number.NaN,
          text: parsedPayload.plainText,
          words: timestamps.length === 1 ? parsedPayload.words : undefined,
        });
      }
    }
  }

  const cues = finalizeCues(rawCues, trackDuration);
  const warnings = cues.length === 0 ? ['No valid [mm:ss.xx] timestamp lines found in LRC.'] : [];
  return { format: 'lrc', cues, warnings };
}

function parseVttInlineWords(
  payload: string,
  cueStartTime: number,
): {
  text: string;
  words?: LyricWordToken[];
} {
  const cleanLine = payload.replace(/<\/?(?:c|v|i|b|u)(?:[.\s][^>]*)?>/gi, '');
  const tsRegex = /<(\d{1,2}:)?(\d{2}):(\d{2}(?:\.\d{1,3})?)>/g;
  const matches = Array.from(cleanLine.matchAll(tsRegex));
  if (matches.length === 0) {
    return { text: stripHtmlMarkup(payload) };
  }

  const words: LyricWordToken[] = [];
  const plainParts: string[] = [];

  const firstIndex = matches[0]?.index ?? 0;
  const prefix = stripHtmlMarkup(cleanLine.slice(0, firstIndex));
  if (prefix) {
    plainParts.push(prefix);
    words.push({ text: prefix, startTime: cueStartTime, endTime: cueStartTime + 0.3 });
  }

  for (let i = 0; i < matches.length; i++) {
    const m = matches[i]!;
    const next = matches[i + 1];
    const tsStr = `${m[1] ?? ''}${m[2]}:${m[3]}`;
    const startTime = parseClockTimestamp(tsStr) ?? cueStartTime;
    const chunkStart = (m.index ?? 0) + m[0].length;
    const chunkEnd = next?.index ?? cleanLine.length;
    const textChunk = stripHtmlMarkup(cleanLine.slice(chunkStart, chunkEnd));
    if (textChunk) {
      plainParts.push(textChunk);
      words.push({ text: textChunk, startTime, endTime: startTime + 0.35 });
    }
  }

  return {
    text: plainParts.join(' ').replace(/\s+/g, ' ').trim(),
    words: words.length > 0 ? words : undefined,
  };
}

function parseSrtOrVtt(
  rawText: string,
  expectedFormat: 'srt' | 'vtt',
  trackDuration: number,
): ParsedLyricsResult {
  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const blocks = normalized.split(/\n\s*\n/);
  const rawCues: Omit<LyricCue, 'id'>[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      continue;
    }
    const header = lines[0]!.trim();
    if (/^(?:WEBVTT|NOTE|STYLE|REGION)\b/i.test(header)) {
      continue;
    }

    const tsLineIdx = lines.findIndex((l) => l.includes('-->'));
    if (tsLineIdx === -1) {
      continue;
    }
    const tsLine = lines[tsLineIdx]!;
    const tsMatch = tsLine.match(/(\d[\d:.,]*)\s*-->\s*(\d[\d:.,]*)/);
    if (!tsMatch) {
      continue;
    }
    const startTime = parseClockTimestamp(tsMatch[1]!);
    const endTime = parseClockTimestamp(tsMatch[2]!);
    if (startTime === null || endTime === null) {
      continue;
    }

    const bodyRaw = lines
      .slice(tsLineIdx + 1)
      .join('\n')
      .trim();
    if (!bodyRaw) {
      continue;
    }

    const parsedBody =
      expectedFormat === 'vtt'
        ? parseVttInlineWords(bodyRaw, startTime)
        : { text: stripHtmlMarkup(bodyRaw), words: undefined };

    if (parsedBody.text) {
      rawCues.push({
        startTime,
        endTime: Math.max(startTime + 0.2, endTime),
        text: parsedBody.text,
        words: parsedBody.words,
      });
    }
  }

  const cues = finalizeCues(rawCues, trackDuration);
  const warnings =
    cues.length === 0 ? [`No valid ${expectedFormat.toUpperCase()} timestamp blocks found.`] : [];
  return { format: expectedFormat, cues, warnings };
}

function parseAss(rawText: string, trackDuration: number): ParsedLyricsResult {
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  let columns = [
    'Layer',
    'Start',
    'End',
    'Style',
    'Name',
    'MarginL',
    'MarginR',
    'MarginV',
    'Effect',
    'Text',
  ];
  let inEvents = false;
  const rawCues: Omit<LyricCue, 'id'>[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }
    if (trimmed.startsWith('[')) {
      inEvents = /^\[Events\]$/i.test(trimmed);
      continue;
    }
    if (/^Format:/i.test(trimmed) && (inEvents || /Start/i.test(trimmed))) {
      columns = trimmed
        .slice(trimmed.indexOf(':') + 1)
        .split(',')
        .map((c) => c.trim());
      continue;
    }
    if (!/^Dialogue:/i.test(trimmed)) {
      continue;
    }

    const payload = trimmed.slice(trimmed.indexOf(':') + 1).trimStart();
    const parts: string[] = [];
    let startPos = 0;
    for (let i = 0; i < columns.length - 1; i++) {
      const commaIdx = payload.indexOf(',', startPos);
      if (commaIdx === -1) {
        break;
      }
      parts.push(payload.slice(startPos, commaIdx).trim());
      startPos = commaIdx + 1;
    }
    parts.push(payload.slice(startPos));

    const startIdx = columns.findIndex((c) => /^Start$/i.test(c));
    const endIdx = columns.findIndex((c) => /^End$/i.test(c));
    const textIdx = columns.findIndex((c) => /^Text$/i.test(c));
    if (startIdx === -1 || endIdx === -1 || textIdx === -1) {
      continue;
    }

    const startTime = parseClockTimestamp(parts[startIdx] ?? '');
    const endTime = parseClockTimestamp(parts[endIdx] ?? '');
    if (startTime === null || endTime === null) {
      continue;
    }

    const rawDialogue = (parts[textIdx] ?? '').replace(/\\[Nn]/g, '\n');
    const karaokeRegex = /\{\\(?:k|kf|ko)(\d+)\}([^{]*)/gi;
    const kMatches = Array.from(rawDialogue.matchAll(karaokeRegex));

    let words: LyricWordToken[] | undefined;
    if (kMatches.length > 0) {
      words = [];
      let cursor = startTime;
      for (const km of kMatches) {
        const durSec = Math.max(0.05, Number.parseInt(km[1]!, 10) / 100);
        const tokenText = km[2]!.replace(/\{\\[^}]*\}/g, '').trim();
        if (tokenText) {
          words.push({ text: tokenText, startTime: cursor, endTime: cursor + durSec });
        }
        cursor += durSec;
      }
    }

    const cleanText = rawDialogue.replace(/\{[^}]*\}/g, '').trim();
    if (cleanText) {
      rawCues.push({
        startTime,
        endTime: Math.max(startTime + 0.2, endTime),
        text: cleanText,
        words: words && words.length > 0 ? words : undefined,
      });
    }
  }

  const cues = finalizeCues(rawCues, trackDuration);
  const warnings = cues.length === 0 ? ['No valid ASS/SSA Dialogue entries found.'] : [];
  return { format: 'ass', cues, warnings };
}

function parseJsonTimeValue(
  entry: Record<string, unknown>,
  secKey: string,
  msKey: string,
): number | null {
  const secVal = entry[secKey];
  if (typeof secVal === 'number' && Number.isFinite(secVal)) {
    return secVal;
  }
  if (typeof secVal === 'string') {
    const parsedClock = parseClockTimestamp(secVal);
    if (parsedClock !== null) {
      return parsedClock;
    }
    const num = Number(secVal);
    if (Number.isFinite(num)) {
      return num;
    }
  }
  const msVal = entry[msKey];
  if (typeof msVal === 'number' && Number.isFinite(msVal)) {
    return msVal / 1000;
  }
  if (typeof msVal === 'string') {
    const num = Number(msVal);
    if (Number.isFinite(num)) {
      return num / 1000;
    }
  }
  return null;
}

function parseJsonLyrics(rawText: string, trackDuration: number): ParsedLyricsResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { format: 'json', cues: [], warnings: ['Invalid JSON syntax in lyrics input.'] };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const candidate = obj.lines ?? obj.cues ?? obj.lyrics ?? obj.syncedLyrics;
    if (Array.isArray(candidate)) {
      items = candidate;
    }
  }

  if (!items) {
    return {
      format: 'json',
      cues: [],
      warnings: ['JSON lyrics must be an array or an object with a lines/cues/lyrics array.'],
    };
  }

  const rawCues: Omit<LyricCue, 'id'>[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const entry = item as Record<string, unknown>;
    const startTime =
      parseJsonTimeValue(entry, 'startTime', 'startTimeMs') ??
      parseJsonTimeValue(entry, 'start', 'startMs') ??
      parseJsonTimeValue(entry, 'time', 'timeMs');
    if (startTime === null) {
      continue;
    }
    const endTime =
      parseJsonTimeValue(entry, 'endTime', 'endTimeMs') ??
      parseJsonTimeValue(entry, 'end', 'endMs') ??
      Number.NaN;

    let words: LyricWordToken[] | undefined;
    let text = typeof entry.text === 'string' ? entry.text.trim() : '';
    if (!text && typeof entry.words === 'string') {
      text = entry.words.trim();
    }
    if (Array.isArray(entry.words)) {
      const tokens: LyricWordToken[] = [];
      for (const wItem of entry.words) {
        if (!wItem || typeof wItem !== 'object') {
          continue;
        }
        const wRec = wItem as Record<string, unknown>;
        const wText =
          typeof wRec.text === 'string'
            ? wRec.text.trim()
            : typeof wRec.words === 'string'
              ? wRec.words.trim()
              : '';
        const wStart =
          parseJsonTimeValue(wRec, 'startTime', 'startTimeMs') ??
          parseJsonTimeValue(wRec, 'start', 'startMs') ??
          parseJsonTimeValue(wRec, 'time', 'timeMs');
        const wEnd =
          parseJsonTimeValue(wRec, 'endTime', 'endTimeMs') ??
          parseJsonTimeValue(wRec, 'end', 'endMs') ??
          Number.NaN;
        if (wText && wStart !== null) {
          tokens.push({ text: wText, startTime: wStart, endTime: wEnd });
        }
      }
      if (tokens.length > 0) {
        words = tokens;
        if (!text) {
          text = tokens.map((t) => t.text).join(' ');
        }
      }
    }

    if (text) {
      rawCues.push({ startTime, endTime, text, words });
    }
  }

  const cues = finalizeCues(rawCues, trackDuration);
  const warnings = cues.length === 0 ? ['No timed cues found in JSON lyrics payload.'] : [];
  return { format: 'json', cues, warnings };
}

function parsePlainTextLyrics(rawText: string, trackDuration: number): ParsedLyricsResult {
  const lines = rawText
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { format: 'txt', cues: [], warnings: [] };
  }

  const fallbackTotal = lines.length * 3.5;
  const usableDuration = trackDuration > 2 ? trackDuration : fallbackTotal;
  const leadIn = trackDuration > 4 ? Math.min(2, usableDuration * 0.04) : 0.4;
  const leadOut = trackDuration > 4 ? usableDuration * 0.94 : usableDuration;
  const span = Math.max(lines.length * 1.1, leadOut - leadIn);
  const step = span / lines.length;

  const cues: LyricCue[] = lines.map((text, idx) => ({
    id: idx + 1,
    startTime: leadIn + idx * step,
    endTime: leadIn + (idx + 1) * step,
    text,
  }));

  return { format: 'txt', cues, warnings: [] };
}

type YamlValue = string | number | boolean | null | YamlValue[] | { [key: string]: YamlValue };

interface YamlRawLine {
  lineNumber: number;
  indent: number;
  raw: string;
}

function stripYamlComment(text: string): string {
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote === "'") {
      if (ch === "'") {
        if (text[i + 1] === "'") {
          i++;
        } else {
          quote = null;
        }
      }
    } else if (quote === '"') {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        quote = null;
      }
    } else {
      if (ch === "'" || ch === '"') {
        quote = ch;
      } else if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]!))) {
        return text.slice(0, i).trimEnd();
      }
    }
  }
  return text.trimEnd();
}

function findUnquotedColon(text: string): number {
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quote === "'") {
      if (ch === "'") {
        if (text[i + 1] === "'") i++;
        else quote = null;
      }
    } else if (quote === '"') {
      if (ch === '\\') i++;
      else if (ch === '"') quote = null;
    } else {
      if (ch === "'" || ch === '"') quote = ch;
      else if (ch === ':' && (i + 1 === text.length || /\s/.test(text[i + 1]!))) {
        return i;
      }
    }
  }
  return -1;
}

function parseYamlScalar(rawToken: string): YamlValue {
  const s = rawToken.trim();
  if (!s || s === 'null' || s === '~') {
    return null;
  }
  if (s.startsWith('&') || s.startsWith('*')) {
    throw new Error('YAML anchors and aliases are not permitted in Lyricsfile documents.');
  }
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (/^[+-]?\d+$/.test(s)) {
    const num = Number.parseInt(s, 10);
    if (Number.isSafeInteger(num)) {
      return num;
    }
  }
  if (s.startsWith("'") && s.endsWith("'") && s.length >= 2) {
    return s.slice(1, -1).replace(/''/g, "'");
  }
  if (s.startsWith('"') && s.endsWith('"') && s.length >= 2) {
    return s
      .slice(1, -1)
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\r/g, '\r')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  if ((s.startsWith('[') && s.endsWith(']')) || (s.startsWith('{') && s.endsWith('}'))) {
    try {
      return JSON.parse(s) as YamlValue;
    } catch {
      return s;
    }
  }
  return s;
}

function unquoteYamlKey(rawKey: string): string {
  const parsed = parseYamlScalar(rawKey);
  return typeof parsed === 'string' ? parsed : String(parsed);
}

function isYamlSequenceItem(content: string): boolean {
  return content === '-' || /^-\s+/.test(content);
}

function readBlockScalar(
  rawLines: string[],
  startLineIdx: number,
  parentIndent: number,
  styleHeader: string,
): { text: string; nextIdx: number } {
  const isFolded = styleHeader.startsWith('>');
  const chomp = styleHeader.includes('-') ? 'strip' : styleHeader.includes('+') ? 'keep' : 'clip';
  const collected: string[] = [];
  let blockIndent: number | null = null;
  let i = startLineIdx;

  while (i < rawLines.length) {
    const line = rawLines[i]!;
    if (line.trim().length === 0) {
      collected.push('');
      i++;
      continue;
    }
    const leading = line.match(/^ */)![0].length;
    if (leading <= parentIndent) {
      break;
    }
    if (blockIndent === null) {
      blockIndent = leading;
    }
    if (leading < blockIndent) {
      break;
    }
    collected.push(line.slice(blockIndent));
    i++;
  }

  let body = isFolded ? collected.join(' ') : collected.join('\n');
  if (chomp === 'strip') {
    body = body.replace(/\n+$/, '');
  } else if (chomp === 'clip') {
    body = body.replace(/\n+$/, '');
  }
  return { text: body, nextIdx: i };
}

function parseLyricsfileYamlDocument(rawText: string): {
  doc: YamlValue;
  warnings: string[];
} {
  if (rawText.length > 2_000_000) {
    return { doc: null, warnings: ['Lyricsfile document exceeds 2 MB safety limit.'] };
  }

  const normalized = rawText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const rawLines = normalized.split('\n');
  const tokens: YamlRawLine[] = [];
  const warnings: string[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i]!;
    if (/^\t+/.test(raw)) {
      return {
        doc: null,
        warnings: [`Line ${i + 1}: YAML indentation must use spaces, not tabs.`],
      };
    }
    const indent = raw.match(/^ */)![0].length;
    const stripped = stripYamlComment(raw.slice(indent));
    if (!stripped) {
      continue;
    }
    if (stripped === '---' && tokens.length === 0) {
      continue;
    }
    if (stripped === '---' || stripped === '...') {
      if (tokens.length > 0 && stripped === '---') {
        warnings.push('Multiple YAML documents detected; only the first document is read.');
      }
      break;
    }
    tokens.push({ lineNumber: i + 1, indent, raw: stripped });
  }

  if (tokens.length === 0) {
    return { doc: null, warnings };
  }

  const lineIndexByNum = new Map<number, number>();
  for (let i = 0; i < tokens.length; i++) {
    lineIndexByNum.set(tokens[i]!.lineNumber, i);
  }

  function advanceAfterRawLine(nextRawLineIdx: number): number {
    for (let j = nextRawLineIdx; j < rawLines.length; j++) {
      const idx = lineIndexByNum.get(j + 1);
      if (idx !== undefined) {
        return idx;
      }
    }
    return tokens.length;
  }

  function parseBlock(idx: number, minIndent: number, depth: number): [YamlValue, number] {
    if (depth > 16) {
      throw new Error('YAML nesting depth exceeds maximum allowed limit.');
    }
    if (idx >= tokens.length) {
      return [null, idx];
    }
    const first = tokens[idx]!;
    if (first.indent < minIndent) {
      return [null, idx];
    }
    if (isYamlSequenceItem(first.raw)) {
      return parseSequence(idx, first.indent, depth);
    }
    if (findUnquotedColon(first.raw) !== -1) {
      return parseMapping(idx, first.indent, depth);
    }
    return [parseYamlScalar(first.raw), idx + 1];
  }

  function parseSequence(idx: number, seqIndent: number, depth: number): [YamlValue[], number] {
    const items: YamlValue[] = [];
    let cursor = idx;

    while (cursor < tokens.length) {
      const line = tokens[cursor]!;
      if (line.indent < seqIndent || line.indent !== seqIndent || !isYamlSequenceItem(line.raw)) {
        break;
      }
      const afterDash = line.raw.slice(1).trimStart();
      const childMapIndent = line.indent + (line.raw.length - afterDash.length);

      if (!afterDash) {
        const [nestedVal, nextCursor] = parseBlock(cursor + 1, seqIndent + 1, depth + 1);
        items.push(nestedVal);
        cursor = nextCursor;
        continue;
      }

      if (/^[|>][+-]?\d*$/.test(afterDash)) {
        const block = readBlockScalar(rawLines, line.lineNumber, seqIndent, afterDash);
        items.push(block.text);
        cursor = advanceAfterRawLine(block.nextIdx);
        continue;
      }

      if (findUnquotedColon(afterDash) !== -1) {
        const [entryObj, nextCursor] = parseMappingFromFirstLine(
          afterDash,
          line.lineNumber,
          cursor + 1,
          childMapIndent,
          depth + 1,
        );
        items.push(entryObj);
        cursor = nextCursor;
        continue;
      }

      items.push(parseYamlScalar(afterDash));
      cursor++;
    }

    return [items, cursor];
  }

  function parseMappingEntry(
    content: string,
    rawLineNumber: number,
    nextTokenCursor: number,
    mapIndent: number,
    depth: number,
  ): { key: string; value: YamlValue; nextCursor: number } {
    const colonIdx = findUnquotedColon(content);
    const key = unquoteYamlKey(content.slice(0, colonIdx).trim());
    const valPart = content.slice(colonIdx + 1).trim();

    if (!valPart) {
      const nextTok = tokens[nextTokenCursor];
      if (
        nextTok &&
        ((isYamlSequenceItem(nextTok.raw) && nextTok.indent >= mapIndent) ||
          nextTok.indent > mapIndent)
      ) {
        const minChildIndent = isYamlSequenceItem(nextTok.raw) ? nextTok.indent : mapIndent + 1;
        const [childVal, nextCursor] = parseBlock(nextTokenCursor, minChildIndent, depth + 1);
        return { key, value: childVal, nextCursor };
      }
      return { key, value: null, nextCursor: nextTokenCursor };
    }

    if (/^[|>][+-]?\d*$/.test(valPart)) {
      const block = readBlockScalar(rawLines, rawLineNumber, mapIndent, valPart);
      return { key, value: block.text, nextCursor: advanceAfterRawLine(block.nextIdx) };
    }

    return { key, value: parseYamlScalar(valPart), nextCursor: nextTokenCursor };
  }

  function parseMappingFromFirstLine(
    firstContent: string,
    firstLineNum: number,
    nextTokenIdx: number,
    mapIndent: number,
    depth: number,
  ): [{ [key: string]: YamlValue }, number] {
    const obj: { [key: string]: YamlValue } = {};
    const seenKeys = new Set<string>();

    const firstParsed = parseMappingEntry(
      firstContent,
      firstLineNum,
      nextTokenIdx,
      mapIndent,
      depth,
    );
    seenKeys.add(firstParsed.key);
    obj[firstParsed.key] = firstParsed.value;
    let cursor = firstParsed.nextCursor;

    while (cursor < tokens.length) {
      const line = tokens[cursor]!;
      if (line.indent !== mapIndent || isYamlSequenceItem(line.raw)) {
        break;
      }
      if (findUnquotedColon(line.raw) === -1) {
        break;
      }
      const parsed = parseMappingEntry(line.raw, line.lineNumber, cursor + 1, mapIndent, depth);
      if (seenKeys.has(parsed.key)) {
        throw new Error(`Duplicate YAML key "${parsed.key}" at line ${line.lineNumber}.`);
      }
      seenKeys.add(parsed.key);
      obj[parsed.key] = parsed.value;
      cursor = parsed.nextCursor;
    }

    return [obj, cursor];
  }

  function parseMapping(idx: number, mapIndent: number, depth: number): [YamlValue, number] {
    const first = tokens[idx]!;
    return parseMappingFromFirstLine(first.raw, first.lineNumber, idx + 1, mapIndent, depth);
  }

  try {
    const [root] = parseBlock(0, 0, 0);
    return { doc: root, warnings };
  } catch (err) {
    return {
      doc: null,
      warnings: [err instanceof Error ? err.message : 'Failed to parse YAML document.'],
    };
  }
}

function parseLyricsfileYaml(rawText: string, trackDuration: number): ParsedLyricsResult {
  const { doc, warnings } = parseLyricsfileYamlDocument(rawText);
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    return {
      format: 'lyricsfile',
      cues: [],
      warnings:
        warnings.length > 0
          ? warnings
          : ['Lyricsfile document must contain a top-level YAML mapping.'],
    };
  }

  const root = doc as Record<string, YamlValue>;
  const versionVal = root.version;
  if (versionVal !== undefined && String(versionVal) !== '1.0') {
    warnings.push(`Unsupported Lyricsfile version "${String(versionVal)}" (expected "1.0").`);
    return { format: 'lyricsfile', cues: [], warnings };
  }

  const meta =
    root.metadata && typeof root.metadata === 'object' && !Array.isArray(root.metadata)
      ? (root.metadata as Record<string, YamlValue>)
      : null;

  const durationFromMeta =
    meta && typeof meta.duration_ms === 'number' && meta.duration_ms >= 0
      ? meta.duration_ms / 1000
      : 0;
  const effectiveDuration = trackDuration > 0 ? trackDuration : durationFromMeta;

  if (meta?.instrumental === true) {
    return {
      format: 'lyricsfile',
      cues: [],
      warnings: ['Lyricsfile marks this track as instrumental.'],
    };
  }

  const rawLinesSeq = Array.isArray(root.lines) ? root.lines : null;
  const rawCues: Omit<LyricCue, 'id'>[] = [];

  if (rawLinesSeq) {
    for (const entry of rawLinesSeq) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        continue;
      }
      const lineMap = entry as Record<string, YamlValue>;
      const startMs = lineMap.start_ms;
      if (typeof startMs !== 'number' || !Number.isFinite(startMs) || startMs < 0) {
        continue;
      }

      const startTime = startMs / 1000;
      const endMs = lineMap.end_ms;
      let endTime = Number.NaN;
      if (typeof endMs === 'number' && Number.isFinite(endMs)) {
        if (endMs < startMs) {
          warnings.push(`Line at ${startMs}ms has end_ms < start_ms; clamped cleanly.`);
        }
        endTime = Math.max(startTime + 0.15, endMs / 1000);
      }

      let words: LyricWordToken[] | undefined;
      if (Array.isArray(lineMap.words) && lineMap.words.length > 0) {
        const parsedWords: LyricWordToken[] = [];
        for (const wNode of lineMap.words) {
          if (!wNode || typeof wNode !== 'object' || Array.isArray(wNode)) {
            continue;
          }
          const wMap = wNode as Record<string, YamlValue>;
          const wText = typeof wMap.text === 'string' ? wMap.text : '';
          const wStartMs = wMap.start_ms;
          const wEndMs = wMap.end_ms;
          if (
            !wText ||
            typeof wStartMs !== 'number' ||
            !Number.isFinite(wStartMs) ||
            wStartMs < 0
          ) {
            continue;
          }
          const wStart = wStartMs / 1000;
          const wEnd =
            typeof wEndMs === 'number' && Number.isFinite(wEndMs) && wEndMs >= wStartMs
              ? wEndMs / 1000
              : Number.NaN;
          parsedWords.push({
            text: wText,
            startTime: wStart,
            endTime: wEnd,
          });
        }
        if (parsedWords.length > 0) {
          words = parsedWords;
        }
      }

      const explicitText = typeof lineMap.text === 'string' ? lineMap.text.trim() : '';
      const fallbackText = words
        ? words
            .map((w) => w.text)
            .join('')
            .trim()
        : '';
      const text = explicitText || fallbackText;
      if (text) {
        rawCues.push({ startTime, endTime, text, words });
      }
    }
  }

  if (rawCues.length > 0) {
    return {
      format: 'lyricsfile',
      cues: finalizeCues(rawCues, effectiveDuration),
      warnings,
    };
  }

  if (typeof root.plain === 'string' && root.plain.trim()) {
    const plainFallback = parsePlainTextLyrics(root.plain, effectiveDuration);
    return {
      format: 'lyricsfile',
      cues: plainFallback.cues,
      warnings,
    };
  }

  return {
    format: 'lyricsfile',
    cues: [],
    warnings:
      warnings.length > 0
        ? warnings
        : ['No valid lines or plain lyrics block found in Lyricsfile.'],
  };
}

/** Parse lyric text across Lyricsfile YAML, LRC, SRT, WebVTT, ASS/SSA, JSON, or plain-text formats. */
export function parseLyricsText(
  rawText: string,
  format: LyricFormatId = 'auto',
  trackDuration = 0,
  fileName?: string,
): ParsedLyricsResult {
  const resolvedFormat: DetectedLyricFormat =
    format === 'auto' ? detectLyricFormat(rawText, fileName) : format;

  if (!rawText.trim()) {
    return { format: resolvedFormat, cues: [], warnings: [] };
  }

  switch (resolvedFormat) {
    case 'lyricsfile':
      return parseLyricsfileYaml(rawText, trackDuration);
    case 'lrc':
      return parseLrc(rawText, trackDuration);
    case 'srt':
      return parseSrtOrVtt(rawText, 'srt', trackDuration);
    case 'vtt':
      return parseSrtOrVtt(rawText, 'vtt', trackDuration);
    case 'ass':
      return parseAss(rawText, trackDuration);
    case 'json':
      return parseJsonLyrics(rawText, trackDuration);
    case 'txt':
    default:
      return parsePlainTextLyrics(rawText, trackDuration);
  }
}

const PARSE_CACHE = new Map<string, ParsedLyricsResult>();

/** Bounded memoized parse for 60fps canvas rendering and multi-worker video export. */
export function parseLyricsCached(
  rawText: string,
  format: LyricFormatId,
  trackDuration: number,
): ParsedLyricsResult {
  const roundedDur = Math.round(Math.max(0, trackDuration) * 10);
  const key = `${format}\0${roundedDur}\0${rawText}`;
  const hit = PARSE_CACHE.get(key);
  if (hit) {
    return hit;
  }
  const parsed = parseLyricsText(rawText, format, trackDuration);
  if (PARSE_CACHE.size >= 16) {
    const oldestKey = PARSE_CACHE.keys().next().value;
    if (oldestKey !== undefined) {
      PARSE_CACHE.delete(oldestKey);
    }
  }
  PARSE_CACHE.set(key, parsed);
  return parsed;
}

export interface ActiveLyricState {
  activeIndex: number;
  activeIndices: number[];
  nextIndex: number;
  adjustedTime: number;
}

/** Resolve active (including overlapping) and upcoming cue indices deterministically. */
export function resolveActiveLyricFrame(
  cues: LyricCue[],
  currentTime: number,
  timeOffset: number,
): ActiveLyricState {
  const adjustedTime = currentTime + timeOffset;
  let activeIndex = -1;
  const activeIndices: number[] = [];
  let nextIndex = cues.length;

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i]!;
    if (cue.startTime <= adjustedTime && adjustedTime < cue.endTime) {
      activeIndex = i;
      activeIndices.push(i);
    } else if (cue.startTime > adjustedTime && nextIndex === cues.length) {
      nextIndex = i;
    }
  }

  return { activeIndex, activeIndices, nextIndex, adjustedTime };
}
