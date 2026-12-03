import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  Output,
  Quality,
  VideoSample,
  VideoSampleSource,
  type AudioEncodingConfig,
  type VideoEncodingConfig,
} from 'mediabunny';
import {
  ANALYSIS_BAND_COUNT,
  ANALYSIS_WAVE_POINTS,
  PACKED_FRAME_STRIDE,
  precomputeExportAnalysisTable,
} from '../audio/fft.ts';
import {
  createOutputFormat,
  getResolutionDimensions,
  isPcmAudioCodec,
  type ExportSettings,
} from '../export/codecs.ts';
import type { VisualizerConfig } from '../visualizer/types.ts';
import type {
  RenderWorkerFrameResult,
  RenderWorkerInitMessage,
  RenderWorkerRequest,
  RenderWorkerResponse,
} from './frame-render.worker.ts';

export interface StartExportMessage {
  type: 'start';
  channels: Float32Array[];
  monoPcm: Float32Array;
  sampleRate: number;
  numberOfChannels: number;
  duration: number;
  imageBlob: Blob | null;
  imageBytes?: Uint8Array;
  imageMimeType?: string;
  config: VisualizerConfig;
  palette: [string, string, string];
  settings: ExportSettings;
  workerPorts: MessagePort[];
}

export interface CancelExportMessage {
  type: 'cancel';
}

export type ExportCoordinatorRequest = StartExportMessage | CancelExportMessage;

export type ExportPhase = 'analyzing' | 'rendering' | 'finalizing';

export interface ExportProgressMessage {
  type: 'progress';
  phase: ExportPhase;
  progress: number;
  renderedFrames: number;
  totalFrames: number;
  speedMultiplier: number;
  encodedBytes: number;
}

export interface ExportDoneMessage {
  type: 'done';
  buffer: ArrayBuffer;
  mimeType: string;
  fileExtension: string;
  elapsedMs: number;
  totalFrames: number;
}

export interface ExportErrorMessage {
  type: 'error';
  message: string;
}

export interface ExportCanceledMessage {
  type: 'canceled';
}

export type ExportCoordinatorResponse =
  ExportProgressMessage | ExportDoneMessage | ExportErrorMessage | ExportCanceledMessage;

const workerScope = self as unknown as DedicatedWorkerGlobalScope;
let canceled = false;
let activeOutput: Output | null = null;
let activePorts: MessagePort[] = [];

function cleanupPorts(): void {
  for (const port of activePorts) {
    try {
      port.postMessage({ type: 'dispose' } satisfies RenderWorkerRequest);
      port.close();
    } catch {
      // Ignore already-closed ports
    }
  }
  activePorts = [];
}

function initRenderWorkerPort(
  port: MessagePort,
  initPayload: Omit<RenderWorkerInitMessage, 'type'>,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const onMessage = (ev: MessageEvent<RenderWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'ready') {
        port.removeEventListener('message', onMessage);
        resolve();
      } else if (msg.type === 'error') {
        port.removeEventListener('message', onMessage);
        reject(new Error(msg.message));
      }
    };
    port.addEventListener('message', onMessage);
    port.start();
    port.postMessage({
      type: 'init',
      ...initPayload,
    } satisfies RenderWorkerRequest);
  });
}

async function encodeAudioTrack(
  audioSource: AudioSampleSource,
  channels: Float32Array[],
  sampleRate: number,
  numberOfChannels: number,
): Promise<void> {
  const totalSamples = channels[0]?.length ?? 0;
  const chunkFrames = 4096;

  for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
    if (canceled) {
      return;
    }
    const count = Math.min(chunkFrames, totalSamples - offset);
    const planar = new Float32Array(count * numberOfChannels);
    for (let c = 0; c < numberOfChannels; c++) {
      const src = channels[c];
      if (src) {
        planar.set(src.subarray(offset, offset + count), c * count);
      }
    }

    const sample = new AudioSample({
      data: planar,
      format: 'f32-planar',
      numberOfChannels,
      sampleRate,
      numberOfFrames: count,
      timestamp: offset / sampleRate,
    });
    try {
      await audioSource.add(sample);
    } finally {
      sample.close();
    }
  }

  audioSource.close();
}

