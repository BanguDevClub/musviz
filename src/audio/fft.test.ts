import { describe, expect, it } from 'vitest';
import {
  ANALYSIS_BAND_COUNT,
  ANALYSIS_WAVE_POINTS,
  analyzeAudioAtTime,
  computeWaveformPeaks,
  fftInPlace,
  precomputeExportAnalysisTable,
  unpackAnalysisFrame,
} from './fft.ts';

function synthesizeSine(freqHz: number, sampleRate: number, durationSec: number): Float32Array {
  const length = Math.floor(sampleRate * durationSec);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    out[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate);
  }
  return out;
}

describe('FFT & audio spectrum analysis', () => {
  it('identifies the exact frequency bin of a pure sine wave', () => {
    const n = 1024;
    const sampleRate = 48000;
    const binIndex = 16;
    const freq = (binIndex * sampleRate) / n;
    const real = new Float32Array(n);
    const imag = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      real[i] = Math.sin((2 * Math.PI * freq * i) / sampleRate);
    }

    fftInPlace(real, imag);

    let peakBin = 0;
    let peakMag = -1;
    for (let k = 0; k < n / 2; k++) {
      const mag = Math.hypot(real[k]!, imag[k]!);
      if (mag > peakMag) {
        peakMag = mag;
        peakBin = k;
      }
    }

    expect(peakBin).toBe(binIndex);
  });

  it('separates bass energy from treble energy accurately', () => {
    const sampleRate = 48000;
    const bassPcm = synthesizeSine(80, sampleRate, 1.0);
    const treblePcm = synthesizeSine(6500, sampleRate, 1.0);

    const bassFrame = analyzeAudioAtTime(bassPcm, sampleRate, 0.5, 1.0);
    const trebleFrame = analyzeAudioAtTime(treblePcm, sampleRate, 0.5, 1.0);

    expect(bassFrame.bands).toHaveLength(ANALYSIS_BAND_COUNT);
    expect(bassFrame.waveform).toHaveLength(ANALYSIS_WAVE_POINTS);
    expect(bassFrame.bass).toBeGreaterThan(bassFrame.treble);
    expect(trebleFrame.treble).toBeGreaterThan(trebleFrame.bass);
  });

  it('normalizes waveform peaks into [0, 1]', () => {
    const pcm = synthesizeSine(440, 48000, 0.5);
    const peaks = computeWaveformPeaks(pcm, 64);
    expect(peaks).toHaveLength(64);
    const maxVal = Math.max(...peaks);
    const minVal = Math.min(...peaks);
    expect(maxVal).toBeCloseTo(1, 2);
    expect(minVal).toBeGreaterThanOrEqual(0);
  });

  it('packs and unpacks export analysis frames deterministically', () => {
    const sampleRate = 48000;
    const pcm = synthesizeSine(220, sampleRate, 0.5);
    const fps = 30;
    const totalFrames = 15;

    const table = precomputeExportAnalysisTable(pcm, sampleRate, fps, totalFrames, 1.0);
    const frame0 = unpackAnalysisFrame(table, 0);
    const frame7 = unpackAnalysisFrame(table, 7);

    expect(frame0.bands).toHaveLength(ANALYSIS_BAND_COUNT);
    expect(frame7.waveform).toHaveLength(ANALYSIS_WAVE_POINTS);
    expect(frame7.rms).toBeGreaterThan(0.2);
    expect(frame7.rms).toBeLessThanOrEqual(1);
  });
});
