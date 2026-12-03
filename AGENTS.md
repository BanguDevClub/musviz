# AGENTS.md

Guide for AI coding agents and LLM collaborators working on **MusViz**.

## 1. Project Context

**MusViz** is a 100% client-side music visualizer studio and hardware-accelerated video exporter built for creators. Users upload an audio track and cover image, preview audio-reactive visualizer profiles (`bars`, `wave`, `circle`, `orbital`, `mirror`, `particles`) and layout presets (`top-left-backdrop` primary preset plus 5 alternatives) with custom text labels, and export MP4/MOV/MKV/WebM/MPEG-TS videos at `720p`, `1080p`, `1440p`, or `2160p` (`15`, `30`, or `60` fps) using **Mediabunny** and **WebCodecs**.

- **Repository**: `https://github.com/BanguDevClub/musviz`
- **Canonical URL & Deployment**: `https://musviz.cassiofernando.com/` via Cloudflare Workers Static Assets (`wrangler.jsonc`, `name: "musviz"`, `assets.directory: "./dist"`, `base: '/'` in `vite.config.ts`)
- **Package Manager**: `npm`

---

## 2. Tech Stack & Strict Dependency Constraints

### Runtime Dependencies (`dependencies`)

**Strict Rule**: Keep `dependencies` in `package.json` limited strictly to:

- `mediabunny` — container demuxing/muxing, WebCodecs orchestration, `AudioSampleSink`, `VideoSampleSource`, `AudioSampleSource`, PCM encoders, and metadata tags
- `react` (`^19.3.1`)
- `react-dom` (`^19.3.1`)

Do **not** add runtime UI kits, icon packages, state managers, CSS-in-JS runtimes, or `@mediabunny/*` extension packages to `dependencies` without explicit approval. Use inline SVGs (`src/components/Icons.tsx`) and CSS custom properties (`src/styles/global.css`).

### Development & Testing Tooling (`devDependencies`)

- **Bundler**: Vite 8 (Rolldown) with `worker.format: 'es'` and explicit `codeSplitting` groups for `vendor-react` and `vendor-mediabunny`
- **Language**: TypeScript 5.9 (`strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`)
- **Lint & Format**: ESLint 10 (`eslint-plugin-react-hooks` v7 + `eslint-plugin-react-refresh`), Prettier 3
- **Testing**: Vitest 5 (`jsdom` environment, `@testing-library/react`, `@testing-library/jest-dom`, `@vitest/coverage-v8`)

---

## 3. Repository Architecture

