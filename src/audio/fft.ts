/**
 * Pure TypeScript deterministic DSP & FFT analyzer for audio visualization.
 * Used identically on the main thread (live preview & scrubbing) and inside
 * Web Workers (parallel offline frame rendering).
 */

export const ANALYSIS_FFT_SIZE = 2048;
export const ANALYSIS_BAND_COUNT = 96;
export const ANALYSIS_WAVE_POINTS = 128;

export interface AudioAnalysisFrame {
  /** Normalized logarithmic spectrum bands [0..1] of length ANALYSIS_BAND_COUNT */
  bands: Float32Array;
  /** Time-domain waveform samples [-1..1] of length ANALYSIS_WAVE_POINTS */
  waveform: Float32Array;
  /** Overall RMS amplitude [0..1] */
  rms: number;
  /** Low-end bass energy [0..1] (20Hz - 200Hz) */
  bass: number;
  /** Mid-range energy [0..1] (200Hz - 2.4kHz) */
  mid: number;
  /** High-end treble energy [0..1] (2.4kHz - 14kHz) */
  treble: number;
  /** Beat transient impulse [0..1] */
  beat: number;
}

export interface FftScratch {
  real: Float32Array;
  imag: Float32Array;
  magnitudes: Float32Array;
  hann: Float32Array;
  rawBands: Float32Array;
  smoothBands: Float32Array;
  prevEnergy: number;
}

const hannCache = new Map<number, Float32Array>();

export function getHannWindow(size: number): Float32Array {
  const existing = hannCache.get(size);
  if (existing) {
    return existing;
  }
  const win = new Float32Array(size);
  const denom = Math.max(1, size - 1);
  for (let i = 0; i < size; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
  }
  hannCache.set(size, win);
  return win;
}

export function createFftScratch(fftSize = ANALYSIS_FFT_SIZE): FftScratch {
  return {
    real: new Float32Array(fftSize),
    imag: new Float32Array(fftSize),
    magnitudes: new Float32Array(fftSize / 2),
    hann: getHannWindow(fftSize),
    rawBands: new Float32Array(ANALYSIS_BAND_COUNT),
    smoothBands: new Float32Array(ANALYSIS_BAND_COUNT),
    prevEnergy: 0,
  };
}

/**
 * In-place iterative Cooley-Tukey Radix-2 FFT.
 * `real` and `imag` lengths must be a power of 2.
 */
export function fftInPlace(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  if (n <= 1 || (n & (n - 1)) !== 0) {
    throw new RangeError(`FFT length must be a power of 2, received ${n}`);
  }

  // Bit-reversal permutation
  let j = 0;
  for (let i = 1; i < n; i++) {
    let bit = n >> 1;
    while ((j & bit) !== 0) {
      j ^= bit;
      bit >>= 1;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i]!;
      real[i] = real[j]!;
      real[j] = tr;
      const ti = imag[i]!;
      imag[i] = imag[j]!;
      imag[j] = ti;
    }
  }

  // Butterfly stages
  for (let len = 2; len <= n; len <<= 1) {
    const halfLen = len >> 1;
    const angleStep = (-2 * Math.PI) / len;
    const wCosStep = Math.cos(angleStep);
    const wSinStep = Math.sin(angleStep);

    for (let start = 0; start < n; start += len) {
      let wCos = 1;
      let wSin = 0;
      for (let offset = 0; offset < halfLen; offset++) {
        const evenIdx = start + offset;
        const oddIdx = evenIdx + halfLen;

        const oddReal = real[oddIdx]!;
        const oddImag = imag[oddIdx]!;
        const tReal = wCos * oddReal - wSin * oddImag;
        const tImag = wCos * oddImag + wSin * oddReal;

        const evenReal = real[evenIdx]!;
        const evenImag = imag[evenIdx]!;

        real[oddIdx] = evenReal - tReal;
        imag[oddIdx] = evenImag - tImag;
        real[evenIdx] = evenReal + tReal;
        imag[evenIdx] = evenImag + tImag;

        const nextCos = wCos * wCosStep - wSin * wSinStep;
        wSin = wCos * wSinStep + wSin * wCosStep;
        wCos = nextCos;
      }
    }
  }
}

