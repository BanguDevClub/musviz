import { describe, expect, it, vi } from 'vitest';
import type { DecodedAudioAsset } from '../audio/decode-client.ts';
import { DEFAULT_VISUALIZER_CONFIG } from '../visualizer/types.ts';
import type {
  ExportCoordinatorRequest,
  ExportCoordinatorResponse,
} from '../workers/export-coordinator.worker.ts';
import { startVideoExport } from './export-client.ts';

function createAudioAsset(): DecodedAudioAsset {
  return {
    file: new File([new Uint8Array(10)], 'demo.wav', { type: 'audio/wav' }),
    fileName: 'demo.wav',
    formatName: 'WAVE',
    codec: 'pcm-s16',
    sampleRate: 48000,
    numberOfChannels: 2,
    duration: 2,
    channels: [new Float32Array(4800), new Float32Array(4800)],
    monoPcm: new Float32Array(4800),
    waveformPeaks: new Float32Array(32),
    decodeMode: 'single-worker',
    workerCount: 1,
    decodeTimeMs: 5,
    metadata: {},
  };
}

function stubMessageChannel(): void {
  vi.stubGlobal(
    'MessageChannel',
    class {
      port1 = { close: vi.fn() } as unknown as MessagePort;
      port2 = { close: vi.fn() } as unknown as MessagePort;
    },
  );
}

describe('Export client coordinator orchestration', () => {
  it('dispatches parallel workers, reports progress, and resolves with final video Blob', async () => {
    stubMessageChannel();

    class FakeWorker {
      onmessage: ((ev: MessageEvent<ExportCoordinatorResponse>) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      terminate = vi.fn();

      postMessage(msg: ExportCoordinatorRequest | { type: string }): void {
        if (msg.type === 'start') {
          queueMicrotask(() => {
            this.onmessage?.({
              data: {
                type: 'progress',
                phase: 'rendering',
                progress: 0.5,
                renderedFrames: 30,
                totalFrames: 60,
                speedMultiplier: 4.5,
                encodedBytes: 512000,
              },
            } as MessageEvent<ExportCoordinatorResponse>);

            this.onmessage?.({
              data: {
                type: 'done',
                buffer: new Uint8Array([1, 2, 3, 4]).buffer,
                mimeType: 'video/mp4',
                fileExtension: '.mp4',
                elapsedMs: 420,
                totalFrames: 60,
              },
            } as MessageEvent<ExportCoordinatorResponse>);
          });
        }
      }
    }

    const workers: FakeWorker[] = [];
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          const w = new FakeWorker();
          workers.push(w);
          return w as unknown as Worker;
        }
      },
    );

    const onProgress = vi.fn();
    const handle = startVideoExport({
      audio: createAudioAsset(),
      imageBlob: null,
      config: { ...DEFAULT_VISUALIZER_CONFIG, title: 'My Track!', artist: 'DJ Test' },
      palette: ['#6366f1', '#22d3ee', '#c084fc'],
      settings: {
        resolution: '1080p',
        fps: 30,
        container: 'mp4',
        videoCodec: 'avc',
        audioCodec: 'aac',
        quality: 'high',
        hardwareAcceleration: 'no-preference',
        workerCount: 3,
      },
      onProgress,
    });

    const result = await handle.promise;

    // 1 coordinator + 3 parallel frame render workers
    expect(workers).toHaveLength(4);
    expect(workers.every((w) => w.terminate.mock.calls.length === 1)).toBe(true);
    expect(onProgress).toHaveBeenCalledWith(
      expect.objectContaining({ phase: 'rendering', progress: 0.5, speedMultiplier: 4.5 }),
    );
    expect(result.fileName).toBe('dj-test-my-track-1080p-30fps.mp4');
    expect(result.mimeType).toBe('video/mp4');
    expect(result.totalFrames).toBe(60);
  });

  it('handles user cancellation and rejects cleanly', async () => {
    stubMessageChannel();

    class CancelableWorker {
      onmessage: ((ev: MessageEvent<ExportCoordinatorResponse>) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      terminate = vi.fn();

      postMessage(msg: ExportCoordinatorRequest | { type: string }): void {
        if (msg.type === 'cancel') {
          queueMicrotask(() => {
            this.onmessage?.({
              data: { type: 'canceled' },
            } as MessageEvent<ExportCoordinatorResponse>);
          });
        }
      }
    }

    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return new CancelableWorker() as unknown as Worker;
        }
      },
    );

    const handle = startVideoExport({
      audio: createAudioAsset(),
      imageBlob: null,
      config: DEFAULT_VISUALIZER_CONFIG,
      palette: ['#6366f1', '#22d3ee', '#c084fc'],
      settings: {
        resolution: '2160p',
        fps: 60,
        container: 'mov',
        videoCodec: 'hevc',
        audioCodec: 'pcm-s16',
        quality: 'very-high',
        hardwareAcceleration: 'prefer-hardware',
        workerCount: 2,
      },
      onProgress: vi.fn(),
    });

    handle.cancel();
    await expect(handle.promise).rejects.toThrow('Export canceled by user.');
  });

  it('surfaces coordinator error messages cleanly', async () => {
    stubMessageChannel();

    class FailingWorker {
      onmessage: ((ev: MessageEvent<ExportCoordinatorResponse>) => void) | null = null;
      onerror: ((ev: ErrorEvent) => void) | null = null;
      terminate = vi.fn();

      postMessage(msg: ExportCoordinatorRequest | { type: string }): void {
        if (msg.type === 'start') {
          queueMicrotask(() => {
            this.onmessage?.({
              data: { type: 'error', message: 'Encoder configuration unsupported' },
            } as MessageEvent<ExportCoordinatorResponse>);
          });
        }
      }
    }

    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          return new FailingWorker() as unknown as Worker;
        }
      },
    );

    const handle = startVideoExport({
      audio: createAudioAsset(),
      imageBlob: null,
      config: DEFAULT_VISUALIZER_CONFIG,
      palette: ['#6366f1', '#22d3ee', '#c084fc'],
      settings: {
        resolution: '720p',
        fps: 15,
        container: 'webm',
        videoCodec: 'vp9',
        audioCodec: 'opus',
        quality: 'medium',
        hardwareAcceleration: 'no-preference',
        workerCount: 1,
      },
      onProgress: vi.fn(),
    });

    await expect(handle.promise).rejects.toThrow('Encoder configuration unsupported');
  });
});