```text
src/
├── App.tsx                             # Root studio state, public sample/demo bootstrap, theme persistence, credits, export wiring
├── main.tsx                            # React StrictMode mount + global CSS import
├── styles/global.css                   # Theme-driven CSS variables, modal styles, effect cards, responsive studio grid
├── themes/
│   ├── themes.ts                       # 6 themes: dark, light, catppuccin-{latte,frappe,macchiato,mocha}
│   └── themes.test.ts
├── audio/
│   ├── fft.ts                          # Deterministic Radix-2 Cooley-Tukey FFT, Hann window, smoothing & packed export table
│   ├── decode-client.ts                # Mediabunny worker pool coordinator & AudioBuffer builder
│   ├── sample-track.ts                 # Loads bundled public sample MP3 & WebP cover ("Multifaros - The Factory")
│   ├── demo-track.ts                   # Procedural synthwave demo WAV (via Mediabunny WavOutputFormat) & SVG artwork
│   └── *.test.ts
├── visualizer/
│   ├── types.ts                        # Profiles, 9 toggleable effects, lyrics config, image presets, typography labels, palettes
│   ├── renderer.ts                     # Shared 2D renderer for HTMLCanvasElement & OffscreenCanvas (scales by height/1080)
│   └── renderer.test.ts
├── lyrics/
│   ├── parser.ts                       # Deterministic parser for Lyricsfile YAML (.lyricsfile.yaml), LRC, SRT, WebVTT, ASS, JSON & plain text
│   └── parser.test.ts
├── export/
│   ├── codecs.ts                       # All Mediabunny VIDEO_CODECS & AUDIO_CODECS, container formats, WebCodecs probing
│   ├── export-client.ts                # Spawns coordinator + K render workers linked via MessageChannel
│   └── *.test.ts
├── workers/
│   ├── audio-decode.worker.ts          # Mediabunny Input + BlobSource + AudioSampleSink probe & segment decode
│   ├── frame-render.worker.ts          # OffscreenCanvas frame rasterizer transferring VideoFrame / ImageBitmap over MessagePort
│   └── export-coordinator.worker.ts    # Precomputes FFT table, schedules K*2 sliding window, feeds Mediabunny Output
├── components/
│   ├── PreviewStage.tsx                # 16:9 canvas preview, lazy Web Audio playback, waveform scrubber, keyboard shortcuts
│   ├── InspectorPanel.tsx              # 6-step studio wizard (Media, Visualizer, Effects, Lyrics, Layout, Export) + step resets
│   ├── LyricsPanel.tsx                 # Timed/untimed multi-format lyrics editor, typography, karaoke & animation controls
│   ├── SavesModal.tsx                  # Multi-preset localStorage manager & JSON import/export dialog
│   ├── CreditsModal.tsx                # Credits & open-source licenses dialog (MIT by BanguDevClub, FMA sample, libs)
│   ├── ThemeSwitcher.tsx               # 6-theme dropdown with color swatches
│   ├── Icons.tsx                       # Zero-dependency inline SVG icons
│   └── Components.test.tsx
├── storage/
│   ├── saves.ts                        # localStorage multi-preset persistence & JSON import/export schema normalization
│   └── saves.test.ts
├── utils/
│   ├── image.ts                        # Normalizes SVG/WebP/oversized artwork into worker-safe raster Blobs
│   └── image.test.ts
└── test/
    ├── setup.ts                        # Vitest + jest-dom + ObjectURL polyfills
    └── canvas-mock.ts                  # Spyable CanvasRenderingContext2D mock for jsdom
```

---

## 4. Mediabunny Best Practices & Pipeline Design

1. **Always decode/encode in Web Workers, never on the UI thread**:
   - Decoding uses `Input({ source: new BlobSource(file), formats: ALL_FORMATS })` + `AudioSampleSink` inside `src/workers/audio-decode.worker.ts`.
   - Avoid `AudioBufferSink` / `AudioBufferSource` inside Workers because `AudioBuffer` is DOM-only and unavailable in Workers. Always use `AudioSample`, `AudioSampleSink`, and `AudioSampleSource` with `'f32-planar'` inside Workers.
2. **Parallel Segment Decoding with Integrity Verification**:
   - `decode-client.ts` splits tracks `>= 18s` across up to 4 workers when the container supports fast random-access seeking (`IsobmffInputFormat`, `MatroskaInputFormat`, `WaveInputFormat`, `FlacInputFormat`, `OggInputFormat`).
   - Boundary samples are trimmed by frame index and verified against expected track length; any frame-count drift automatically falls back to single-worker sequential decoding.
3. **Worker-Mesh Rendering (`MessageChannel`)**:
   - Avoid nested `new Worker()` inside Workers for cross-browser portability. `export-client.ts` spawns `1` coordinator worker and `K` `frame-render.worker.ts` instances on the main thread, then wires each render worker directly to `export-coordinator.worker.ts` via `MessageChannel` `MessagePort`s so `VideoFrame` / `ImageBitmap` objects transfer worker-to-worker with zero main-thread hops.
   - Maintain the bounded `maxInFlight = K * 2` sliding window so GPU/VRAM stays bounded even during `2160p @ 60fps` exports.
4. **Resource Disposal**:
   - Always close `AudioSample`, `VideoSample`, `VideoFrame`, and `ImageBitmap` in `finally` blocks, and call `input.dispose()` when finished.
   - Note: `new VideoSample(videoFrame, ...).close()` automatically closes the underlying `VideoFrame`; for `ImageBitmap` fallback transfers, close the `ImageBitmap` explicitly after `videoSource.add(sample)`.