/**
 * Extracts raw spectral bands, waveform, and energy metrics at `timeSec` into `scratch`.
 */
export function sampleInstantSpectrum(
  monoPcm: Float32Array,
  sampleRate: number,
  timeSec: number,
  sensitivity: number,
  scratch: FftScratch,
  outWaveform: Float32Array,
): { rms: number; bass: number; mid: number; treble: number } {
  const fftSize = scratch.real.length;
  const halfFft = fftSize >> 1;
  const totalSamples = monoPcm.length;
  const centerSample = Math.floor(timeSec * sampleRate);
  const startSample = centerSample - (fftSize >> 1);

  let sumSquares = 0;
  for (let i = 0; i < fftSize; i++) {
    const idx = startSample + i;
    const sample = idx >= 0 && idx < totalSamples ? monoPcm[idx]! : 0;
    sumSquares += sample * sample;
    scratch.real[i] = sample * scratch.hann[i]!;
    scratch.imag[i] = 0;
  }

  // Extract normalized downsampled waveform centered on current playhead
  const waveWindow = Math.min(fftSize, 1536);
  const waveStart = centerSample - (waveWindow >> 1);
  const waveStep = waveWindow / outWaveform.length;
  for (let w = 0; w < outWaveform.length; w++) {
    const idx = Math.floor(waveStart + w * waveStep);
    const sample = idx >= 0 && idx < totalSamples ? monoPcm[idx]! : 0;
    outWaveform[w] = Math.max(-1, Math.min(1, sample * sensitivity));
  }

  fftInPlace(scratch.real, scratch.imag);

  const scale = 2 / fftSize;
  const minDb = -74;
  const maxDb = -10;
  const dbSpan = maxDb - minDb;

  for (let k = 0; k < halfFft; k++) {
    const re = scratch.real[k]!;
    const im = scratch.imag[k]!;
    const mag = Math.sqrt(re * re + im * im) * scale;
    const db = 20 * Math.log10(Math.max(mag, 1e-6));
    const norm = Math.max(0, Math.min(1, (db - minDb) / dbSpan));
    scratch.magnitudes[k] = Math.pow(norm, 1.18) * sensitivity;
  }

  // Logarithmic frequency mapping from 28 Hz to min(16 kHz, nyquist * 0.92)
  const nyquist = sampleRate * 0.5;
  const minFreq = 28;
  const maxFreq = Math.min(16000, nyquist * 0.92);
  const freqRatio = maxFreq / Math.max(minFreq, 1);

  let bassSum = 0;
  let bassCount = 0;
  let midSum = 0;
  let midCount = 0;
  let trebleSum = 0;
  let trebleCount = 0;

  for (let b = 0; b < ANALYSIS_BAND_COUNT; b++) {
    const f0 = minFreq * Math.pow(freqRatio, b / ANALYSIS_BAND_COUNT);
    const f1 = minFreq * Math.pow(freqRatio, (b + 1) / ANALYSIS_BAND_COUNT);
    const k0 = Math.max(1, Math.floor((f0 / nyquist) * halfFft));
    const k1 = Math.max(k0 + 1, Math.min(halfFft, Math.ceil((f1 / nyquist) * halfFft)));

    let peak = 0;
    let avg = 0;
    for (let k = k0; k < k1; k++) {
      const m = scratch.magnitudes[k]!;
      avg += m;
      if (m > peak) {
        peak = m;
      }
    }
    avg /= k1 - k0;
    const val = Math.min(1, 0.55 * peak + 0.45 * avg);
    scratch.rawBands[b] = val;

    const centerFreq = (f0 + f1) * 0.5;
    if (centerFreq < 210) {
      bassSum += val;
      bassCount++;
    } else if (centerFreq < 2500) {
      midSum += val;
      midCount++;
    } else {
      trebleSum += val;
      trebleCount++;
    }
  }

  const rms = Math.min(1, Math.sqrt(sumSquares / fftSize) * 2.8 * sensitivity);
  const bass = bassCount > 0 ? Math.min(1, bassSum / bassCount) : 0;
  const mid = midCount > 0 ? Math.min(1, midSum / midCount) : 0;
  const treble = trebleCount > 0 ? Math.min(1, trebleSum / trebleCount) : 0;

  return { rms, bass, mid, treble };
}

