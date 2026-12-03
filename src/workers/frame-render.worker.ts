import { renderVisualizerFrame } from '../visualizer/renderer.ts';
import type { VisualizerConfig } from '../visualizer/types.ts';

export interface RenderWorkerConnectPortMessage {
  type: 'connect-port';
  port: MessagePort;
}

export interface RenderWorkerInitMessage {
  type: 'init';
  width: number;
  height: number;
  fps: number;
  duration: number;
  config: VisualizerConfig;
  palette: [string, string, string];
  imageBlob: Blob | null;
}

export interface RenderWorkerFrameMessage {
  type: 'render-frame';
  frameIndex: number;
  bands: Float32Array;
  waveform: Float32Array;
  rms: number;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
}

export interface RenderWorkerDisposeMessage {
  type: 'dispose';
}

export type RenderWorkerRequest =
  | RenderWorkerConnectPortMessage
  | RenderWorkerInitMessage
  | RenderWorkerFrameMessage
  | RenderWorkerDisposeMessage;

export interface RenderWorkerReadyResponse {
  type: 'ready';
}

export interface RenderWorkerFrameResult {
  type: 'frame-rendered';
  frameIndex: number;
  frame: VideoFrame | ImageBitmap;
  isVideoFrame: boolean;
}

export interface RenderWorkerErrorResponse {
  type: 'error';
  message: string;
}

export type RenderWorkerResponse =
  RenderWorkerReadyResponse | RenderWorkerFrameResult | RenderWorkerErrorResponse;

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

let activePort: MessagePort | null = null;
let replyTarget: DedicatedWorkerGlobalScope | MessagePort = workerScope;

function postReply(msg: RenderWorkerResponse, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    replyTarget.postMessage(msg, transfer);
  } else {
    replyTarget.postMessage(msg);
  }
}
let canvas: OffscreenCanvas | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
let workerState: {
  width: number;
  height: number;
  fps: number;
  duration: number;
  config: VisualizerConfig;
  palette: [string, string, string];
  bitmap: ImageBitmap | null;
} | null = null;

async function handleInit(msg: RenderWorkerInitMessage): Promise<void> {
  if (workerState?.bitmap) {
    workerState.bitmap.close();
  }

  let bitmap: ImageBitmap | null = null;
  if (msg.imageBlob) {
    bitmap = await createImageBitmap(msg.imageBlob);
  }

  canvas = new OffscreenCanvas(msg.width, msg.height);
  // Keep alpha: true to avoid Firefox WebCodecs VideoFrame opaque-canvas glitches
  ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx) {
    throw new Error('OffscreenCanvas 2D context is not available in worker.');
  }

  workerState = {
    width: msg.width,
    height: msg.height,
    fps: msg.fps,
    duration: msg.duration,
    config: msg.config,
    palette: msg.palette,
    bitmap,
  };

  postReply({ type: 'ready' });
}

function handleRenderFrame(msg: RenderWorkerFrameMessage): void {
  if (!canvas || !ctx || !workerState) {
    throw new Error('Render worker not initialized.');
  }

  const currentTime = msg.frameIndex / workerState.fps;
  renderVisualizerFrame({
    ctx,
    width: workerState.width,
    height: workerState.height,
    currentTime,
    duration: workerState.duration,
    analysis: {
      bands: msg.bands,
      waveform: msg.waveform,
      rms: msg.rms,
      bass: msg.bass,
      mid: msg.mid,
      treble: msg.treble,
      beat: msg.beat,
    },
    config: workerState.config,
    palette: workerState.palette,
    image: workerState.bitmap,
  });

  if (typeof VideoFrame !== 'undefined') {
    const frameDurationUs = Math.max(1, Math.round(1_000_000 / workerState.fps));
    const timestampUs = Math.round(currentTime * 1_000_000);
    const videoFrame = new VideoFrame(canvas, {
      timestamp: timestampUs,
      duration: frameDurationUs,
    });
    try {
      postReply(
        {
          type: 'frame-rendered',
          frameIndex: msg.frameIndex,
          frame: videoFrame,
          isVideoFrame: true,
        },
        [videoFrame as unknown as Transferable],
      );
      return;
    } catch {
      videoFrame.close();
    }
  }

  const bitmap = canvas.transferToImageBitmap();
  postReply(
    {
      type: 'frame-rendered',
      frameIndex: msg.frameIndex,
      frame: bitmap,
      isVideoFrame: false,
    },
    [bitmap],
  );
}

async function handleMessage(msg: RenderWorkerRequest): Promise<void> {
  try {
    if (msg.type === 'connect-port') {
      if (activePort) {
        activePort.close();
      }
      activePort = msg.port;
      replyTarget = msg.port;
      msg.port.onmessage = (portEvent: MessageEvent<RenderWorkerRequest>) => {
        void handleMessage(portEvent.data);
      };
      msg.port.start();
      return;
    }
    if (msg.type === 'init') {
      await handleInit(msg);
    } else if (msg.type === 'render-frame') {
      handleRenderFrame(msg);
    } else if (msg.type === 'dispose') {
      workerState?.bitmap?.close();
      workerState = null;
      canvas = null;
      ctx = null;
      activePort?.close();
      activePort = null;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    postReply({
      type: 'error',
      message,
    });
  }
}

workerScope.onmessage = (event: MessageEvent<RenderWorkerRequest>) => {
  void handleMessage(event.data);
};