5. **Codec & Container Rules**:
   - Always source codec lists from Mediabunny (`VIDEO_CODECS`, `AUDIO_CODECS`, `PCM_AUDIO_CODECS`, `NON_PCM_AUDIO_CODECS`).
   - Do **not** pass `quality` when configuring `PCM_AUDIO_CODECS` (`AudioEncodingConfig` forbids/ignores it for PCM).
   - For `opus`, resample automatically to `48000` Hz using `transform: { sampleRate: 48000 }` on `AudioSampleSource`.
   - Use `{ fastStart: 'in-memory' }` on `Mp4OutputFormat` and `MovOutputFormat`.

---

## 5. Browser & React Engineering Guardrails

- **React 19 `<StrictMode>` & `eslint-plugin-react-hooks` v7**:
  - Do not call `setState` synchronously inside `useEffect` bodies (`react-hooks/set-state-in-effect`); reset child component state via React `key` changes (e.g., `key={audioSessionId}` on `PreviewStage`) or async callbacks.
  - Create `AudioContext` lazily on user Play interaction (`ensureAudioContext`), guard `ctx.state !== 'closed'`, and clear `audioCtxRef.current = null` before calling `ctx.close()` so StrictMode double-invocations never trigger `DOMException: Can't close an AudioContext twice`.
  - Revoke previous `blob:` URLs when replacing state, not inside dependency-array `useEffect` cleanups (which StrictMode runs between simulated mounts).
- **Firefox Compatibility**:
  - Keep `{ alpha: true }` when acquiring `OffscreenCanvasRenderingContext2D` in `frame-render.worker.ts` to avoid Firefox WebCodecs opaque-canvas `VideoFrame` glitches.
  - Include explicit `width` and `height` attributes on SVG strings (`demo-track.ts`) and rasterize SVG/WebP images on the main thread (`utils/image.ts`) before transferring to Workers.
- **Deterministic Rendering Parity**:
  - Live preview (`analyzeAudioAtTime`) and parallel worker export (`precomputeExportAnalysisTable`) must stay deterministic and stateless per frame index (including `particles`, `ambientParticles`, `chromaticShift`, and `scanlines` via `hash01(seed)` + `currentTime`) so any worker can render any frame out of order with identical output across `720p`–`2160p` (`scale = height / 1080`). Keep effects GPU-friendly (Canvas 2D transforms/gradients, never `getImageData` pixel loops).
- **Worker TypeScript Lib Scope**:
  - Because `tsconfig.app.json` includes both `"DOM"` and `"WebWorker"` libs, cast `self as unknown as DedicatedWorkerGlobalScope` inside `src/workers/*.ts` before calling worker `postMessage(msg, transfer)`.

---

## 6. Quality-of-Life Commands & Verification

Run before finishing any change:

```bash
npm run validate        # Runs: format:check -> lint -> typecheck -> test -> build
```

Additional commands:

```bash
npm run dev             # Local dev server at http://localhost:5173/
npm run format          # Auto-format with Prettier
npm run lint:fix        # Auto-fix ESLint issues
npm run test            # Run Vitest unit & component tests
npm run test:coverage   # Run Vitest with V8 coverage report (text + html + lcov)
npm run typecheck       # Strict TypeScript check across app & node configs
npm run build           # Typecheck + production build into dist/
npm run preview         # Preview dist/ locally
npm run cf:dev          # Build + Cloudflare local preview (wrangler dev)
npm run deploy          # Build + deploy ./dist to Cloudflare (wrangler deploy)
npm run clean           # Remove dist/, coverage/, caches
npm run audit:deps      # Security audit for runtime dependencies
```

### Testing Conventions

- Place tests beside source modules as `*.test.ts` or `*.test.tsx`.
- Vitest uses `jsdom` with global cleanup in `src/test/setup.ts` and a reusable `CanvasRenderingContext2D` spy in `src/test/canvas-mock.ts`.
- Keep real Mediabunny roundtrip verification intact (e.g., `createDemoAudioFile` parsed back through `Input` + `BufferSource` in `src/export/codecs.test.ts`).