/**
 * Computes a deterministic smoothed audio analysis frame at `timeSec` by
 * integrating a short fixed-rate lookback window. Produces identical visuals
 * during live playback, timeline scrubbing, and parallel worker rendering.
 */
export function analyzeAudioAtTime(
  monoPcm: Float32Array,
  sampleRate: number,
  timeSec: number,
  sensitivity = 1,
  scratch: FftScratch = createFftScratch(),
): AudioAnalysisFrame {
  const bands = new Float32Array(ANALYSIS_BAND_COUNT);
  const waveform = new Float32Array(ANALYSIS_WAVE_POINTS);

  const steps = 6;
  const dt = 1 / 60;
  const attack = 0.68;
  const release = 0.24;

  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;
  let smoothRms = 0;
  let prevBass = 0;
  let beat = 0;

  for (let s = steps - 1; s >= 0; s--) {
    const t = Math.max(0, timeSec - s * dt);
    const { rms, bass, mid, treble } = sampleInstantSpectrum(
      monoPcm,
      sampleRate,
      t,
      sensitivity,
      scratch,
      waveform,
    );

    for (let b = 0; b < ANALYSIS_BAND_COUNT; b++) {
      const target = scratch.rawBands[b]!;
      const cur = s === steps - 1 ? target * 0.5 : bands[b]!;
      const rate = target > cur ? attack : release;
      bands[b] = cur + (target - cur) * rate;
    }

    smoothRms = s === steps - 1 ? rms : smoothRms + (rms - smoothRms) * 0.42;
    smoothBass = s === steps - 1 ? bass : smoothBass + (bass - smoothBass) * 0.48;
    smoothMid = s === steps - 1 ? mid : smoothMid + (mid - smoothMid) * 0.42;
    smoothTreble = s === steps - 1 ? treble : smoothTreble + (treble - smoothTreble) * 0.42;

    const delta = Math.max(0, bass - prevBass);
    beat = Math.max(beat * 0.72, Math.min(1, delta * 3.4 + Math.max(0, bass - 0.55) * 0.9));
    prevBass = smoothBass;
  }

  return {
    bands,
    waveform,
    rms: smoothRms,
    bass: smoothBass,
    mid: smoothMid,
    treble: smoothTreble,
    beat,
  };
}

/**
 * Generates a compact normalized amplitude envelope for waveform timeline scrubbing.
 */
export function computeWaveformPeaks(monoPcm: Float32Array, bucketCount: number): Float32Array {
  const peaks = new Float32Array(bucketCount);
  if (monoPcm.length === 0 || bucketCount <= 0) {
    return peaks;
  }
  const stride = monoPcm.length / bucketCount;
  let maxPeak = 1e-6;

  for (let i = 0; i < bucketCount; i++) {
    const start = Math.floor(i * stride);
    const end = Math.min(monoPcm.length, Math.max(start + 1, Math.floor((i + 1) * stride)));
    const step = Math.max(1, Math.floor((end - start) / 64));
    let localPeak = 0;
    for (let s = start; s < end; s += step) {
      const v = Math.abs(monoPcm[s]!);
      if (v > localPeak) {
        localPeak = v;
      }
    }
    peaks[i] = localPeak;
    if (localPeak > maxPeak) {
      maxPeak = localPeak;
    }
  }

  const inv = 1 / maxPeak;
  for (let i = 0; i < bucketCount; i++) {
    peaks[i] = Math.min(1, peaks[i]! * inv);
  }
  return peaks;
}

/**
 * Precomputes a packed Float32Array of AudioAnalysisFrames sequentially so
 * parallel export workers can render any frame index in O(1).
 * Stride per frame = ANALYSIS_BAND_COUNT + ANALYSIS_WAVE_POINTS + 5.
 */
