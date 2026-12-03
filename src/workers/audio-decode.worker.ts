import {
  ALL_FORMATS,
  AudioSampleSink,
  BlobSource,
  FlacInputFormat,
  Input,
  IsobmffInputFormat,
  MatroskaInputFormat,
  OggInputFormat,
  WaveInputFormat,
} from 'mediabunny';

export interface ProbeRequest {
  type: 'probe';
  requestId: number;
  file: Blob;
}

export interface DecodeSegmentRequest {
  type: 'decode-segment';
  requestId: number;
  file: Blob;
  startTime: number;
  endTime: number;
  expectedSampleRate: number;
  expectedChannels: number;
}

export type DecodeWorkerRequest = ProbeRequest | DecodeSegmentRequest;

export interface ProbeResponse {
  type: 'probe-result';
  requestId: number;
  formatName: string;
  codec: string | null;
  sampleRate: number;
  numberOfChannels: number;
  duration: number;
  canDecode: boolean;
  supportsParallelSeek: boolean;
  title?: string;
  artist?: string;
  album?: string;
  lyrics?: string;
  coverBytes?: Uint8Array;
  coverMimeType?: string;
}

export interface DecodeProgressResponse {
  type: 'decode-progress';
  requestId: number;
  progress: number;
}

export interface DecodeSegmentResponse {
  type: 'decode-segment-result';
  requestId: number;
  sampleRate: number;
  numberOfChannels: number;
  frameCount: number;
  channels: Float32Array[];
  mono: Float32Array;
}

export interface DecodeErrorResponse {
  type: 'error';
  requestId: number;
  message: string;
}

export type DecodeWorkerResponse =
  ProbeResponse | DecodeProgressResponse | DecodeSegmentResponse | DecodeErrorResponse;

const workerScope = self as unknown as DedicatedWorkerGlobalScope;

function postWorkerMessage(message: DecodeWorkerResponse, transfer?: Transferable[]): void {
  if (transfer && transfer.length > 0) {
    workerScope.postMessage(message, transfer);
  } else {
    workerScope.postMessage(message);
  }
}

function formatSupportsParallelSeek(format: unknown): boolean {
  return (
    format instanceof IsobmffInputFormat ||
    format instanceof MatroskaInputFormat ||
    format instanceof WaveInputFormat ||
    format instanceof FlacInputFormat ||
    format instanceof OggInputFormat
  );
}

class FloatChannelAccumulator {
  private chunks: Float32Array[][] = [];
  private totalFrames = 0;
  readonly numberOfChannels: number;

  constructor(numberOfChannels: number) {
    this.numberOfChannels = numberOfChannels;
    for (let c = 0; c < numberOfChannels; c++) {
      this.chunks.push([]);
    }
  }

  append(channelSlices: Float32Array[], frameCount: number): void {
    if (frameCount <= 0) {
      return;
    }
    for (let c = 0; c < this.numberOfChannels; c++) {
      const slice = channelSlices[c];
      if (slice) {
        this.chunks[c]!.push(slice);
      }
    }
    this.totalFrames += frameCount;
  }

  finalize(): { channels: Float32Array[]; mono: Float32Array; frameCount: number } {
    const channels: Float32Array[] = [];
    const mono = new Float32Array(this.totalFrames);

    for (let c = 0; c < this.numberOfChannels; c++) {
      const merged = new Float32Array(this.totalFrames);
      let offset = 0;
      for (const chunk of this.chunks[c]!) {
        merged.set(chunk, offset);
        offset += chunk.length;
      }
      channels.push(merged);
    }

    const invChannels = 1 / Math.max(1, this.numberOfChannels);
    for (let i = 0; i < this.totalFrames; i++) {
      let sum = 0;
      for (let c = 0; c < this.numberOfChannels; c++) {
        sum += channels[c]![i]!;
      }
      mono[i] = sum * invChannels;
    }

    return { channels, mono, frameCount: this.totalFrames };
  }
}

async function handleProbe(req: ProbeRequest): Promise<void> {
  const input = new Input({
    source: new BlobSource(req.file),
    formats: ALL_FORMATS,
  });

  try {
    const format = await input.getFormat();
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) {
      throw new Error('No audio track found in the uploaded file.');
    }

    const [codec, canDecode, duration, tags] = await Promise.all([
      audioTrack.getCodec(),
      audioTrack.canDecode(),
      audioTrack.computeDuration(),
      input.getMetadataTags(),
    ]);

    const attachedCover = tags.images?.find((img) => img.kind === 'coverFront') ?? tags.images?.[0];
    const coverBytes = attachedCover ? new Uint8Array(attachedCover.data) : undefined;
    const transfer: Transferable[] = coverBytes ? [coverBytes.buffer] : [];

    const response: ProbeResponse = {
      type: 'probe-result',
      requestId: req.requestId,
      formatName: format.name,
      codec,
      sampleRate: audioTrack.sampleRate,
      numberOfChannels: audioTrack.numberOfChannels,
      duration,
      canDecode,
      supportsParallelSeek: formatSupportsParallelSeek(format),
      title: tags.title,
      artist: tags.artist,
      album: tags.album,
      lyrics: tags.lyrics,
      coverBytes,
      coverMimeType: attachedCover?.mimeType,
    };

    postWorkerMessage(response, transfer);
  } finally {
    input.dispose();
  }
}