async function runExport(msg: StartExportMessage): Promise<void> {
  canceled = false;
  activePorts = msg.workerPorts;
  const startMs = performance.now();

  const { width, height } = getResolutionDimensions(msg.settings.resolution);
  const fps = msg.settings.fps;
  const totalFrames = Math.max(1, Math.ceil(msg.duration * fps));
  const frameDuration = 1 / fps;

  // Step 1: Precompute deterministic smoothed spectral analysis table
  workerScope.postMessage({
    type: 'progress',
    phase: 'analyzing',
    progress: 0.02,
    renderedFrames: 0,
    totalFrames,
    speedMultiplier: 0,
    encodedBytes: 0,
  } satisfies ExportProgressMessage);

  const analysisTable = precomputeExportAnalysisTable(
    msg.monoPcm,
    msg.sampleRate,
    fps,
    totalFrames,
    msg.config.sensitivity,
    (fraction) => {
      if (!canceled) {
        workerScope.postMessage({
          type: 'progress',
          phase: 'analyzing',
          progress: fraction * 0.08,
          renderedFrames: 0,
          totalFrames,
          speedMultiplier: 0,
          encodedBytes: 0,
        } satisfies ExportProgressMessage);
      }
    },
  );

  if (canceled) {
    cleanupPorts();
    workerScope.postMessage({ type: 'canceled' } satisfies ExportCanceledMessage);
    return;
  }

  // Step 2: Configure Mediabunny Output, VideoSampleSource, and AudioSampleSource
  const format = createOutputFormat(msg.settings.container);
  const target = new BufferTarget();
  const output = new Output({ format, target });
  activeOutput = output;

  let encodedBytes = 0;
  const videoEncodingConfig: VideoEncodingConfig = {
    codec: msg.settings.videoCodec,
    quality: new Quality(msg.settings.quality),
    keyFrameInterval: 2,
    hardwareAcceleration: msg.settings.hardwareAcceleration,
    onEncodedPacket: (packet) => {
      encodedBytes += packet.data.byteLength;
    },
  };
  const videoSource = new VideoSampleSource(videoEncodingConfig);

  const audioTransform: AudioEncodingConfig['transform'] = {};
  if (msg.settings.audioCodec === 'opus' && msg.sampleRate !== 48000) {
    audioTransform.sampleRate = 48000;
  }
  if (!isPcmAudioCodec(msg.settings.audioCodec) && msg.numberOfChannels > 2) {
    audioTransform.numberOfChannels = 2;
  }
  const hasAudioTransform =
    audioTransform.sampleRate !== undefined || audioTransform.numberOfChannels !== undefined;

  const audioEncodingConfig: AudioEncodingConfig = isPcmAudioCodec(msg.settings.audioCodec)
    ? {
        codec: msg.settings.audioCodec,
        onEncodedPacket: (packet) => {
          encodedBytes += packet.data.byteLength;
        },
      }
    : {
        codec: msg.settings.audioCodec,
        quality: new Quality(msg.settings.quality),
        transform: hasAudioTransform ? audioTransform : undefined,
        onEncodedPacket: (packet) => {
          encodedBytes += packet.data.byteLength;
        },
      };

  const audioSource = new AudioSampleSource(audioEncodingConfig);

  output.addVideoTrack(videoSource, { frameRate: fps });
  output.addAudioTrack(audioSource);

  const imagesTag =
    msg.imageBytes && msg.imageMimeType
      ? [
          {
            data: msg.imageBytes,
            mimeType: msg.imageMimeType,
            kind: 'coverFront' as const,
            name: 'cover',
          },
        ]
      : undefined;

  output.setMetadataTags({
    title: msg.config.title || undefined,
    artist: msg.config.artist || undefined,
    lyrics: msg.config.lyrics.rawText.trim() || undefined,
    comment: 'Generated by MusViz + Mediabunny',
    images: imagesTag,
  });

  await output.start();

  // Step 3: Initialize parallel OffscreenCanvas render workers in lockstep
  await Promise.all(
    activePorts.map((port) =>
      initRenderWorkerPort(port, {
        width,
        height,
        fps,
        duration: msg.duration,
        config: msg.config,
        palette: msg.palette,
        imageBlob: msg.imageBlob,
      }),
    ),
  );

  if (canceled) {
    await output.cancel();
    cleanupPorts();
    workerScope.postMessage({ type: 'canceled' } satisfies ExportCanceledMessage);
    return;
  }

  const renderStartMs = performance.now();

  // Audio encoding runs concurrently with parallel video frame rendering
  const audioPromise = encodeAudioTrack(
    audioSource,
    msg.channels,
    msg.sampleRate,
    msg.numberOfChannels,
  );

  // Bounded sliding-window dispatcher across K parallel render workers
  const completedFrames = new Map<number, RenderWorkerFrameResult>();
  const workerCount = activePorts.length;
  const maxInFlight = Math.max(2, workerCount * 2);

  let nextToDispatch = 0;
  let nextToEncode = 0;
  let inFlightCount = 0;
  let workerFailure: Error | null = null;
  let notifyStep: (() => void) | null = null;

  const wakeCoordinator = () => {
    if (notifyStep) {
      const fn = notifyStep;
      notifyStep = null;
      fn();
    }
  };

  const dispatchFrameToPort = (port: MessagePort, frameIndex: number) => {
    const base = frameIndex * PACKED_FRAME_STRIDE;
    const bands = analysisTable.slice(base, base + ANALYSIS_BAND_COUNT);
    const waveStart = base + ANALYSIS_BAND_COUNT;
    const waveform = analysisTable.slice(waveStart, waveStart + ANALYSIS_WAVE_POINTS);
    const metaStart = waveStart + ANALYSIS_WAVE_POINTS;

    const frameMsg: RenderWorkerRequest = {
      type: 'render-frame',
      frameIndex,
      bands,
      waveform,
      rms: analysisTable[metaStart] ?? 0,
      bass: analysisTable[metaStart + 1] ?? 0,
      mid: analysisTable[metaStart + 2] ?? 0,
      treble: analysisTable[metaStart + 3] ?? 0,
      beat: analysisTable[metaStart + 4] ?? 0,
    };

    inFlightCount++;
    port.postMessage(frameMsg, [bands.buffer, waveform.buffer]);
  };

  const idlePorts: MessagePort[] = [...activePorts];

  for (const port of activePorts) {
    port.onmessage = (ev: MessageEvent<RenderWorkerResponse>) => {
      const res = ev.data;
      if (res.type === 'frame-rendered') {
        inFlightCount--;
        if (canceled) {
          res.frame.close();
          wakeCoordinator();
          return;
        }
        completedFrames.set(res.frameIndex, res);
        idlePorts.push(port);
        tryPumpDispatch();
        wakeCoordinator();
      } else if (res.type === 'error') {
        inFlightCount--;
        workerFailure = new Error(res.message);
        wakeCoordinator();
      }
    };
  }

  const tryPumpDispatch = () => {
    while (
      !canceled &&
      !workerFailure &&
      idlePorts.length > 0 &&
      nextToDispatch < totalFrames &&
      inFlightCount < maxInFlight &&
      nextToDispatch - nextToEncode < maxInFlight
    ) {
      const port = idlePorts.shift()!;
      const frameIndex = nextToDispatch++;
      dispatchFrameToPort(port, frameIndex);
    }
  };

  try {
    tryPumpDispatch();

    let lastProgressAt = 0;
    while (nextToEncode < totalFrames) {
      if (canceled) {
        break;
      }
      if (workerFailure) {
        throw workerFailure;
      }

      const readyFrame = completedFrames.get(nextToEncode);
      if (!readyFrame) {
        await new Promise<void>((resolve) => {
          notifyStep = resolve;
        });
        continue;
      }

      completedFrames.delete(nextToEncode);
      const timestamp = nextToEncode / fps;
      const sample = new VideoSample(readyFrame.frame, {
        timestamp,
        duration: frameDuration,
      });

      try {
        await videoSource.add(sample);
      } finally {
        sample.close();
        if (!readyFrame.isVideoFrame) {
          readyFrame.frame.close();
        }
      }

      nextToEncode++;
      tryPumpDispatch();

      const now = performance.now();
      if (now - lastProgressAt > 80 || nextToEncode === totalFrames) {
        lastProgressAt = now;
        const elapsedSec = Math.max(0.05, (now - renderStartMs) / 1000);
        const mediaEncodedSec = nextToEncode / fps;
        workerScope.postMessage({
          type: 'progress',
          phase: 'rendering',
          progress: 0.08 + (nextToEncode / totalFrames) * 0.87,
          renderedFrames: nextToEncode,
          totalFrames,
          speedMultiplier: mediaEncodedSec / elapsedSec,
          encodedBytes,
        } satisfies ExportProgressMessage);
      }
    }

    if (canceled) {
      for (const pending of completedFrames.values()) {
        pending.frame.close();
      }
      completedFrames.clear();
      await output.cancel();
      cleanupPorts();
      workerScope.postMessage({ type: 'canceled' } satisfies ExportCanceledMessage);
      return;
    }

    videoSource.close();
    await audioPromise;

    workerScope.postMessage({
      type: 'progress',
      phase: 'finalizing',
      progress: 0.97,
      renderedFrames: totalFrames,
      totalFrames,
      speedMultiplier: msg.duration / Math.max(0.05, (performance.now() - renderStartMs) / 1000),
      encodedBytes,
    } satisfies ExportProgressMessage);

    await output.finalize();
    cleanupPorts();

    const buffer = target.buffer ?? new ArrayBuffer(0);
    const mimeType = await output.getMimeType();
    workerScope.postMessage(
      {
        type: 'done',
        buffer,
        mimeType,
        fileExtension: format.fileExtension,
        elapsedMs: Math.round(performance.now() - startMs),
        totalFrames,
      } satisfies ExportDoneMessage,
      [buffer],
    );
  } catch (err) {
    for (const pending of completedFrames.values()) {
      pending.frame.close();
    }
    completedFrames.clear();
    cleanupPorts();
    await output.cancel().catch(() => undefined);
    throw err;
  } finally {
    activeOutput = null;
  }
}

workerScope.onmessage = (event: MessageEvent<ExportCoordinatorRequest>) => {
  const msg = event.data;
  if (msg.type === 'cancel') {
    canceled = true;
    void activeOutput?.cancel().catch(() => undefined);
    return;
  }
  if (msg.type === 'start') {
    void runExport(msg).catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      workerScope.postMessage({
        type: 'error',
        message,
      } satisfies ExportErrorMessage);
    });
  }
};