export const PACKED_FRAME_STRIDE = ANALYSIS_BAND_COUNT + ANALYSIS_WAVE_POINTS + 5;

export function precomputeExportAnalysisTable(
  monoPcm: Float32Array,
  sampleRate: number,
  fps: number,
  totalFrames: number,
  sensitivity: number,
  onProgress?: (fraction: number) => void,
): Float32Array {
  const table = new Float32Array(totalFrames * PACKED_FRAME_STRIDE);
  const scratch = createFftScratch();
  const waveform = new Float32Array(ANALYSIS_WAVE_POINTS);

  // Use constant 60Hz equivalent decay factor regardless of output fps
  const attack = Math.min(1, 1 - Math.pow(1 - 0.68, 60 / fps));
  const release = Math.min(1, 1 - Math.pow(1 - 0.24, 60 / fps));
  const energyDecay = Math.pow(0.72, 60 / fps);

  let smoothBass = 0;
  let smoothMid = 0;
  let smoothTreble = 0;
  let smoothRms = 0;
  let prevBass = 0;
  let beat = 0;

  for (let frame = 0; frame < totalFrames; frame++) {
    const t = frame / fps;
    const { rms, bass, mid, treble } = sampleInstantSpectrum(
      monoPcm,
      sampleRate,
      t,
      sensitivity,
      scratch,
      waveform,
    );

    const base = frame * PACKED_FRAME_STRIDE;

    for (let b = 0; b < ANALYSIS_BAND_COUNT; b++) {
      const target = scratch.rawBands[b]!;
      const cur = scratch.smoothBands[b]!;
      const rate = target > cur ? attack : release;
      const next = cur + (target - cur) * rate;
      scratch.smoothBands[b] = next;
      table[base + b] = next;
    }

    const waveOffset = base + ANALYSIS_BAND_COUNT;
    for (let w = 0; w < ANALYSIS_WAVE_POINTS; w++) {
      table[waveOffset + w] = waveform[w]!;
    }

    smoothRms = frame === 0 ? rms : smoothRms + (rms - smoothRms) * 0.45;
    smoothBass = frame === 0 ? bass : smoothBass + (bass - smoothBass) * 0.5;
    smoothMid = frame === 0 ? mid : smoothMid + (mid - smoothMid) * 0.45;
    smoothTreble = frame === 0 ? treble : smoothTreble + (treble - smoothTreble) * 0.45;

    const delta = Math.max(0, bass - prevBass);
    beat = Math.max(beat * energyDecay, Math.min(1, delta * 3.4 + Math.max(0, bass - 0.55) * 0.9));
    prevBass = smoothBass;

    const metaOffset = waveOffset + ANALYSIS_WAVE_POINTS;
    table[metaOffset] = smoothRms;
    table[metaOffset + 1] = smoothBass;
    table[metaOffset + 2] = smoothMid;
    table[metaOffset + 3] = smoothTreble;
    table[metaOffset + 4] = beat;

    if (onProgress && (frame & 63) === 63) {
      onProgress((frame + 1) / totalFrames);
    }
  }

  onProgress?.(1);
  return table;
}

export function unpackAnalysisFrame(table: Float32Array, frameIndex: number): AudioAnalysisFrame {
  const base = frameIndex * PACKED_FRAME_STRIDE;
  const bands = table.subarray(base, base + ANALYSIS_BAND_COUNT);
  const waveStart = base + ANALYSIS_BAND_COUNT;
  const waveform = table.subarray(waveStart, waveStart + ANALYSIS_WAVE_POINTS);
  const metaStart = waveStart + ANALYSIS_WAVE_POINTS;

  return {
    bands,
    waveform,
    rms: table[metaStart] ?? 0,
    bass: table[metaStart + 1] ?? 0,
    mid: table[metaStart + 2] ?? 0,
    treble: table[metaStart + 3] ?? 0,
    beat: table[metaStart + 4] ?? 0,
  };
}
