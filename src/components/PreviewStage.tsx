import { useCallback, useEffect, useRef, useState } from 'react';
import { buildAudioBufferFromDecoded, type DecodedAudioAsset } from '../audio/decode-client.ts';
import { analyzeAudioAtTime, createFftScratch } from '../audio/fft.ts';
import { formatTimecode, renderVisualizerFrame } from '../visualizer/renderer.ts';
import type { VisualizerConfig } from '../visualizer/types.ts';
import type { LoadedImageAsset } from '../utils/image.ts';
import { PauseIcon, PlayIcon, VolumeIcon } from './Icons.tsx';

interface PreviewStageProps {
  audio: DecodedAudioAsset | null;
  image: LoadedImageAsset | null;
  config: VisualizerConfig;
  palette: [string, string, string];
  isDecoding: boolean;
  decodeStatus: { progress: number; label: string } | null;
}

export function PreviewStage({
  audio,
  image,
  config,
  palette,
  isDecoding,
  decodeStatus,
}: PreviewStageProps) {
  const stageCanvasRef = useRef<HTMLCanvasElement>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement>(null);
  const frameWrapRef = useRef<HTMLDivElement>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const fftScratchRef = useRef(createFftScratch());

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.85);

  const playStateRef = useRef({
    playing: false,
    offsetSec: 0,
    startedAtCtxSec: 0,
  });

  const duration = audio?.duration ?? 0;

  const stopAudioSource = useCallback(() => {
    const node = sourceNodeRef.current;
    if (node) {
      node.onended = null;
      try {
        node.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      node.disconnect();
      sourceNodeRef.current = null;
    }
  }, []);

  const ensureAudioContext = useCallback((sampleRate: number): AudioContext => {
    const existing = audioCtxRef.current;
    if (existing && existing.state !== 'closed') {
      return existing;
    }
    gainNodeRef.current = null;
    audioBufferRef.current = null;
    let ctx: AudioContext;
    try {
      ctx = new AudioContext({ sampleRate });
    } catch {
      ctx = new AudioContext();
    }
    audioCtxRef.current = ctx;
    return ctx;
  }, []);

  const closeAudioContext = useCallback(() => {
    stopAudioSource();
    audioBufferRef.current = null;
    gainNodeRef.current = null;
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => undefined);
    }
  }, [stopAudioSource]);

  // Reset cached AudioBuffer whenever audio prop changes
  useEffect(() => {
    stopAudioSource();
    audioBufferRef.current = null;
    playStateRef.current = { playing: false, offsetSec: 0, startedAtCtxSec: 0 };
  }, [audio, stopAudioSource]);

  useEffect(() => {
    return () => {
      closeAudioContext();
    };
  }, [closeAudioContext]);

  useEffect(() => {
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime(volume, audioCtxRef.current.currentTime);
    }
  }, [volume]);

  const startPlaybackFrom = useCallback(
    async (offsetSec: number) => {
      if (!audio || typeof AudioContext === 'undefined') {
        return;
      }
      const ctx = ensureAudioContext(audio.sampleRate);
      if (!audioBufferRef.current) {
        audioBufferRef.current = buildAudioBufferFromDecoded(ctx, audio);
      }

      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      stopAudioSource();

      const gain = gainNodeRef.current ?? ctx.createGain();
      gain.gain.setValueAtTime(volume, ctx.currentTime);
      gain.connect(ctx.destination);
      gainNodeRef.current = gain;

      const clampedOffset = Math.max(0, Math.min(offsetSec, Math.max(0, audio.duration - 0.02)));
      const source = ctx.createBufferSource();
      source.buffer = audioBufferRef.current;
      source.connect(gain);

      playStateRef.current = {
        playing: true,
        offsetSec: clampedOffset,
        startedAtCtxSec: ctx.currentTime,
      };
      setIsPlaying(true);

      source.onended = () => {
        if (sourceNodeRef.current !== source) {
          return;
        }
        sourceNodeRef.current = null;
        playStateRef.current = { playing: false, offsetSec: 0, startedAtCtxSec: 0 };
        setIsPlaying(false);
        setCurrentTime(0);
      };

      sourceNodeRef.current = source;
      source.start(0, clampedOffset);
    },
    [audio, ensureAudioContext, stopAudioSource, volume],
  );

  const togglePlayback = useCallback(() => {
    if (!audio) {
      return;
    }
    if (playStateRef.current.playing && audioCtxRef.current) {
      const elapsed = audioCtxRef.current.currentTime - playStateRef.current.startedAtCtxSec;
      const pausedAt = Math.min(audio.duration, playStateRef.current.offsetSec + elapsed);
      stopAudioSource();
      playStateRef.current = { playing: false, offsetSec: pausedAt, startedAtCtxSec: 0 };
      setIsPlaying(false);
      setCurrentTime(pausedAt);
    } else {
      void startPlaybackFrom(playStateRef.current.offsetSec);
    }
  }, [audio, startPlaybackFrom, stopAudioSource]);

  const seekTo = useCallback(
    (targetTime: number) => {
      if (!audio) {
        return;
      }
      const clamped = Math.max(0, Math.min(audio.duration, targetTime));
      if (playStateRef.current.playing) {
        void startPlaybackFrom(clamped);
      } else {
        playStateRef.current.offsetSec = clamped;
        setCurrentTime(clamped);
      }
    },
    [audio, startPlaybackFrom],
  );

  // Spacebar toggles play/pause when not typing in an input
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') {
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
        return;
      }
      e.preventDefault();
      togglePlayback();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayback]);

  // Continuous 60fps canvas renderer synchronized with audio time
  useEffect(() => {
    let rafId = 0;
    let lastUiSync = 0;

    const renderTick = (now: number) => {
      const canvas = stageCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          let t = playStateRef.current.offsetSec;
          if (playStateRef.current.playing && audioCtxRef.current && audio) {
            t += audioCtxRef.current.currentTime - playStateRef.current.startedAtCtxSec;
            t = Math.min(audio.duration, Math.max(0, t));
            if (now - lastUiSync > 50) {
              lastUiSync = now;
              setCurrentTime(t);
            }
          }

          const analysis = audio
            ? analyzeAudioAtTime(
                audio.monoPcm,
                audio.sampleRate,
                t,
                config.sensitivity,
                fftScratchRef.current,
              )
            : {
                bands: new Float32Array(96).map(
                  (_, i) => 0.1 + 0.14 * Math.sin(i * 0.25 + now * 0.002),
                ),
                waveform: new Float32Array(128).map(
                  (_, i) => 0.12 * Math.sin(i * 0.2 + now * 0.003),
                ),
                rms: 0.12,
                bass: 0.16,
                mid: 0.12,
                treble: 0.08,
                beat: 0.05,
              };

          renderVisualizerFrame({
            ctx,
            width: canvas.width,
            height: canvas.height,
            currentTime: t,
            duration: audio?.duration ?? 18,
            analysis,
            config,
            palette,
            image: image?.element ?? null,
          });
        }
      }

      rafId = requestAnimationFrame(renderTick);
    };

    rafId = requestAnimationFrame(renderTick);
    return () => cancelAnimationFrame(rafId);
  }, [audio, config, image, palette]);

  // Render waveform scrubber canvas
  useEffect(() => {
    const waveCanvas = waveformCanvasRef.current;
    if (!waveCanvas) {
      return;
    }
    const ctx = waveCanvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const w = waveCanvas.width;
    const h = waveCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const peaks = audio?.waveformPeaks;
    const progress = duration > 0 ? currentTime / duration : 0;

    if (!peaks || peaks.length === 0) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.fillRect(0, h / 2 - 1, w, 2);
      return;
    }

    const barCount = peaks.length;
    const step = w / barCount;
    const barW = Math.max(1.5, step * 0.68);
    const mid = h / 2;

    for (let i = 0; i < barCount; i++) {
      const frac = i / barCount;
      const amp = Math.max(0.06, peaks[i] ?? 0) * (h * 0.84);
      const x = i * step;
      ctx.fillStyle = frac <= progress ? palette[1] : 'rgba(148, 163, 184, 0.28)';
      ctx.fillRect(x, mid - amp / 2, barW, amp);
    }

    const playheadX = Math.max(1, Math.min(w - 2, progress * w));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(playheadX - 1, 0, 2, h);
  }, [audio, currentTime, duration, palette]);

  const handleScrub = (clientX: number, rect: DOMRect) => {
    if (!audio || rect.width <= 0) {
      return;
    }
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekTo(ratio * audio.duration);
  };

  const toggleFullscreen = () => {
    const el = frameWrapRef.current;
    if (!el) {
      return;
    }
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  };

  return (
    <section className="stage-card" aria-label="Live Visualizer Stage">
      <div className="stage-topbar">
        <div className="stage-pills">
          <span className="pill pill-accent">16:9 Live Preview</span>
          {audio ? (
            <>
              <span className="pill">
                {audio.formatName} • {(audio.codec ?? 'pcm').toUpperCase()}
              </span>
              <span className="pill">
                {Math.round(audio.sampleRate / 1000)} kHz • {audio.numberOfChannels}ch
              </span>
              <span className="pill" title="Mediabunny worker decoding mode">
                {audio.decodeMode === 'parallel-workers'
                  ? `Parallel Decode (${audio.workerCount} workers • ${audio.decodeTimeMs}ms)`
                  : `Mediabunny Decode (${audio.decodeTimeMs}ms)`}
              </span>
            </>
          ) : (
            <span className="pill">No audio loaded</span>
          )}
        </div>

        <button type="button" className="btn btn-sm" onClick={toggleFullscreen}>
          Fullscreen
        </button>
      </div>

      <div className="canvas-frame" ref={frameWrapRef}>
        <canvas
          ref={stageCanvasRef}
          width={1280}
          height={720}
          className="preview-canvas"
          aria-label="Music visualizer preview canvas"
        />
        {isDecoding && decodeStatus && (
          <div className="stage-overlay-hint">
            {decodeStatus.label} ({Math.round(decodeStatus.progress * 100)}%)
          </div>
        )}
        {!isDecoding && (
          <div className="stage-overlay-hint">
            {config.profile.toUpperCase()} • {config.imagePreset}
          </div>
        )}
      </div>

      <div className="transport-bar">
        <div
          className="waveform-scrubber"
          role="slider"
          tabIndex={0}
          aria-label="Audio timeline scrubber"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={(e) => handleScrub(e.clientX, e.currentTarget.getBoundingClientRect())}
          onKeyDown={(e) => {
            if (!audio) {
              return;
            }
            if (e.key === 'ArrowRight') {
              seekTo(currentTime + 5);
            } else if (e.key === 'ArrowLeft') {
              seekTo(currentTime - 5);
            }
          }}
        >
          <canvas ref={waveformCanvasRef} width={960} height={52} className="waveform-canvas" />
        </div>

        <div className="transport-controls">
          <div className="transport-left">
            <button
              type="button"
              className="btn btn-primary"
              onClick={togglePlayback}
              disabled={!audio || isDecoding}
            >
              {isPlaying ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => seekTo(0)}
              disabled={!audio || isDecoding}
            >
              Restart
            </button>
            <span className="time-readout">
              {formatTimecode(currentTime)} / {formatTimecode(duration)}
            </span>
          </div>

          <div className="transport-right">
            <label className="volume-control">
              <VolumeIcon size={15} />
              <span className="sr-only">Playback volume</span>
              <input
                type="range"
                className="range-input"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
