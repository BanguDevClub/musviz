# MusViz

<p align="center">
  <img src="public/og-preview.svg" alt="MusViz Studio Banner" width="760" />
</p>

<p align="center">
  <strong>Browser-native music visualizer studio and hardware-accelerated 4K video exporter powered by <a href="https://mediabunny.dev/">Mediabunny</a>, WebCodecs, and parallel Web Workers.</strong>
</p>

<p align="center">
  <a href="https://github.com/BanguDevClub/musviz">Repository</a> •
  <a href="https://bangudevclub.github.io/musviz/">Live Base URL (/musviz/)</a>
</p>

---

## Overview

**MusViz** lets musicians, producers, podcasters, and creators turn any audio track and cover artwork into a crisp music visualizer video **100% locally in the browser** — with zero backend servers, zero uploads, and minimal dependencies (`mediabunny`, `react`, `react-dom`).

### Core Features

- **Upload Audio & Cover Art**
  - Drag & drop or browse audio/video files (`MP3`, `WAV`, `FLAC`, `M4A`, `AAC`, `OGG`, `Opus`, `WebM`, `MP4`, `MOV`, `MKV`).
  - Automatically extracts container metadata (`title`, `artist`, `album`, and embedded front cover art) via Mediabunny `Input.getMetadataTags()`.
  - Built-in **1-click Synthwave Demo Generator** synthesized and muxed client-side using Mediabunny (`WavOutputFormat` + `AudioSampleSource`).
- **6 Audio-Reactive Visualizer Profiles**
  - **Spectrum Bars** — Gradient equalizer bars with floating peak-hold caps.
  - **Harmonic Wave** — Multi-layered oscilloscope ribbons with smooth quadratic interpolation.
  - **Radial Circle** — 360° symmetrical frequency ring pulsing around center stage.
  - **Orbital Rings** — Concentric rotating bass/mid/treble arcs + harmonic waveform ring.
  - **Dual Mirror** — Symmetrical center-horizon spectrum visualizer.
  - **Pulse Starfield** — Deterministic beat-reactive radial particles + shockwave + baseline spectrum.
- **6 Image Layout Presets & Custom Text Labels**
  - **Top-Left & Backdrop (Primary)** — Artwork framed on the top-left border alongside song title/artist/subtitle, paired with a blurred reactive full-bleed background.
  - **Center Vinyl** — Spinning vinyl record centerpiece with cover label.
  - **Split Showcase** — Editorial two-column layout pairing large cover sleeve with typography and spectrum.
  - **Lower-Third Card** — Minimalist bottom-left broadcast badge leaving wide stage room.
  - **Full Backdrop** — Atmospheric full-bleed dimmed backdrop with centered typography.
  - **Framed Center** — Centered album sleeve elevated above the spectrum baseline.
  - Editable **Song Title**, **Artist**, **Subtitle / Album**, 4 typography styles, and toggleable progress bar & timecode overlay.
- **6 Built-In Studio Themes**
  - **Dark Studio**, **Light Daylight**, and all 4 official **Catppuccin** variants (**Latte**, **Frappé**, **Macchiato**, **Mocha**), with optional automatic visualizer color palette sync.
- **4K 60fps Multi-Worker Export with Full Mediabunny Codec Support**
  - Export resolutions: **720p** (`1280×720`), **1080p** (`1920×1080`), **1440p** (`2560×1440`), **2160p 4K UHD** (`3840×2160`).
  - Frame rates: **15 fps**, **30 fps**, **60 fps**.
  - Containers: **MP4** (Fast Start), **QuickTime MOV**, **Matroska MKV**, **WebM**, **MPEG-TS**.
  - Exposes **every video codec** (`avc`, `hevc`, `vp9`, `av1`, `vp8`, `prores`) and **every audio codec** (`aac`, `opus`, `mp3`, `vorbis`, `flac`, `ac3`, `eac3`, `dts`, `truehd`, and all 14 built-in `PCM` encoders) defined by Mediabunny, with live browser `canEncodeVideo` / `canEncodeAudio` capability probing and container compatibility hints.

---

## Parallel Mediabunny Architecture

MusViz keeps the main UI thread completely unblocked during both **decoding** and **exporting** by orchestrating dedicated Web Workers connected directly via `MessageChannel`:

