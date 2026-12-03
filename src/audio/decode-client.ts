import { computeWaveformPeaks } from './fft.ts';
import type {
  DecodeSegmentResponse,
  DecodeWorkerRequest,
  DecodeWorkerResponse,
  ProbeResponse,
} from '../workers/audio-decode.worker.ts';

export interface DecodedAudioAsset {
  file: File;
  fileName: string;
  formatName: string;
  codec: string | null;
  sampleRate: number;
  numberOfChannels: number;
  duration: number;
  channels: Float32Array[];
  monoPcm: Float32Array;
  waveformPeaks: Float32Array;
  decodeMode: 'parallel-workers' | 'single-worker';
  workerCount: number;
  decodeTimeMs: number;
  metadata: {
    title?: string;
    artist?: string;
    album?: string;
    lyrics?: string;
    coverDataUrl?: string;
  };
}

function createDecodeWorker(): Worker {
  return new Worker(new URL('../workers/audio-decode.worker.ts', import.meta.url), {
    type: 'module',
  });
}

let nextRequestId = 1;

function runWorkerRequest<T extends DecodeWorkerResponse>(
  worker: Worker,
  request: DecodeWorkerRequest,
  onProgress?: (fraction: number) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onMessage = (event: MessageEvent<DecodeWorkerResponse>) => {
      const data = event.data;
      if (data.requestId !== request.requestId) {
        return;
      }
      if (data.type === 'decode-progress') {
        onProgress?.(data.progress);
        return;
      }
      cleanup();
      if (data.type === 'error') {
        reject(new Error(data.message));
      } else {
        resolve(data as T);
      }
    };

    const onError = (event: ErrorEvent) => {
      cleanup();
      reject(new Error(event.message || 'Audio decode worker crashed.'));
    };

    const cleanup = () => {
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onError);
    };

    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onError);
    worker.postMessage(request);
  });
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], { type: mimeType || 'image/jpeg' });
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read cover art.'));
    reader.readAsDataURL(blob);
  });
}

function mergeSegments(
  segments: DecodeSegmentResponse[],
  numberOfChannels: number,
): { channels: Float32Array[]; monoPcm: Float32Array; totalFrames: number } {
  const totalFrames = segments.reduce((sum, seg) => sum + seg.frameCount, 0);
  const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(totalFrames));
  const monoPcm = new Float32Array(totalFrames);

  let offset = 0;
  for (const seg of segments) {
    for (let c = 0; c < numberOfChannels; c++) {
      const segChannel = seg.channels[c];
      if (segChannel) {
        channels[c]!.set(segChannel, offset);
      }
    }
    monoPcm.set(seg.mono, offset);
    offset += seg.frameCount;
  }

  return { channels, monoPcm, totalFrames };
}

/**
 * Decodes an uploaded audio/video file via Mediabunny inside Web Workers.
 * Uses parallel segment decoding across up to 4 workers when the container format
 * supports random-access seeking and duration >= 18s, with automatic fallback to
 * single-worker sequential Mediabunny decoding if needed.
 */
