import { describe, expect, it, vi } from 'vitest';
import type { DecodeWorkerRequest, DecodeWorkerResponse } from '../workers/audio-decode.worker.ts';
import {
  buildAudioBufferFromDecoded,
  decodeAudioFile,
  type DecodedAudioAsset,
} from './decode-client.ts';

function stubNavigatorConcurrency(value: number): () => void {
  const original = Object.getOwnPropertyDescriptor(navigator, 'hardwareConcurrency');
  Object.defineProperty(navigator, 'hardwareConcurrency', {
    configurable: true,
    value,
  });
  return () => {
    if (original) {
      Object.defineProperty(navigator, 'hardwareConcurrency', original);
    }
  };
}

describe('Audio decode client', () => {
  it('builds a Web Audio AudioBuffer from decoded planar channels', () => {
    const channelBuffers = [new Float32Array(4), new Float32Array(4)];
    const createBuffer = vi.fn(() => ({
      getChannelData: (idx: number) => channelBuffers[idx]!,
    }));

    const asset: DecodedAudioAsset = {
      file: new File(['x'], 'track.wav', { type: 'audio/wav' }),
      fileName: 'track.wav',
      formatName: 'WAVE',
      codec: 'pcm-s16',
      sampleRate: 48000,
      numberOfChannels: 2,
      duration: 4 / 48000,
      channels: [
        new Float32Array([0.25, 0.5, 0.75, 1.0]),
        new Float32Array([-0.25, -0.5, -0.75, -1.0]),
      ],
      monoPcm: new Float32Array(4),
      waveformPeaks: new Float32Array(4),
      decodeMode: 'single-worker',
      workerCount: 1,
      decodeTimeMs: 10,
      metadata: {},
    };

    buildAudioBufferFromDecoded({ createBuffer } as unknown as BaseAudioContext, asset);
    expect(createBuffer).toHaveBeenCalledWith(2, 4, 48000);
    expect(Array.from(channelBuffers[0]!)).toEqual([0.25, 0.5, 0.75, 1.0]);
    expect(Array.from(channelBuffers[1]!)).toEqual([-0.25, -0.5, -0.75, -1.0]);
  });

  it('decodes seekable long audio files in parallel across multiple workers and extracts cover art', async () => {
    const restoreConcurrency = stubNavigatorConcurrency(8);

    class FakeDecodeWorker extends EventTarget {
      terminate = vi.fn();

      postMessage(req: DecodeWorkerRequest): void {
        queueMicrotask(() => {
          if (req.type === 'probe') {
            const resp: DecodeWorkerResponse = {
              type: 'probe-result',
              requestId: req.requestId,
              formatName: 'MP4',
              codec: 'aac',
              sampleRate: 1000,
              numberOfChannels: 2,
              duration: 24,
              canDecode: true,
              supportsParallelSeek: true,
              title: 'Parallel Track',
              artist: 'Test Artist',
              album: 'Studio',
              coverBytes: new Uint8Array([1, 2, 3]),
              coverMimeType: 'image/png',
            };
            this.dispatchEvent(new MessageEvent('message', { data: resp }));
          } else if (req.type === 'decode-segment') {
            const prog: DecodeWorkerResponse = {
              type: 'decode-progress',
              requestId: req.requestId,
              progress: 0.5,
            };
            this.dispatchEvent(new MessageEvent('message', { data: prog }));

            const frames = 6000;
            const resp: DecodeWorkerResponse = {
              type: 'decode-segment-result',
              requestId: req.requestId,
              sampleRate: 1000,
              numberOfChannels: 2,
              frameCount: frames,
              channels: [new Float32Array(frames).fill(0.25), new Float32Array(frames).fill(0.5)],
              mono: new Float32Array(frames).fill(0.375),
            };
            this.dispatchEvent(new MessageEvent('message', { data: resp }));
          }
        });
      }
    }

    const spawned: FakeDecodeWorker[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          const w = new FakeDecodeWorker();
          spawned.push(w);
          return w as unknown as Worker;
        }
      },
    );

    try {
      const progressEvents: number[] = [];
      const file = new File([new Uint8Array(64)], 'long-song.m4a', { type: 'audio/mp4' });
      const result = await decodeAudioFile(file, (fraction) => progressEvents.push(fraction));

      expect(result.decodeMode).toBe('parallel-workers');
      expect(result.workerCount).toBe(4);
      expect(result.channels[0]).toHaveLength(24000);
      expect(result.metadata.title).toBe('Parallel Track');
      expect(result.metadata.coverDataUrl).toMatch(/^data:image\/png;base64,/);
      expect(progressEvents[progressEvents.length - 1]).toBe(1);
      expect(spawned.every((w) => w.terminate.mock.calls.length === 1)).toBe(true);
    } finally {
      restoreConcurrency();
    }
  });

  it('falls back cleanly to single-worker decode when parallel segment drift exceeds threshold', async () => {
    const restoreConcurrency = stubNavigatorConcurrency(4);

    class DriftWorker extends EventTarget {
      terminate = vi.fn();

      postMessage(req: DecodeWorkerRequest): void {
        queueMicrotask(() => {
          if (req.type === 'probe') {
            this.dispatchEvent(
              new MessageEvent('message', {
                data: {
                  type: 'probe-result',
                  requestId: req.requestId,
                  formatName: 'OGG',
                  codec: 'opus',
                  sampleRate: 1000,
                  numberOfChannels: 1,
                  duration: 20,
                  canDecode: true,
                  supportsParallelSeek: true,
                } satisfies DecodeWorkerResponse,
              }),
            );
          } else if (req.type === 'decode-segment') {
            // Parallel segments return way too few frames (triggers fallback), full-track returns 20k
            const frames = req.endTime === Infinity && req.startTime === 0 ? 20000 : 100;
            this.dispatchEvent(
              new MessageEvent('message', {
                data: {
                  type: 'decode-segment-result',
                  requestId: req.requestId,
                  sampleRate: 1000,
                  numberOfChannels: 1,
                  frameCount: frames,
                  channels: [new Float32Array(frames).fill(0.2)],
                  mono: new Float32Array(frames).fill(0.2),
                } satisfies DecodeWorkerResponse,
              }),
            );
          }
        });
      }
    }

    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return new DriftWorker() as unknown as Worker;
        }
      },
    );

    try {
      const file = new File([new Uint8Array(16)], 'drift.ogg', { type: 'audio/ogg' });
      const result = await decodeAudioFile(file);
      expect(result.decodeMode).toBe('single-worker');
      expect(result.workerCount).toBe(1);
      expect(result.monoPcm).toHaveLength(20000);
    } finally {
      restoreConcurrency();
    }
  });

  it('throws descriptive error when browser WebCodecs cannot decode the track', async () => {
    class UnsupportedWorker extends EventTarget {
      terminate = vi.fn();

      postMessage(req: DecodeWorkerRequest): void {
        queueMicrotask(() => {
          this.dispatchEvent(
            new MessageEvent('message', {
              data: {
                type: 'probe-result',
                requestId: req.requestId,
                formatName: 'MP4',
                codec: 'ac3',
                sampleRate: 48000,
                numberOfChannels: 2,
                duration: 12,
                canDecode: false,
                supportsParallelSeek: true,
              } satisfies DecodeWorkerResponse,
            }),
          );
        });
      }
    }

    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return new UnsupportedWorker() as unknown as Worker;
        }
      },
    );

    const file = new File([new Uint8Array(16)], 'surround.mp4', { type: 'video/mp4' });
    await expect(decodeAudioFile(file)).rejects.toThrow(/cannot decode "ac3"/i);
  });
});