```text
┌──────────────────────────────────────────────────────────┐
│                     Main UI Thread                       │
│  React 19 Studio UI • Web Audio Playback • Live Canvas   │
└──────────────┬─────────────────────────────┬─────────────┘
               │ (BlobSource)                │ (Start + Control)
               ▼                             ▼
┌────────────────────────────┐   ┌───────────────────────────┐
│   Parallel Decode Workers  │   │  Export Coordinator       │
│  - Mediabunny Input +      │   │  - Precomputes FFT table  │
│    AudioSampleSink         │   │  - Mediabunny Output      │
│  - Multi-segment seekable  │   │  - VideoSampleSource +    │
│    decoding across workers │   │    AudioSampleSource      │
└────────────────────────────┘   └───────▲───────────▲───────┘
                                         │           │ MessagePort
                               ┌─────────┴──┐     ┌──┴─────────┐
                               │ Render W1  │ ... │ Render Wk  │
                               │ Offscreen  │     │ Offscreen  │
                               │ VideoFrame │     │ VideoFrame │
                               └────────────┘     └────────────┘
```

### Mediabunny Optimizations Used

- **Lazy `BlobSource` & `AudioSampleSink` in Workers**: Decodes audio chunks without copying raw container files into memory or requiring DOM `AudioBuffer` inside workers.
- **Parallel Segment Decoding**: Containers with fast seeking (`IsobmffInputFormat`, `MatroskaInputFormat`, `WaveInputFormat`, `FlacInputFormat`, `OggInputFormat`) split long tracks (`>= 18s`) across parallel decode workers using `AudioSampleSink.samples(start, end)` with sample-accurate frame trimming and automatic integrity fallback.
- **Zero-Copy Worker-to-Worker `VideoFrame` / `ImageBitmap` Pipeline**: `K` `OffscreenCanvas` render workers rasterize frames in parallel and transfer `VideoFrame` (or `ImageBitmap`) handles directly to the `Export Coordinator` over `MessageChannel` ports with a bounded `K * 2` sliding window for constant GPU VRAM usage even at 2160p 60fps.
- **Automatic Sample Rate Resampling & Fast Start**: Automatically resamples audio to `48 kHz` via Mediabunny `AudioSampleSource` `transform` when targeting `opus`, places `moov` atoms at the start (`fastStart: 'in-memory'`) for MP4/MOV, and embeds title, artist, and cover art tags into the exported container.

---

## Tech Stack & Dependencies

Runtime dependencies are strictly limited to:

- `mediabunny`
- `react`
- `react-dom`

---

## Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start local dev server (served at /musviz/)
npm run dev

# 3. Build for production
npm run build
```

### QoL Scripts

| Command                | Description                                                                     |
| ---------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`          | Start Vite development server at `/musviz/`                                     |
| `npm run dev:host`     | Expose dev server on local network (`--host`)                                   |
| `npm run build`        | Run TypeScript checks and build production bundle into `dist/`                  |
| `npm run preview`      | Preview the built `dist/` bundle locally                                        |
| `npm run typecheck`    | Run strict TypeScript typechecking (`tsconfig.app.json` & `tsconfig.node.json`) |
| `npm run lint`         | Run ESLint across all TypeScript/TSX sources                                    |
| `npm run lint:fix`     | Auto-fix ESLint issues where safe                                               |
| `npm run format`       | Format all project files with Prettier                                          |
| `npm run format:check` | Verify formatting without modifying files                                       |
| `npm run test`         | Run Vitest unit test suite                                                      |
| `npm run test:watch`   | Run Vitest in watch mode                                                        |
| `npm run validate`     | Full CI gate: `format:check` + `lint` + `typecheck` + `test` + `build`          |
| `npm run clean`        | Remove `dist/`, Vite cache, coverage, and ESLint cache                          |
| `npm run clean:all`    | Remove `node_modules/` alongside build/cache artifacts                          |
| `npm run reinstall`    | Wipe `node_modules/` and `package-lock.json` and run fresh `npm install`        |
| `npm run audit:deps`   | Audit production dependencies for vulnerabilities                               |

---

## Keyboard Shortcuts

- **`Space`** — Play / Pause preview (when focus is outside text inputs)
- **`Left` / `Right Arrow`** (when waveform scrubber is focused) — Seek -5s / +5s

---

## Repository

- GitHub: [https://github.com/BanguDevClub/musviz](https://github.com/BanguDevClub/musviz)
- Base URL: `/musviz/`