export async function decodeAudioFile(
  file: File,
  onProgress?: (fraction: number, label: string) => void,
): Promise<DecodedAudioAsset> {
  const startMs = performance.now();
  const probeWorker = createDecodeWorker();

  try {
    onProgress?.(0.05, 'Probing media container with Mediabunny...');
    const probe = await runWorkerRequest<ProbeResponse>(probeWorker, {
      type: 'probe',
      requestId: nextRequestId++,
      file,
    });

    if (!probe.canDecode) {
      throw new Error(
        `Your browser's WebCodecs AudioDecoder cannot decode "${probe.codec ?? 'unknown'}" inside ${probe.formatName}. Try MP3, AAC/M4A, WAV, FLAC, Opus, or Vorbis.`,
      );
    }

    const hardwareThreads =
      typeof navigator !== 'undefined' && navigator.hardwareConcurrency
        ? navigator.hardwareConcurrency
        : 4;
    const parallelWorkerCount =
      probe.supportsParallelSeek && probe.duration >= 18
        ? Math.min(4, Math.max(2, Math.floor(hardwareThreads / 2)))
        : 1;

    let channels: Float32Array[] = [];
    let monoPcm: Float32Array = new Float32Array(0);
    let totalFrames = 0;
    let actualMode: 'parallel-workers' | 'single-worker' =
      parallelWorkerCount > 1 ? 'parallel-workers' : 'single-worker';
    let usedWorkers = parallelWorkerCount;

    if (parallelWorkerCount > 1) {
      onProgress?.(0.1, `Parallel decoding across ${parallelWorkerCount} Mediabunny workers...`);
      const workers = [
        probeWorker,
        ...Array.from({ length: parallelWorkerCount - 1 }, () => createDecodeWorker()),
      ];
      const progressByWorker = new Float32Array(parallelWorkerCount);

      try {
        const segmentLen = probe.duration / parallelWorkerCount;
        const segmentPromises = workers.map((worker, index) => {
          const segStart = index * segmentLen;
          const segEnd = index === parallelWorkerCount - 1 ? Infinity : (index + 1) * segmentLen;
          return runWorkerRequest<DecodeSegmentResponse>(
            worker,
            {
              type: 'decode-segment',
              requestId: nextRequestId++,
              file,
              startTime: segStart,
              endTime: segEnd,
              expectedSampleRate: probe.sampleRate,
              expectedChannels: probe.numberOfChannels,
            },
            (p) => {
              progressByWorker[index] = p;
              const avg = progressByWorker.reduce((acc, v) => acc + v, 0) / parallelWorkerCount;
              onProgress?.(
                0.1 + avg * 0.82,
                `Parallel decoding across ${parallelWorkerCount} Mediabunny workers...`,
              );
            },
          );
        });

        const results = await Promise.all(segmentPromises);
        const merged = mergeSegments(results, probe.numberOfChannels);
        const expectedFrames = Math.round(probe.duration * probe.sampleRate);
        const frameDrift = Math.abs(merged.totalFrames - expectedFrames);

        // Verify stitch integrity against expected track frame count
        if (merged.totalFrames === 0 || frameDrift > probe.sampleRate * 0.35) {
          actualMode = 'single-worker';
          usedWorkers = 1;
        } else {
          channels = merged.channels;
          monoPcm = merged.monoPcm;
          totalFrames = merged.totalFrames;
        }
      } finally {
        for (let i = 1; i < workers.length; i++) {
          workers[i]?.terminate();
        }
      }
    }

    if (totalFrames === 0) {
      actualMode = 'single-worker';
      usedWorkers = 1;
      onProgress?.(0.15, 'Decoding audio track with Mediabunny...');
      const result = await runWorkerRequest<DecodeSegmentResponse>(
        probeWorker,
        {
          type: 'decode-segment',
          requestId: nextRequestId++,
          file,
          startTime: 0,
          endTime: Infinity,
          expectedSampleRate: probe.sampleRate,
          expectedChannels: probe.numberOfChannels,
        },
        (p) => {
          onProgress?.(0.15 + p * 0.78, 'Decoding audio track with Mediabunny...');
        },
      );
      channels = result.channels;
      monoPcm = result.mono;
      totalFrames = result.frameCount;
    }

    onProgress?.(0.95, 'Building waveform envelope...');
    const actualDuration = totalFrames / probe.sampleRate;
    const waveformPeaks = computeWaveformPeaks(monoPcm, 320);

    let coverDataUrl: string | undefined;
    if (probe.coverBytes && probe.coverMimeType) {
      coverDataUrl = await bytesToDataUrl(probe.coverBytes, probe.coverMimeType);
    }

    onProgress?.(1, 'Ready');
    return {
      file,
      fileName: file.name,
      formatName: probe.formatName,
      codec: probe.codec,
      sampleRate: probe.sampleRate,
      numberOfChannels: probe.numberOfChannels,
      duration: actualDuration > 0 ? actualDuration : probe.duration,
      channels,
      monoPcm,
      waveformPeaks,
      decodeMode: actualMode,
      workerCount: usedWorkers,
      decodeTimeMs: Math.round(performance.now() - startMs),
      metadata: {
        title: probe.title,
        artist: probe.artist,
        album: probe.album,
        lyrics: probe.lyrics,
        coverDataUrl,
      },
    };
  } finally {
    probeWorker.terminate();
  }
}

/**
 * Converts decoded planar Float32Array channels into a Web Audio AudioBuffer
 * for zero-latency interactive playback and scrubbing.
 */
export function buildAudioBufferFromDecoded(
  audioContext: BaseAudioContext,
  asset: DecodedAudioAsset,
): AudioBuffer {
  const frameLength = Math.max(1, asset.monoPcm.length);
  const buffer = audioContext.createBuffer(asset.numberOfChannels, frameLength, asset.sampleRate);
  for (let c = 0; c < asset.numberOfChannels; c++) {
    const channelData = asset.channels[c];
    if (channelData && channelData.length > 0) {
      const target = buffer.getChannelData(c);
      target.set(channelData);
    }
  }
  return buffer;
}
