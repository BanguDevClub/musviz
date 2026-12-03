import { describe, expect, it, vi } from 'vitest';
import {
  ANALYSIS_BAND_COUNT,
  ANALYSIS_WAVE_POINTS,
  analyzeAudioAtTime,
  computeWaveformPeaks,
  createFftScratch,
  fftInPlace,
  getHannWindow,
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

  it('throws on non-power-of-two FFT sizes and caches symmetric Hann windows', () => {
    expect(() => fftInPlace(new Float32Array(100), new Float32Array(100))).toThrow(RangeError);
    expect(() => fftInPlace(new Float32Array(1), new Float32Array(1))).toThrow(RangeError);

    const w1 = getHannWindow(256);
    const w2 = getHannWindow(256);
    expect(w1).toBe(w2);
    expect(w1[0]).toBeCloseTo(0, 6);
    expect(w1[255]).toBeCloseTo(0, 6);
    expect(w1[128]).toBeCloseTo(1, 3);
  });

  it('separates bass energy from treble energy accurately', () => {
    const sampleRate = 48000;
    const bassPcm = synthesizeSine(80, sampleRate, 1.0);
    const treblePcm = synthesizeSine(6500, sampleRate, 1.0);

    const bassFrame = analyzeAudioAtTime(bassPcm, sampleRate, 0.5, 1.0, createFftScratch());
    const trebleFrame = analyzeAudioAtTime(treblePcm, sampleRate, 0.5, 1.0, createFftScratch());

    expect(bassFrame.bands).toHaveLength(ANALYSIS_BAND_COUNT);
    expect(bassFrame.waveform).toHaveLength(ANALYSIS_WAVE_POINTS);
    expect(bassFrame.bass).toBeGreaterThan(bassFrame.treble);
    expect(trebleFrame.treble).toBeGreaterThan(trebleFrame.bass);
  });

  it('handles edge timestamps cleanly during analysis', () => {
    const pcm = synthesizeSine(220, 48000, 0.5);
    const beforeZero = analyzeAudioAtTime(pcm, 48000, -1, 1.2);
    const beyondEnd = analyzeAudioAtTime(pcm, 48000, 10, 1.2);

    expect(beforeZero.rms).toBeGreaterThanOrEqual(0);
    expect(beyondEnd.rms).toBe(0);
    expect(beyondEnd.beat).toBeGreaterThanOrEqual(0);
  });

  it('normalizes waveform peaks into [0, 1] and handles empty inputs', () => {
    expect(computeWaveformPeaks(new Float32Array(0), 32)).toEqual(new Float32Array(32));
    expect(computeWaveformPeaks(new Float32Array(16), 0)).toEqual(new Float32Array(0));

    const pcm = synthesizeSine(440, 48000, 0.5);
    const peaks = computeWaveformPeaks(pcm, 64);
    expect(peaks).toHaveLength(64);
    const maxVal = Math.max(...peaks);
    const minVal = Math.min(...peaks);
    expect(maxVal).toBeCloseTo(1, 2);
    expect(minVal).toBeGreaterThanOrEqual(0);
  });

  it('packs and unpacks export analysis frames deterministically with progress callbacks', () => {
    const sampleRate = 48000;
    const pcm = synthesizeSine(220, sampleRate, 1.2);
    const fps = 60;
    const totalFrames = 72;
    const onProgress = vi.fn();

    const table = precomputeExportAnalysisTable(pcm, sampleRate, fps, totalFrames, 1.0, onProgress);
    const frame0 = unpackAnalysisFrame(table, 0);
    const frame45 = unpackAnalysisFrame(table, 45);
    const outOfBoundsFrame = unpackAnalysisFrame(table, 999);

    expect(frame0.bands).toHaveLength(ANALYSIS_BAND_COUNT);
    expect(frame45.waveform).toHaveLength(ANALYSIS_WAVE_POINTS);
    expect(frame45.rms).toBeGreaterThan(0.2);
    expect(frame45.rms).toBeLessThanOrEqual(1);
    expect(outOfBoundsFrame.rms).toBe(0);
    expect(onProgress).toHaveBeenCalled();
    expect(onProgress).toHaveBeenLastCalledWith(1);
  });
});