async function handleDecodeSegment(req: DecodeSegmentRequest): Promise<void> {
  const input = new Input({
    source: new BlobSource(req.file),
    formats: ALL_FORMATS,
  });

  try {
    const audioTrack = await input.getPrimaryAudioTrack();
    if (!audioTrack) {
      throw new Error('No audio track found in the uploaded file.');
    }

    if (!(await audioTrack.canDecode())) {
      const codec = await audioTrack.getCodec();
      throw new Error(
        `Browser WebCodecs cannot decode audio codec "${codec ?? 'unknown'}" from this file.`,
      );
    }

    const sink = new AudioSampleSink(audioTrack);
    const sampleRate = audioTrack.sampleRate || req.expectedSampleRate;
    const numberOfChannels = audioTrack.numberOfChannels || req.expectedChannels;
    const accumulator = new FloatChannelAccumulator(numberOfChannels);

    const startTime = Math.max(0, req.startTime);
    const hasFiniteEnd = Number.isFinite(req.endTime);
    const targetStartFrame = Math.round(startTime * sampleRate);
    const targetEndFrame = hasFiniteEnd ? Math.round(req.endTime * sampleRate) : Infinity;

    let lastProgressReport = 0;
    const segmentDuration = hasFiniteEnd
      ? Math.max(0.01, req.endTime - startTime)
      : Math.max(0.01, await audioTrack.computeDuration());

    let cursorFrame = targetStartFrame;
    const iterator = hasFiniteEnd
      ? sink.samples(startTime, req.endTime)
      : sink.samples(startTime, undefined);

    for await (const sample of iterator) {
      try {
        const frames = sample.numberOfFrames;
        if (frames <= 0) {
          continue;
        }

        const sampleStartFrame = Math.round(sample.timestamp * sampleRate);
        const sampleEndFrame = sampleStartFrame + frames;

        if (sampleEndFrame <= cursorFrame) {
          continue;
        }
        if (sampleStartFrame >= targetEndFrame) {
          break;
        }

        const trimStart = Math.max(0, cursorFrame - sampleStartFrame);
        const trimEnd = Math.min(frames, targetEndFrame - sampleStartFrame);
        const copyCount = trimEnd - trimStart;

        if (copyCount <= 0) {
          continue;
        }

        const channelSlices: Float32Array[] = [];
        for (let c = 0; c < numberOfChannels; c++) {
          const planeIndex = Math.min(c, Math.max(0, sample.numberOfChannels - 1));
          const channelBuf = new Float32Array(copyCount);
          sample.copyTo(channelBuf, {
            planeIndex,
            format: 'f32-planar',
            frameOffset: trimStart,
            frameCount: copyCount,
          });
          channelSlices.push(channelBuf);
        }

        accumulator.append(channelSlices, copyCount);
        cursorFrame = sampleStartFrame + trimEnd;

        const now = performance.now();
        if (now - lastProgressReport > 75) {
          lastProgressReport = now;
          const elapsedSec = Math.max(0, cursorFrame / sampleRate - startTime);
          postWorkerMessage({
            type: 'decode-progress',
            requestId: req.requestId,
            progress: Math.min(0.99, elapsedSec / segmentDuration),
          });
        }
      } finally {
        sample.close();
      }
    }

    const { channels, mono, frameCount } = accumulator.finalize();
    const transfer: Transferable[] = [...channels.map((c) => c.buffer), mono.buffer];

    postWorkerMessage(
      {
        type: 'decode-segment-result',
        requestId: req.requestId,
        sampleRate,
        numberOfChannels,
        frameCount,
        channels,
        mono,
      },
      transfer,
    );
  } finally {
    input.dispose();
  }
}

workerScope.onmessage = async (event: MessageEvent<DecodeWorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'probe') {
      await handleProbe(req);
    } else if (req.type === 'decode-segment') {
      await handleDecodeSegment(req);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    postWorkerMessage({
      type: 'error',
      requestId: req.requestId,
      message,
    });
  }
};
