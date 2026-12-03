import { AudioSample, AudioSampleSource, BufferTarget, Output, WavOutputFormat } from 'mediabunny';

export interface DemoAssetBundle {
  audioFile: File;
  coverDataUrl: string;
  title: string;
  artist: string;
}

/**
 * Generates an atmospheric synthwave demo audio file encoded directly via
 * Mediabunny (`WavOutputFormat` + `AudioSampleSource`) so even the built-in
 * demo exercises the Mediabunny decoding & rendering pipeline end-to-end.
 */
export async function createDemoAudioFile(durationSec = 18): Promise<File> {
  const sampleRate = 48000;
  const numberOfChannels = 2;
  const totalFrames = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(totalFrames);
  const right = new Float32Array(totalFrames);

  const bpm = 118;
  const beatDur = 60 / bpm;
  const sixteenthDur = beatDur / 4;

  // Am - F - C - G synthwave progression
  const chords = [
    [220.0, 261.63, 329.63, 440.0],
    [174.61, 220.0, 261.63, 349.23],
    [130.81, 196.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 392.0],
  ];
  const bassRoots = [55.0, 43.65, 65.41, 49.0];
  const arpPattern = [0, 1, 2, 3, 2, 1, 3, 2];

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sampleRate;
    const barPos = (t / (beatDur * 4)) % 4;
    const chordIdx = Math.floor(barPos) % chords.length;
    const chord = chords[chordIdx]!;
    const bassFreq = bassRoots[chordIdx]!;

    const beatPhase = (t % beatDur) / beatDur;
    const sixteenthIdx = Math.floor(t / sixteenthDur);
    const sixteenthPhase = (t % sixteenthDur) / sixteenthDur;

    // Punchy synth kick on every beat
    const kickEnv = Math.exp(-beatPhase * 11);
    const kickFreq = 44 + 135 * Math.exp(-beatPhase * 28);
    const kick = Math.sin(2 * Math.PI * kickFreq * (beatPhase * beatDur)) * kickEnv * 0.45;

    // Sidechain ducking against kick
    const sidechain = Math.min(1, 0.28 + beatPhase * 1.35);

    // Driving 16th-note saw/triangle bassline
    const bassPhase = (t * bassFreq) % 1;
    const bassWave = (2 * bassPhase - 1) * 0.65 + Math.sin(2 * Math.PI * bassFreq * t) * 0.35;
    const bass = bassWave * Math.exp(-sixteenthPhase * 2.2) * 0.28 * sidechain;

    // Warm stereo supersaw pad
    let padL = 0;
    let padR = 0;
    for (let v = 0; v < chord.length; v++) {
      const f = chord[v]!;
      const detune = (v - 1.5) * 0.35;
      padL += Math.sin(2 * Math.PI * (f - detune) * t) * 0.085;
      padR += Math.sin(2 * Math.PI * (f + detune) * t) * 0.085;
    }

    // Sparkly arpeggio
    const arpNote = chord[arpPattern[sixteenthIdx % arpPattern.length]!]! * 2;
    const arpEnv = Math.exp(-sixteenthPhase * 5.2);
    const arp =
      (Math.sin(2 * Math.PI * arpNote * t) + 0.35 * Math.sin(4 * Math.PI * arpNote * t)) *
      arpEnv *
      0.16;
    const pan = 0.5 + 0.38 * Math.sin(t * 1.4);

    // Crisp hi-hat offbeat
    const hatPhase = ((t + beatDur * 0.5) % beatDur) / beatDur;
    const hatNoise = Math.sin(i * 12.9898) * Math.cos(i * 78.233);
    const hat = hatNoise * Math.exp(-hatPhase * 24) * 0.09;

    // Fade in / fade out
    const fadeIn = Math.min(1, t / 0.4);
    const fadeOut = Math.min(1, (durationSec - t) / 1.2);
    const masterEnv = fadeIn * fadeOut;

    left[i] = Math.tanh((kick + bass + padL * sidechain + arp * (1 - pan) + hat) * masterEnv);
    right[i] = Math.tanh((kick + bass + padR * sidechain + arp * pan + hat) * masterEnv);
  }

  const target = new BufferTarget();
  const output = new Output({
    format: new WavOutputFormat(),
    target,
  });

  const audioSource = new AudioSampleSource({
    codec: 'pcm-s16',
  });
  output.addAudioTrack(audioSource);
  output.setMetadataTags({
    title: 'Neon Horizon (Demo Mix)',
    artist: 'BanguDevClub Synth Engine',
    album: 'MusViz Studio Sessions',
  });

  await output.start();

  const chunkFrames = 8192;
  for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
    const count = Math.min(chunkFrames, totalFrames - offset);
    const planar = new Float32Array(count * numberOfChannels);
    planar.set(left.subarray(offset, offset + count), 0);
    planar.set(right.subarray(offset, offset + count), count);

    const sample = new AudioSample({
      data: planar,
      format: 'f32-planar',
      numberOfChannels,
      sampleRate,
      numberOfFrames: count,
      timestamp: offset / sampleRate,
    });
    await audioSource.add(sample);
    sample.close();
  }

  audioSource.close();
  await output.finalize();

  const buffer = target.buffer ?? new ArrayBuffer(0);
  return new File([buffer], 'neon-horizon-demo.wav', { type: 'audio/wav' });
}

export function createDemoArtworkDataUrl(): string {
  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1e1b4b"/>
      <stop offset="48%" stop-color="#4c1d95"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fde047"/>
      <stop offset="50%" stop-color="#fb7185"/>
      <stop offset="100%" stop-color="#a855f7"/>
    </linearGradient>
    <linearGradient id="grid" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#6366f1" stop-opacity="0.1"/>
    </linearGradient>
  </defs>
  <rect width="800" height="800" fill="url(#sky)"/>
  <circle cx="400" cy="360" r="190" fill="url(#sun)"/>
  <rect y="365" width="800" height="12" fill="#2e1065" opacity="0.75"/>
  <rect y="395" width="800" height="14" fill="#2e1065" opacity="0.82"/>
  <rect y="430" width="800" height="18" fill="#1e1b4b" opacity="0.9"/>
  <path d="M0 500 L170 390 L310 475 L470 370 L640 480 L800 410 L800 800 L0 800 Z" fill="#090b16"/>
  <path d="M0 540 L800 540 M0 595 L800 595 M0 670 L800 670 M0 760 L800 760" stroke="url(#grid)" stroke-width="2"/>
  <path d="M400 500 L120 800 M400 500 L260 800 M400 500 L400 800 M400 500 L540 800 M400 500 L680 800" stroke="url(#grid)" stroke-width="2"/>
</svg>`.trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
