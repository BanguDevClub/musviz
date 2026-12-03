import type { DecodedAudioAsset } from '../audio/decode-client.ts';
import type { VisualizerConfig } from '../visualizer/types.ts';
import type {
  ExportCoordinatorRequest,
  ExportCoordinatorResponse,
  ExportPhase,
} from '../workers/export-coordinator.worker.ts';
import type { RenderWorkerRequest } from '../workers/frame-render.worker.ts';
import type { ExportSettings } from './codecs.ts';

export interface ExportProgressInfo {
  phase: ExportPhase;
  progress: number;
  renderedFrames: number;
  totalFrames: number;
  speedMultiplier: number;
  encodedBytes: number;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  fileName: string;
  mimeType: string;
  elapsedMs: number;
  totalFrames: number;
}

export interface ExportJobHandle {
  promise: Promise<ExportResult>;
  cancel: () => void;
}

function sanitizeFilename(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'musviz-export';
}

export function startVideoExport(params: {
  audio: DecodedAudioAsset;
  imageBlob: Blob | null;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
  config: VisualizerConfig;
  palette: [string, string, string];
  settings: ExportSettings;
  onProgress: (info: ExportProgressInfo) => void;
}): ExportJobHandle {
  const workerCount = Math.max(1, Math.min(6, params.settings.workerCount));

  const coordinator = new Worker(
    new URL('../workers/export-coordinator.worker.ts', import.meta.url),
    { type: 'module' },
  );
  const renderWorkers = Array.from(
    { length: workerCount },
    () =>
      new Worker(new URL('../workers/frame-render.worker.ts', import.meta.url), {
        type: 'module',
      }),
  );

  const coordinatorPorts: MessagePort[] = [];
  for (const rw of renderWorkers) {
    const channel = new MessageChannel();
    rw.postMessage({ type: 'connect-port', port: channel.port2 } satisfies RenderWorkerRequest, [
      channel.port2,
    ]);
    coordinatorPorts.push(channel.port1);
  }

  let finished = false;
  const terminateAll = () => {
    if (finished) {
      return;
    }
    finished = true;
    coordinator.terminate();
    for (const rw of renderWorkers) {
      rw.terminate();
    }
  };

  let rejectPromise: ((reason?: unknown) => void) | null = null;

  const promise = new Promise<ExportResult>((resolve, reject) => {
    rejectPromise = reject;

    coordinator.onmessage = (event: MessageEvent<ExportCoordinatorResponse>) => {
      const msg = event.data;
      if (msg.type === 'progress') {
        params.onProgress({
          phase: msg.phase,
          progress: msg.progress,
          renderedFrames: msg.renderedFrames,
          totalFrames: msg.totalFrames,
          speedMultiplier: msg.speedMultiplier,
          encodedBytes: msg.encodedBytes,
        });
      } else if (msg.type === 'done') {
        terminateAll();
        const blob = new Blob([msg.buffer], { type: msg.mimeType });
        const url = URL.createObjectURL(blob);
        const baseName = sanitizeFilename(
          [params.config.artist, params.config.title].filter(Boolean).join('-'),
        );
        resolve({
          blob,
          url,
          fileName: `${baseName}-${params.settings.resolution}-${params.settings.fps}fps${msg.fileExtension}`,
          mimeType: msg.mimeType,
          elapsedMs: msg.elapsedMs,
          totalFrames: msg.totalFrames,
        });
      } else if (msg.type === 'canceled') {
        terminateAll();
        reject(new Error('Export canceled by user.'));
      } else if (msg.type === 'error') {
        terminateAll();
        reject(new Error(msg.message));
      }
    };

    coordinator.onerror = (event: ErrorEvent) => {
      terminateAll();
      reject(new Error(event.message || 'Export coordinator worker crashed.'));
    };

    for (const rw of renderWorkers) {
      rw.onerror = (event: ErrorEvent) => {
        terminateAll();
        reject(new Error(event.message || 'Parallel render worker crashed.'));
      };
    }

    // Clone PCM buffers so live preview playback keeps working during export
    const channelsCopy = params.audio.channels.map((c) => new Float32Array(c));
    const monoCopy = new Float32Array(params.audio.monoPcm);
    const coverBytesCopy = params.imageBytes ? new Uint8Array(params.imageBytes) : undefined;

    const transfer: Transferable[] = [
      ...channelsCopy.map((c) => c.buffer),
      monoCopy.buffer,
      ...coordinatorPorts,
    ];
    if (coverBytesCopy) {
      transfer.push(coverBytesCopy.buffer);
    }

    const startMsg: ExportCoordinatorRequest = {
      type: 'start',
      channels: channelsCopy,
      monoPcm: monoCopy,
      sampleRate: params.audio.sampleRate,
      numberOfChannels: params.audio.numberOfChannels,
      duration: params.audio.duration,
      imageBlob: params.imageBlob,
      imageBytes: coverBytesCopy,
      imageMimeType: params.imageMimeType,
      config: params.config,
      palette: params.palette,
      settings: params.settings,
      workerPorts: coordinatorPorts,
    };

    coordinator.postMessage(startMsg, transfer);
  });

  const cancel = () => {
    if (finished) {
      return;
    }
    try {
      coordinator.postMessage({ type: 'cancel' } satisfies ExportCoordinatorRequest);
    } catch {
      // Ignore
    }
    setTimeout(() => {
      if (!finished) {
        terminateAll();
        rejectPromise?.(new Error('Export canceled by user.'));
      }
    }, 350);
  };

  return { promise, cancel };
}
