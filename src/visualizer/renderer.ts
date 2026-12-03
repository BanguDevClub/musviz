import {
  ANALYSIS_BAND_COUNT,
  ANALYSIS_WAVE_POINTS,
  type AudioAnalysisFrame,
} from '../audio/fft.ts';
import {
  parseLyricsCached,
  resolveActiveLyricFrame,
  type LyricCue,
  type LyricWordToken,
} from '../lyrics/parser.ts';
import {
  LABEL_DEFINITIONS,
  getFontFamilyStack,
  type LabelKey,
  type LabelStyleConfig,
  type VisualizerConfig,
} from './types.ts';

export type AnyCanvas2DContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type RenderableImage = HTMLImageElement | ImageBitmap | OffscreenCanvas | HTMLCanvasElement;

export interface RenderFrameParams {
  ctx: AnyCanvas2DContext;
  width: number;
  height: number;
  currentTime: number;
  duration: number;
  analysis: AudioAnalysisFrame;
  config: VisualizerConfig;
  palette: [string, string, string];
  image: RenderableImage | null;
}

const CALM_STATIC_BANDS = new Float32Array(ANALYSIS_BAND_COUNT).fill(0.06);
const CALM_STATIC_WAVE = new Float32Array(ANALYSIS_WAVE_POINTS);

function resolveEffectiveAnalysis(
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
): AudioAnalysisFrame {
  if (config.effects.audioReactive) {
    return analysis;
  }
  return {
    bands: CALM_STATIC_BANDS,
    waveform: CALM_STATIC_WAVE,
    rms: 0,
    bass: 0,
    mid: 0,
    treble: 0,
    beat: 0,
  };
}

function getEffectiveGlow(config: VisualizerConfig): number {
  return config.effects.glow ? config.glowIntensity : 0;
}

function colorWithAlpha(hexColor: string, alpha: number): string {
  const clamped = Math.max(0, Math.min(1, alpha));
  const hex = hexColor.trim();
  if (hex.startsWith('#') && hex.length === 7) {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
  }
  if (hex.startsWith('#') && hex.length === 4) {
    const r = Number.parseInt(hex[1]! + hex[1]!, 16);
    const g = Number.parseInt(hex[2]! + hex[2]!, 16);
    const b = Number.parseInt(hex[3]! + hex[3]!, 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
  }
  return hex;
}

function resolveLabelColor(
  key: LabelKey,
  style: LabelStyleConfig,
  palette: [string, string, string],
): string {
  if (style.color && style.color !== 'auto') {
    return style.color;
  }
  switch (key) {
    case 'artist':
      return palette[1];
    case 'subtitle':
      return 'rgba(226, 232, 240, 0.78)';
    case 'title':
    default:
      return '#f8fafc';
  }
}

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getImageDimensions(img: RenderableImage): { width: number; height: number } {
  if ('naturalWidth' in img && img.naturalWidth > 0) {
    return { width: img.naturalWidth, height: img.naturalHeight };
  }
  return { width: img.width || 1, height: img.height || 1 };
}

function drawRoundedRectPath(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawImageCover(
  ctx: AnyCanvas2DContext,
  img: RenderableImage,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  extraScale = 1,
): void {
  const { width: iw, height: ih } = getImageDimensions(img);
  const scale = Math.max(dw / iw, dh / ih) * extraScale;
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) * 0.5;
  const sy = (ih - sh) * 0.5;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawProceduralFallbackArt(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: [string, string, string],
  analysis: AudioAnalysisFrame,
): void {
  const grad = ctx.createLinearGradient(x, y, x + w, y + h);
  grad.addColorStop(0, palette[0]);
  grad.addColorStop(0.55, palette[1]);
  grad.addColorStop(1, '#0f172a');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  const cx = x + w * 0.5;
  const cy = y + h * 0.5;
  const r = Math.min(w, h) * (0.28 + analysis.bass * 0.04);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = Math.max(1.5, w * 0.02);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
}

function drawBackdrop(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  scale: number,
  config: VisualizerConfig,
  palette: [string, string, string],
  analysis: AudioAnalysisFrame,
  image: RenderableImage | null,
): void {
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#090b12');
  baseGrad.addColorStop(0.5, '#111424');
  baseGrad.addColorStop(1, '#070910');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  const pulseScale = config.effects.beatPulse
    ? 1.03 + analysis.bass * 0.045 * config.effects.beatPulseAmount
    : 1.03;

  if (image) {
    ctx.save();
    if (config.backdropBlur > 0 && 'filter' in ctx) {
      const blurPx = config.backdropBlur * scale;
      ctx.filter = `blur(${blurPx.toFixed(1)}px) saturate(1.18)`;
    }
    const bleed = config.backdropBlur * scale * 2.2;
    drawImageCover(ctx, image, -bleed, -bleed, width + bleed * 2, height + bleed * 2, pulseScale);
    ctx.restore();
  } else {
    ctx.save();
    const orb1 = ctx.createRadialGradient(
      width * 0.2,
      height * 0.25,
      0,
      width * 0.2,
      height * 0.25,
      width * 0.55,
    );
    orb1.addColorStop(0, colorWithAlpha(palette[0], 0.34));
    orb1.addColorStop(1, 'transparent');
    ctx.fillStyle = orb1;
    ctx.fillRect(0, 0, width, height);

    const orb2 = ctx.createRadialGradient(
      width * 0.82,
      height * 0.78,
      0,
      width * 0.82,
      height * 0.78,
      width * 0.55,
    );
    orb2.addColorStop(0, colorWithAlpha(palette[1], 0.27));
    orb2.addColorStop(1, 'transparent');
    ctx.fillStyle = orb2;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  ctx.fillStyle = `rgba(7, 9, 16, ${Math.max(0.08, Math.min(0.94, config.backdropDim))})`;
  ctx.fillRect(0, 0, width, height);

  const tintGrad = ctx.createRadialGradient(
    width * 0.18,
    height * 0.22,
    0,
    width * 0.28,
    height * 0.3,
    width * 0.72,
  );
  tintGrad.addColorStop(0, colorWithAlpha(palette[0], image ? 0.18 : 0.1));
  tintGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = tintGrad;
  ctx.fillRect(0, 0, width, height);

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    height * 0.2,
    width * 0.5,
    height * 0.5,
    width * 0.72,
  );
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(4, 6, 12, 0.58)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawBassFlashEffect(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
): void {
  if (!config.effects.bassFlash) {
    return;
  }
  const energy = Math.min(1, analysis.bass * 0.55 + analysis.beat * 0.6);
  const strength = energy * config.effects.bassFlashIntensity * 0.42;
  if (strength <= 0.01) {
    return;
  }

  ctx.save();
  const edgeGrad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    height * 0.28,
    width * 0.5,
    height * 0.5,
    width * 0.74,
  );
  edgeGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  edgeGrad.addColorStop(0.65, colorWithAlpha(palette[0], strength * 0.45));
  edgeGrad.addColorStop(1, colorWithAlpha(palette[1], strength));
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function drawAmbientParticlesEffect(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  if (!config.effects.ambientParticles) {
    return;
  }
  const count = Math.max(8, Math.round(config.effects.ambientParticleDensity));
  const glow = getEffectiveGlow(config);

  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = 10 * glow * scale;
  }

  const driftBoost = 1 + analysis.rms * 1.4 + analysis.bass * 0.8;
  for (let i = 0; i < count; i++) {
    const startX = hash01(i * 11 + 1);
    const startY = hash01(i * 17 + 3);
    const speedY = (0.018 + hash01(i * 23 + 7) * 0.035) * driftBoost;
    const swayFreq = 0.4 + hash01(i * 29 + 5) * 0.8;
    const swayAmp = (12 + hash01(i * 31 + 2) * 28) * scale;

    const yFrac = (1 + startY - ((currentTime * speedY) % 1)) % 1;
    const px = startX * width + Math.sin(currentTime * swayFreq + i) * swayAmp;
    const py = yFrac * height;
    const radius = (1.6 + hash01(i * 37 + 9) * 3.4 + analysis.beat * 1.6) * scale;
    const alpha =
      Math.sin(yFrac * Math.PI) * (0.22 + hash01(i * 41 + 4) * 0.35 + analysis.rms * 0.25);

    ctx.fillStyle = palette[i % 3]!;
    ctx.globalAlpha = Math.max(0.04, Math.min(0.85, alpha));
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawScanlinesEffect(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  config: VisualizerConfig,
  scale: number,
): void {
  if (!config.effects.scanlines || config.effects.scanlinesIntensity <= 0) {
    return;
  }
  const step = Math.max(4, Math.round(6 * scale));
  const lineHeight = Math.max(1, Math.round(2 * scale));
  const alpha = Math.max(0.02, Math.min(0.45, config.effects.scanlinesIntensity * 0.72));

  ctx.save();
  ctx.fillStyle = `rgba(4, 6, 12, ${alpha.toFixed(3)})`;
  for (let y = 0; y < height; y += step) {
    ctx.fillRect(0, y, width, lineHeight);
  }
  ctx.restore();
}

function drawFramedArtwork(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  size: number,
  cornerRadius: number,
  image: RenderableImage | null,
  palette: [string, string, string],
  analysis: AudioAnalysisFrame,
  scale: number,
  glowIntensity: number,
  motion: { dx: number; dy: number; tilt: number },
): void {
  const cx = x + size * 0.5 + motion.dx;
  const cy = y + size * 0.5 + motion.dy;
  const half = size * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  if (motion.tilt !== 0) {
    ctx.rotate(motion.tilt);
  }

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 32 * scale;
  ctx.shadowOffsetY = 12 * scale;

  drawRoundedRectPath(ctx, -half, -half, size, size, cornerRadius);
  ctx.fillStyle = '#111420';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, -half, -half, size, size, cornerRadius);
  ctx.clip();
  if (image) {
    drawImageCover(ctx, image, -half, -half, size, size, 1);
  } else {
    drawProceduralFallbackArt(ctx, -half, -half, size, size, palette, analysis);
  }
  ctx.restore();

  ctx.save();
  const borderGrad = ctx.createLinearGradient(-half, -half, half, half);
  borderGrad.addColorStop(0, palette[0]);
  borderGrad.addColorStop(0.5, palette[1]);
  borderGrad.addColorStop(1, palette[2]);
  if (glowIntensity > 0) {
    ctx.shadowColor = palette[0];
    ctx.shadowBlur = (10 + analysis.beat * 18) * glowIntensity * scale;
  }
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = Math.max(2, 3 * scale);
  drawRoundedRectPath(ctx, -half, -half, size, size, cornerRadius);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function getArtworkMotionOffset(
  config: VisualizerConfig,
  analysis: AudioAnalysisFrame,
  currentTime: number,
  scale: number,
): { dx: number; dy: number; tilt: number } {
  if (!config.effects.artworkMotion) {
    return { dx: 0, dy: 0, tilt: 0 };
  }
  const amt = config.effects.artworkMotionAmount;
  return {
    dx: Math.sin(currentTime * 1.1) * 4 * amt * scale,
    dy: Math.cos(currentTime * 1.55) * 6 * amt * scale,
    tilt: Math.sin(currentTime * 0.85) * (0.018 + analysis.bass * 0.012) * amt,
  };
}

function drawEllipsisText(
  ctx: AnyCanvas2DContext,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  if (!text) {
    return;
  }
  if (ctx.measureText(text).width <= maxWidth) {
    ctx.fillText(text, x, y);
    return;
  }
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  ctx.fillText(`${trimmed}…`, x, y);
}

function estimateLabelsHeight(
  config: VisualizerConfig,
  scale: number,
  presetSizeScale = 1,
): number {
  let height = 0;
  for (const def of LABEL_DEFINITIONS) {
    if (!config[def.key].trim()) {
      continue;
    }
    const pxSize = Math.max(
      8,
      Math.round(config.labels[def.key].fontSize * scale * presetSizeScale),
    );
    height += pxSize * config.labelLineSpacing;
  }
  return height;
}

function drawLabels(
  ctx: AnyCanvas2DContext,
  regionX: number,
  regionY: number,
  maxWidth: number,
  presetAlign: CanvasTextAlign,
  config: VisualizerConfig,
  palette: [string, string, string],
  analysis: AudioAnalysisFrame,
  scale: number,
  presetSizeScale = 1,
): number {
  const align: CanvasTextAlign = config.labelAlign === 'auto' ? presetAlign : config.labelAlign;
  const anchorX =
    align === 'center'
      ? regionX + maxWidth * 0.5
      : align === 'right'
        ? regionX + maxWidth
        : regionX;

  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 14 * scale;
  ctx.shadowOffsetY = 3 * scale;

  let cursorY = regionY + config.labelOffsetY * scale;

  for (const def of LABEL_DEFINITIONS) {
    const rawText = config[def.key].trim();
    if (!rawText) {
      continue;
    }
    const style = config.labels[def.key];
    const displayText = style.uppercase ? rawText.toUpperCase() : rawText;
    const pxSize = Math.max(8, Math.round(style.fontSize * scale * presetSizeScale));
    const fontPrefix = style.italic ? 'italic ' : '';
    const stack = getFontFamilyStack(style.fontFamily);
    ctx.font = `${fontPrefix}${style.fontWeight} ${pxSize}px ${stack}`;
    if ('letterSpacing' in ctx) {
      ctx.letterSpacing = `${(style.letterSpacing * scale).toFixed(2)}px`;
    }

    if (def.key === 'title' && config.effects.chromaticShift) {
      const split = (1.5 + analysis.beat * 5.5) * config.effects.chromaticShiftAmount * scale;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
      drawEllipsisText(ctx, displayText, anchorX - split, cursorY, maxWidth);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
      drawEllipsisText(ctx, displayText, anchorX + split, cursorY, maxWidth);
      ctx.restore();
    }

    ctx.fillStyle = resolveLabelColor(def.key, style, palette);
    drawEllipsisText(ctx, displayText, anchorX, cursorY, maxWidth);
    cursorY += pxSize * config.labelLineSpacing;
  }

  ctx.restore();
  return cursorY;
}

function createSpectrumGradient(
  ctx: AnyCanvas2DContext,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  palette: [string, string, string],
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0, palette[0]);
  g.addColorStop(0.5, palette[1]);
  g.addColorStop(1, palette[2]);
  return g;
}

function sampleBandInterpolated(bands: Float32Array, index: number, total: number): number {
  if (bands.length === 0) {
    return 0;
  }
  const pos = (index / Math.max(1, total - 1)) * (bands.length - 1);
  const i0 = Math.floor(pos);
  const i1 = Math.min(bands.length - 1, i0 + 1);
  const frac = pos - i0;
  return (bands[i0] ?? 0) * (1 - frac) + (bands[i1] ?? 0) * frac;
}

function drawBarsProfile(
  ctx: AnyCanvas2DContext,
  box: { x: number; y: number; w: number; h: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
): void {
  const count = config.barCount;
  const gap = Math.max(2 * scale, (box.w / count) * 0.28);
  const barW = Math.max(2 * scale, (box.w - gap * (count - 1)) / count);
  const grad = createSpectrumGradient(ctx, box.x, box.y + box.h, box.x + box.w, box.y, palette);
  const glow = getEffectiveGlow(config);

  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = (16 + analysis.beat * 14) * glow * scale;
  }
  ctx.fillStyle = grad;

  for (let i = 0; i < count; i++) {
    const val = Math.max(0.03, Math.min(1, sampleBandInterpolated(analysis.bands, i, count)));
    const barH = Math.max(6 * scale, val * box.h * 0.92);
    const bx = box.x + i * (barW + gap);
    const by = box.y + box.h - barH;
    drawRoundedRectPath(ctx, bx, by, barW, barH, barW * 0.45);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(bx, Math.max(box.y, by - 5 * scale), barW, Math.max(2, 2.5 * scale));
    ctx.fillStyle = grad;
  }

  if (config.effects.mirrorReflection) {
    ctx.shadowBlur = 0;
    const reflH = Math.min(36 * scale, box.h * 0.28);
    ctx.globalAlpha = config.effects.reflectionOpacity * 0.55;
    for (let i = 0; i < count; i++) {
      const val = Math.max(0.03, Math.min(1, sampleBandInterpolated(analysis.bands, i, count)));
      const barH = Math.max(4 * scale, val * reflH);
      const bx = box.x + i * (barW + gap);
      drawRoundedRectPath(ctx, bx, box.y + box.h + 4 * scale, barW, barH, barW * 0.4);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawMirrorProfile(
  ctx: AnyCanvas2DContext,
  box: { x: number; y: number; w: number; h: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
): void {
  const count = config.barCount;
  const gap = Math.max(2 * scale, (box.w / count) * 0.28);
  const barW = Math.max(2 * scale, (box.w - gap * (count - 1)) / count);
  const midY = box.y + box.h * 0.5;
  const grad = createSpectrumGradient(ctx, box.x, box.y, box.x + box.w, box.y + box.h, palette);
  const glow = getEffectiveGlow(config);

  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[0];
    ctx.shadowBlur = 18 * glow * scale;
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.beginPath();
  ctx.moveTo(box.x, midY);
  ctx.lineTo(box.x + box.w, midY);
  ctx.stroke();

  ctx.fillStyle = grad;
  for (let i = 0; i < count; i++) {
    const val = Math.max(0.03, Math.min(1, sampleBandInterpolated(analysis.bands, i, count)));
    const halfH = Math.max(4 * scale, val * box.h * 0.47);
    const bx = box.x + i * (barW + gap);
    drawRoundedRectPath(ctx, bx, midY - halfH, barW, halfH * 2, barW * 0.45);
    ctx.fill();
  }
  ctx.restore();
}

function drawWaveProfile(
  ctx: AnyCanvas2DContext,
  box: { x: number; y: number; w: number; h: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  const pts = analysis.waveform;
  const midY = box.y + box.h * 0.52;
  const amp = box.h * 0.44 * (0.85 + analysis.bass * 0.35);
  const glow = getEffectiveGlow(config);

  const drawRibbon = (
    phaseShift: number,
    ampMult: number,
    stroke: string,
    fillAlpha: number,
    lineW: number,
  ) => {
    ctx.save();
    ctx.beginPath();
    const stepX = box.w / Math.max(1, pts.length - 1);

    for (let i = 0; i < pts.length; i++) {
      const px = box.x + i * stepX;
      const harmonic =
        Math.sin((i / pts.length) * Math.PI * 3 + currentTime * 3.2 + phaseShift) *
        0.18 *
        analysis.mid;
      const raw = (pts[i] ?? 0) * ampMult + harmonic;
      const envelope = Math.sin((i / (pts.length - 1)) * Math.PI);
      const py = midY - raw * amp * (0.3 + 0.7 * envelope);

      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        const prevX = box.x + (i - 1) * stepX;
        const prevH =
          Math.sin(((i - 1) / pts.length) * Math.PI * 3 + currentTime * 3.2 + phaseShift) *
          0.18 *
          analysis.mid;
        const prevRaw = (pts[i - 1] ?? 0) * ampMult + prevH;
        const prevEnv = Math.sin(((i - 1) / (pts.length - 1)) * Math.PI);
        const prevY = midY - prevRaw * amp * (0.3 + 0.7 * prevEnv);
        const cx = (prevX + px) * 0.5;
        const cy = (prevY + py) * 0.5;
        ctx.quadraticCurveTo(prevX, prevY, cx, cy);
      }
    }

    if (glow > 0) {
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 18 * glow * scale;
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineW * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (fillAlpha > 0) {
      ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.lineTo(box.x, box.y + box.h);
      ctx.closePath();
      const fillGrad = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
      fillGrad.addColorStop(0, colorWithAlpha(palette[1], fillAlpha));
      fillGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fillGrad;
      ctx.shadowBlur = 0;
      ctx.fill();
    }
    ctx.restore();
  };

  drawRibbon(2.1, 0.65, palette[2], 0, 2.6);
  drawRibbon(1.05, 0.82, palette[0], 0.16, 3.4);
  drawRibbon(0, 1.0, palette[1], 0.22, 4.5);

  if (config.effects.mirrorReflection) {
    drawRibbon(0, -0.42, colorWithAlpha(palette[1], config.effects.reflectionOpacity), 0, 2.5);
  }
}

function drawCircleProfile(
  ctx: AnyCanvas2DContext,
  cx: number,
  cy: number,
  baseRadius: number,
  maxBarHeight: number,
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  const count = Math.max(48, config.barCount);
  const beatMult = config.effects.beatPulse ? config.effects.beatPulseAmount : 0;
  const pulseRadius = baseRadius * (1 + (analysis.bass * 0.08 + analysis.beat * 0.05) * beatMult);
  const glow = getEffectiveGlow(config);

  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = (16 + analysis.beat * 14) * glow * scale;
  }

  ctx.strokeStyle = palette[0];
  ctx.lineWidth = Math.max(2, 3 * scale);
  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
  ctx.stroke();

  const spin = currentTime * 0.22;
  const barWidth = Math.max(2.5 * scale, ((2 * Math.PI * pulseRadius) / count) * 0.55);

  for (let i = 0; i < count; i++) {
    const half = count / 2;
    const symIdx = i < half ? i : count - 1 - i;
    const val = Math.max(0.04, Math.min(1, sampleBandInterpolated(analysis.bands, symIdx, half)));
    const len = val * maxBarHeight;
    const angle = (i / count) * Math.PI * 2 - Math.PI * 0.5 + spin;

    const x0 = cx + Math.cos(angle) * (pulseRadius + 5 * scale);
    const y0 = cy + Math.sin(angle) * (pulseRadius + 5 * scale);
    const x1 = cx + Math.cos(angle) * (pulseRadius + 5 * scale + len);
    const y1 = cy + Math.sin(angle) * (pulseRadius + 5 * scale + len);

    const t = symIdx / Math.max(1, half - 1);
    ctx.strokeStyle = t < 0.35 ? palette[0] : t < 0.7 ? palette[1] : palette[2];
    ctx.lineWidth = barWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOrbitalProfile(
  ctx: AnyCanvas2DContext,
  cx: number,
  cy: number,
  radius: number,
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  const glow = getEffectiveGlow(config);
  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = 18 * glow * scale;
  }

  const rings = [
    {
      r: radius * (0.65 + analysis.bass * 0.14),
      speed: 0.7,
      color: palette[0],
      energy: analysis.bass,
      segments: 3,
      width: 6 * scale,
    },
    {
      r: radius * (0.9 + analysis.mid * 0.12),
      speed: -0.5,
      color: palette[1],
      energy: analysis.mid,
      segments: 4,
      width: 4.5 * scale,
    },
    {
      r: radius * (1.16 + analysis.treble * 0.14),
      speed: 0.95,
      color: palette[2],
      energy: analysis.treble,
      segments: 6,
      width: 3 * scale,
    },
  ];

  for (const ring of rings) {
    const arcSpan = (Math.PI * 2) / ring.segments;
    const fillSpan = arcSpan * (0.42 + ring.energy * 0.44);
    const offset = currentTime * ring.speed;

    ctx.strokeStyle = ring.color;
    ctx.lineWidth = ring.width;
    ctx.lineCap = 'round';

    for (let s = 0; s < ring.segments; s++) {
      const start = offset + s * arcSpan;
      ctx.beginPath();
      ctx.arc(cx, cy, ring.r, start, start + fillSpan);
      ctx.stroke();
    }

    const nodeAngle = offset * 1.4;
    const nx = cx + Math.cos(nodeAngle) * ring.r;
    const ny = cy + Math.sin(nodeAngle) * ring.r;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, ny, (4 + ring.energy * 5) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  const pts = analysis.waveform.length;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2.4 * scale;
  ctx.beginPath();
  for (let i = 0; i <= pts; i++) {
    const idx = i % pts;
    const angle = (i / pts) * Math.PI * 2;
    const r = radius * 0.45 + (analysis.waveform[idx] ?? 0) * radius * 0.18;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function hash01(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function drawParticlesProfile(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  box: { x: number; y: number; w: number; h: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const particleCount = 90;
  const glow = getEffectiveGlow(config);

  ctx.save();
  if (glow > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = 12 * glow * scale;
  }

  const speedBoost = 0.22 + analysis.bass * 0.35 + analysis.rms * 0.25;
  for (let i = 0; i < particleCount; i++) {
    const angle = hash01(i * 3 + 1) * Math.PI * 2 + currentTime * (hash01(i * 5 + 2) - 0.5) * 0.12;
    const basePhase = hash01(i * 7 + 3);
    const radialTravel = (basePhase + currentTime * speedBoost * 0.16) % 1;
    const dist = radialTravel * Math.max(width, height) * 0.58;
    const px = cx + Math.cos(angle) * dist;
    const py = cy + Math.sin(angle) * dist;
    const size = (1.5 + radialTravel * 4.5 + analysis.beat * 3) * scale;
    const alpha = Math.sin(radialTravel * Math.PI) * (0.45 + analysis.rms * 0.55);

    ctx.fillStyle = palette[i % 3]!;
    ctx.globalAlpha = Math.max(0.05, Math.min(1, alpha));
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const shockRadius =
    Math.min(width, height) * (0.14 + analysis.bass * 0.18 + analysis.beat * 0.08);
  ctx.strokeStyle = palette[0];
  ctx.lineWidth = (2.5 + analysis.beat * 4) * scale;
  ctx.beginPath();
  ctx.arc(cx, cy, shockRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  drawBarsProfile(
    ctx,
    { x: box.x, y: box.y + box.h * 0.45, w: box.w, h: box.h * 0.55 },
    analysis,
    config,
    palette,
    scale,
  );
}

function drawProgressOverlay(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  currentTime: number,
  duration: number,
  palette: [string, string, string],
  scale: number,
): void {
  const padX = 48 * scale;
  const barY = height - 34 * scale;
  const barW = width - padX * 2;
  const barH = Math.max(3, 5 * scale);
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;

  ctx.save();
  drawRoundedRectPath(ctx, padX, barY, barW, barH, barH * 0.5);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.fill();

  if (progress > 0) {
    drawRoundedRectPath(ctx, padX, barY, Math.max(barH, barW * progress), barH, barH * 0.5);
    ctx.fillStyle = createSpectrumGradient(ctx, padX, barY, padX + barW, barY, palette);
    ctx.fill();
  }

  const labelFontSize = Math.round(16 * scale);
  ctx.font = `600 ${labelFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.textBaseline = 'bottom';

  ctx.textAlign = 'left';
  ctx.fillText(formatTimecode(currentTime), padX, barY - 8 * scale);

  ctx.textAlign = 'right';
  ctx.fillText(formatTimecode(duration), padX + barW, barY - 8 * scale);
  ctx.restore();
}

function drawProfileDispatch(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  box: { x: number; y: number; w: number; h: number },
  center: { cx: number; cy: number; radius: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  switch (config.profile) {
    case 'wave':
      drawWaveProfile(ctx, box, analysis, config, palette, scale, currentTime);
      break;
    case 'mirror':
      drawMirrorProfile(ctx, box, analysis, config, palette, scale);
      break;
    case 'circle':
      drawCircleProfile(
        ctx,
        center.cx,
        center.cy,
        center.radius,
        Math.min(width, height) * 0.17,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    case 'orbital':
      drawOrbitalProfile(
        ctx,
        center.cx,
        center.cy,
        center.radius * 1.15,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    case 'particles':
      drawParticlesProfile(ctx, width, height, box, analysis, config, palette, scale, currentTime);
      break;
    case 'bars':
    default:
      drawBarsProfile(ctx, box, analysis, config, palette, scale);
      break;
  }
}

function renderVisualizerProfileInRegion(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  box: { x: number; y: number; w: number; h: number },
  center: { cx: number; cy: number; radius: number },
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  currentTime: number,
): void {
  if (config.effects.chromaticShift) {
    const splitPx = (2 + analysis.beat * 8) * config.effects.chromaticShiftAmount * scale;
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.translate(-splitPx, 0);
    drawProfileDispatch(
      ctx,
      width,
      height,
      box,
      center,
      analysis,
      config,
      ['#22d3ee', '#38bdf8', '#22d3ee'],
      scale,
      currentTime,
    );
    ctx.translate(splitPx * 2, 0);
    drawProfileDispatch(
      ctx,
      width,
      height,
      box,
      center,
      analysis,
      config,
      ['#f43f5e', '#fb7185', '#f43f5e'],
      scale,
      currentTime,
    );
    ctx.restore();
  }

  drawProfileDispatch(
    ctx,
    width,
    height,
    box,
    center,
    analysis,
    config,
    palette,
    scale,
    currentTime,
  );
}

interface RenderWordToken {
  text: string;
  startTime: number;
  endTime: number;
}

interface MeasuredLyricItem {
  cue: LyricCue;
  lines: string[];
  wrappedWords?: RenderWordToken[][];
  isActive: boolean;
  distance: number;
}

function buildRenderableWordTokens(cue: LyricCue, uppercase: boolean): RenderWordToken[] {
  const sourceWords: LyricWordToken[] | undefined = cue.words;
  if (sourceWords && sourceWords.length > 0) {
    return sourceWords.map((w, idx, arr) => {
      let text = uppercase ? w.text.toUpperCase() : w.text;
      // Preserve natural spaces when Enhanced LRC / ASS / VTT tokens omitted trailing spaces
      if (idx < arr.length - 1 && !/\s$/.test(text) && !/^\s/.test(arr[idx + 1]!.text)) {
        text = `${text} `;
      }
      return { text, startTime: w.startTime, endTime: w.endTime };
    });
  }

  // Synthesize proportional word spans across the cue duration when only line timings exist
  const displayText = uppercase ? cue.text.toUpperCase() : cue.text;
  const parts = displayText.match(/\S+\s*/g) ?? [displayText];
  const span = Math.max(0.15, cue.endTime - cue.startTime);
  const totalChars = Math.max(
    1,
    parts.reduce((acc, p) => acc + p.length, 0),
  );
  let cursor = cue.startTime;

  return parts.map((part) => {
    const dur = span * (part.length / totalChars);
    const token: RenderWordToken = {
      text: part,
      startTime: cursor,
      endTime: cursor + Math.max(0.05, dur),
    };
    cursor += dur;
    return token;
  });
}

function wrapWordTokens(
  ctx: AnyCanvas2DContext,
  tokens: RenderWordToken[],
  maxWidth: number,
): RenderWordToken[][] {
  const lines: RenderWordToken[][] = [];
  let current: RenderWordToken[] = [];
  let currentStr = '';

  for (const tok of tokens) {
    const subParts = tok.text.split('\n');
    for (let s = 0; s < subParts.length; s++) {
      const partText = subParts[s]!;
      if (s > 0) {
        if (current.length > 0) {
          lines.push(current);
        }
        current = [];
        currentStr = '';
      }
      if (!partText) {
        continue;
      }
      const nextTok: RenderWordToken = {
        text: partText,
        startTime: tok.startTime,
        endTime: tok.endTime,
      };
      const candidate = `${currentStr}${partText}`.trimEnd();
      if (current.length > 0 && ctx.measureText(candidate).width > maxWidth) {
        lines.push(current);
        current = [nextTok];
        currentStr = partText;
      } else {
        current.push(nextTok);
        currentStr += partText;
      }
    }
  }

  if (current.length > 0) {
    lines.push(current);
  }
  return lines;
}

function wrapLyricLines(ctx: AnyCanvas2DContext, rawText: string, maxWidth: number): string[] {
  const paragraphs = rawText.split('\n');
  const wrapped: string[] = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      continue;
    }
    const words = trimmed.split(/\s+/);
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxWidth || !currentLine) {
        currentLine = candidate;
      } else {
        wrapped.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      wrapped.push(currentLine);
    }
  }

  return wrapped;
}

function drawWordSyncedLine(
  ctx: AnyCanvas2DContext,
  tokens: RenderWordToken[],
  width: number,
  marginX: number,
  align: 'left' | 'center' | 'right',
  baseY: number,
  rowFontSize: number,
  scale: number,
  adjustedTime: number,
  config: VisualizerConfig['lyrics'],
  activeColor: string,
  accentColor: string,
  inactiveOpacity: number,
  analysis: AudioAnalysisFrame,
): void {
  const joinedTrimmed = tokens
    .map((t, idx) => (idx === tokens.length - 1 ? t.text.trimEnd() : t.text))
    .join('');
  const totalW = ctx.measureText(joinedTrimmed).width;
  const lineStartX =
    align === 'left'
      ? marginX
      : align === 'right'
        ? width - marginX - totalW
        : (width - totalW) * 0.5;

  let prefix = '';
  const prevAlign = ctx.textAlign;
  ctx.textAlign = 'left';

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i]!;
    const drawText = i === tokens.length - 1 ? tok.text.trimEnd() : tok.text;
    const xStart = lineStartX + ctx.measureText(prefix).width;
    prefix += drawText;
    const xEnd = lineStartX + ctx.measureText(prefix).width;
    const wordW = Math.max(1, xEnd - xStart);
    const trimmedWordW = Math.max(1, ctx.measureText(drawText.trimEnd()).width);
    const centerX = xStart + trimmedWordW * 0.5;
    const midY = baseY + rowFontSize * 0.5;

    const span = Math.max(0.05, tok.endTime - tok.startTime);
    const isCompleted = adjustedTime >= tok.endTime;
    const isActiveWord = adjustedTime >= tok.startTime && adjustedTime < tok.endTime;
    const progress = isCompleted
      ? 1
      : isActiveWord
        ? Math.max(0, Math.min(1, (adjustedTime - tok.startTime) / span))
        : 0;

    ctx.save();
    if (config.wordTransition === 'sweep') {
      ctx.fillStyle = colorWithAlpha(activeColor, Math.max(0.32, inactiveOpacity));
      ctx.fillText(drawText, xStart, baseY);

      if (progress > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(
          xStart - 3 * scale,
          baseY - 6 * scale,
          (isCompleted ? wordW : trimmedWordW * progress) + 6 * scale,
          rowFontSize * 1.45,
        );
        ctx.clip();
        if (isActiveWord && config.glow && config.glowIntensity > 0) {
          ctx.shadowColor = colorWithAlpha(accentColor, 0.85);
          ctx.shadowBlur = (16 + analysis.beat * 12) * config.glowIntensity * scale;
          ctx.shadowOffsetY = 0;
        }
        ctx.fillStyle = accentColor;
        ctx.fillText(drawText, xStart, baseY);
        ctx.restore();
      }
    } else {
      let wAlpha = isCompleted ? 1 : isActiveWord ? 1 : Math.max(0.32, inactiveOpacity);
      let wOffsetY = 0;
      let wScale = 1;
      let wColor = activeColor;

      if (isActiveWord) {
        const bell = Math.sin(progress * Math.PI);
        wColor = accentColor;
        if (config.wordTransition === 'pop') {
          wScale = 1 + 0.14 * bell;
        } else if (config.wordTransition === 'lift') {
          wOffsetY = -5.5 * scale * bell;
        } else if (config.wordTransition === 'fade') {
          const baseFade = Math.max(0.34, inactiveOpacity);
          wAlpha = baseFade + (1 - baseFade) * Math.min(1, progress * 1.8);
        }
      }

      ctx.globalAlpha *= wAlpha;
      if (wScale !== 1) {
        ctx.translate(centerX, midY);
        ctx.scale(wScale, wScale);
        ctx.translate(-centerX, -midY);
      }
      if (isActiveWord && config.glow && config.glowIntensity > 0) {
        ctx.shadowColor = colorWithAlpha(accentColor, 0.88);
        ctx.shadowBlur = (18 + analysis.beat * 14) * config.glowIntensity * scale;
        ctx.shadowOffsetY = 0;
      }
      ctx.fillStyle = wColor;
      ctx.fillText(drawText, xStart, baseY + wOffsetY);
    }
    ctx.restore();
  }

  ctx.textAlign = prevAlign;
}

function drawLyricsOverlay(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  bottomReserve: number,
  currentTime: number,
  duration: number,
  analysis: AudioAnalysisFrame,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
): void {
  const lyrics = config.lyrics;
  if (!lyrics.enabled || !lyrics.rawText.trim()) {
    return;
  }

  const parsed = parseLyricsCached(lyrics.rawText, lyrics.format, duration);
  if (parsed.cues.length === 0) {
    return;
  }

  const { activeIndex, activeIndices, nextIndex, adjustedTime } = resolveActiveLyricFrame(
    parsed.cues,
    currentTime,
    lyrics.timeOffset,
  );

  const visibleCues: { cue: LyricCue; isActive: boolean; distance: number }[] = [];
  const contextCount = lyrics.displayStyle === 'single-line' ? 0 : Math.max(0, lyrics.contextLines);

  if (activeIndices.length > 0 && activeIndex >= 0) {
    const minActive = activeIndices[0]!;
    const maxActive = activeIndices[activeIndices.length - 1]!;
    const startIdx = Math.max(0, minActive - contextCount);
    const endIdx = Math.min(parsed.cues.length - 1, maxActive + contextCount);
    const activeSet = new Set(activeIndices);
    for (let i = startIdx; i <= endIdx; i++) {
      const isAct = activeSet.has(i);
      visibleCues.push({
        cue: parsed.cues[i]!,
        isActive: isAct,
        distance: isAct ? 0 : i < minActive ? minActive - i : i - maxActive,
      });
    }
  } else if (
    nextIndex < parsed.cues.length &&
    lyrics.displayStyle !== 'single-line' &&
    parsed.cues[nextIndex]!.startTime - adjustedTime <= 3.0
  ) {
    const previewCount = Math.max(1, contextCount);
    const endIdx = Math.min(parsed.cues.length - 1, nextIndex + previewCount - 1);
    for (let i = nextIndex; i <= endIdx; i++) {
      visibleCues.push({
        cue: parsed.cues[i]!,
        isActive: false,
        distance: i - nextIndex + 1,
      });
    }
  }

  if (visibleCues.length === 0) {
    return;
  }

  const marginX = 72 * scale;
  const maxTextW = Math.max(240 * scale, width - marginX * 2);
  const pxSize = Math.max(12, Math.round(lyrics.fontSize * scale));
  const inactiveSize = Math.max(10, Math.round(pxSize * 0.78));
  const fontPrefix = lyrics.italic ? 'italic ' : '';
  const fontStack = getFontFamilyStack(lyrics.fontFamily);
  const activeFont = `${fontPrefix}${lyrics.fontWeight} ${pxSize}px ${fontStack}`;
  const inactiveFont = `${fontPrefix}600 ${inactiveSize}px ${fontStack}`;

  ctx.save();
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = `${(lyrics.letterSpacing * scale).toFixed(2)}px`;
  }

  const useWordMode =
    lyrics.displayStyle !== 'typewriter' &&
    (lyrics.wordTransitionEnabled || lyrics.displayStyle === 'karaoke-word');

  const measured: MeasuredLyricItem[] = [];
  let maxMeasuredW = 0;
  let totalBlockH = 0;
  const itemGap = 8 * scale;

  for (const item of visibleCues) {
    const rowFontSize = item.isActive ? pxSize : inactiveSize;
    ctx.font = item.isActive ? activeFont : inactiveFont;

    if (item.isActive && useWordMode) {
      const tokens = buildRenderableWordTokens(item.cue, lyrics.uppercase);
      const wrappedWords = wrapWordTokens(ctx, tokens, maxTextW);
      const lines = wrappedWords.map((row) => {
        const str = row
          .map((t, tIdx) => (tIdx === row.length - 1 ? t.text.trimEnd() : t.text))
          .join('');
        maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(str).width);
        return str;
      });
      const lineStep = rowFontSize * lyrics.lineSpacing;
      totalBlockH += Math.max(1, lines.length) * lineStep;
      measured.push({ ...item, lines, wrappedWords });
      continue;
    }

    let rawLine = lyrics.uppercase ? item.cue.text.toUpperCase() : item.cue.text;
    if (item.isActive && lyrics.displayStyle === 'typewriter') {
      const span = Math.max(0.15, item.cue.endTime - item.cue.startTime);
      const frac = Math.max(0, Math.min(1, (adjustedTime - item.cue.startTime) / span));
      const charsVisible = Math.max(1, Math.ceil(frac * rawLine.length));
      const cursor = frac < 0.99 && Math.floor(adjustedTime * 2.5) % 2 === 0 ? ' ▌' : '';
      rawLine = `${rawLine.slice(0, charsVisible)}${cursor}`;
    }

    const lines = wrapLyricLines(ctx, rawLine, maxTextW);
    for (const ln of lines) {
      maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(ln).width);
    }
    const lineStep = rowFontSize * lyrics.lineSpacing;
    totalBlockH += Math.max(1, lines.length) * lineStep;
    measured.push({ ...item, lines });
  }
  totalBlockH += Math.max(0, measured.length - 1) * itemGap;

  let blockTopY: number;
  if (lyrics.position === 'top') {
    blockTopY = 48 * scale + lyrics.offsetY * scale;
  } else if (lyrics.position === 'center') {
    blockTopY = (height - totalBlockH) * 0.5 + lyrics.offsetY * scale;
  } else {
    blockTopY = height - bottomReserve - totalBlockH - 22 * scale + lyrics.offsetY * scale;
  }

  const activeColor = lyrics.activeColor === 'auto' ? '#f8fafc' : lyrics.activeColor;
  const accentColor = lyrics.accentColor === 'auto' ? palette[1] : lyrics.accentColor;

  if (lyrics.backdropBox) {
    const padX = 28 * scale;
    const padY = 16 * scale;
    const boxW = Math.min(width - marginX * 1.2, maxMeasuredW + padX * 2);
    const boxH = totalBlockH + padY * 2;
    const boxX =
      lyrics.align === 'left'
        ? marginX - padX
        : lyrics.align === 'right'
          ? width - marginX - boxW + padX
          : (width - boxW) * 0.5;
    const boxY = blockTopY - padY;

    ctx.save();
    drawRoundedRectPath(ctx, boxX, boxY, boxW, boxH, 16 * scale);
    ctx.fillStyle = `rgba(9, 11, 18, ${lyrics.backdropOpacity.toFixed(3)})`;
    ctx.fill();
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeStyle = colorWithAlpha(
      accentColor,
      lyrics.displayStyle === 'floating-card' ? 0.52 : 0.24,
    );
    ctx.stroke();
    ctx.restore();
  }

  const anchorX =
    lyrics.align === 'left' ? marginX : lyrics.align === 'right' ? width - marginX : width * 0.5;
  ctx.textAlign = lyrics.align;
  ctx.textBaseline = 'top';

  let cursorY = blockTopY;
  for (const item of measured) {
    const rowFontSize = item.isActive ? pxSize : inactiveSize;
    const lineStep = rowFontSize * lyrics.lineSpacing;
    ctx.font = item.isActive ? activeFont : inactiveFont;

    let itemAlpha = item.isActive
      ? 1
      : Math.max(0.12, lyrics.inactiveOpacity - (item.distance - 1) * 0.12);
    let slideY = 0;
    let itemScale = 1;

    if (item.isActive) {
      if (lyrics.lineTransitionEnabled && lyrics.transition !== 'none') {
        const cueElapsed = Math.max(0, adjustedTime - item.cue.startTime);
        const enterProgress = Math.min(1, cueElapsed / 0.24);
        const eased = 1 - Math.pow(1 - enterProgress, 3);

        if (lyrics.transition === 'fade') {
          itemAlpha *= eased;
        } else if (lyrics.transition === 'smooth-slide') {
          itemAlpha *= eased;
          slideY = (1 - eased) * 14 * scale;
        } else if (lyrics.transition === 'pop') {
          itemAlpha *= Math.min(1, enterProgress * 1.4);
          itemScale *= 0.9 + 0.1 * eased;
        }
      }

      if (lyrics.beatPulse) {
        itemScale *= 1 + analysis.beat * 0.042 * lyrics.beatPulseAmount;
      }
    }

    for (let rIdx = 0; rIdx < item.lines.length; rIdx++) {
      const ln = item.lines[rIdx]!;
      const midY = cursorY + slideY + rowFontSize * 0.5;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, itemAlpha));
      if (itemScale !== 1) {
        ctx.translate(anchorX, midY);
        ctx.scale(itemScale, itemScale);
        ctx.translate(-anchorX, -midY);
      }

      if (lyrics.textShadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
        ctx.shadowBlur = 14 * scale;
        ctx.shadowOffsetY = 3 * scale;
      }

      if (item.isActive && lyrics.chromaticShift) {
        const split = (1.5 + analysis.beat * 5.0) * scale;
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(34, 211, 238, 0.55)';
        ctx.fillText(ln, anchorX - split, cursorY + slideY);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
        ctx.fillText(ln, anchorX + split, cursorY + slideY);
        ctx.restore();
      }

      const wordRow = item.isActive && item.wrappedWords ? item.wrappedWords[rIdx] : undefined;
      if (wordRow) {
        drawWordSyncedLine(
          ctx,
          wordRow,
          width,
          marginX,
          lyrics.align,
          cursorY + slideY,
          rowFontSize,
          scale,
          adjustedTime,
          lyrics,
          activeColor,
          accentColor,
          lyrics.inactiveOpacity,
          analysis,
        );
      } else {
        if (item.isActive && lyrics.glow && lyrics.glowIntensity > 0) {
          ctx.shadowColor = colorWithAlpha(accentColor, 0.82);
          ctx.shadowBlur = (16 + analysis.beat * 14) * lyrics.glowIntensity * scale;
          ctx.shadowOffsetY = 0;
        }
        ctx.fillStyle = item.isActive ? activeColor : colorWithAlpha('#e2e8f0', 0.92);
        ctx.fillText(ln, anchorX, cursorY + slideY);
      }

      ctx.restore();
      cursorY += lineStep;
    }

    cursorY += itemGap;
  }

  ctx.restore();
}

export function renderVisualizerFrame(params: RenderFrameParams): void {
  const { ctx, width, height, currentTime, duration, config, palette, image } = params;
  const analysis = resolveEffectiveAnalysis(params.analysis, config);
  const scale = height / 1080;
  const glow = getEffectiveGlow(config);
  const motion = getArtworkMotionOffset(config, analysis, currentTime, scale);

  ctx.clearRect(0, 0, width, height);
  drawBackdrop(ctx, width, height, scale, config, palette, analysis, image);
  drawBassFlashEffect(ctx, width, height, analysis, config, palette);
  drawAmbientParticlesEffect(ctx, width, height, analysis, config, palette, scale, currentTime);

  const marginX = 52 * scale;
  const marginY = 46 * scale;
  const bottomReserve = config.showTimeProgress ? 84 * scale : 44 * scale;

  switch (config.imagePreset) {
    case 'top-left-backdrop': {
      // Main preset: image framed at border top-left AND blended in the background
      const pulse = config.effects.beatPulse
        ? 1 + analysis.beat * 0.035 * config.effects.beatPulseAmount
        : 1;
      const artSize = 188 * scale * config.artworkScale * pulse;
      const artX = marginX;
      const artY = marginY;

      drawFramedArtwork(
        ctx,
        artX,
        artY,
        artSize,
        config.imageCornerRadius * scale,
        image,
        palette,
        analysis,
        scale,
        glow,
        motion,
      );

      const labelX = artX + artSize + 32 * scale;
      const labelW = Math.max(140 * scale, width - labelX - marginX);
      const labelBottomY = drawLabels(
        ctx,
        labelX,
        artY + 14 * scale,
        labelW,
        'left',
        config,
        palette,
        analysis,
        scale,
        0.95,
      );

      const isRadial = config.profile === 'circle' || config.profile === 'orbital';
      const vizTop = Math.max(artY + artSize + 36 * scale, labelBottomY + 18 * scale);
      const availH = Math.max(120 * scale, height - vizTop - bottomReserve);
      const box = {
        x: marginX,
        y: isRadial ? height * 0.56 : vizTop + availH * 0.12,
        w: width - marginX * 2,
        h: isRadial ? height * 0.32 : availH * 0.86,
      };
      const center = {
        cx: width * 0.5,
        cy: height * 0.58,
        radius: Math.min(width, height) * 0.165,
      };
      renderVisualizerProfileInRegion(
        ctx,
        width,
        height,
        box,
        center,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    }

    case 'center-vinyl': {
      const cx = width * 0.5 + motion.dx * 0.6;
      const cy = height * 0.47 + motion.dy * 0.6;
      const discRadius =
        Math.min(width, height) *
        0.185 *
        config.artworkScale *
        (config.effects.beatPulse ? 1 + analysis.bass * 0.04 * config.effects.beatPulseAmount : 1);

      const box = {
        x: marginX,
        y: height * 0.64,
        w: width - marginX * 2,
        h: height - height * 0.64 - bottomReserve,
      };
      const center = { cx, cy, radius: discRadius * 1.12 };

      if (config.profile === 'circle' || config.profile === 'orbital') {
        renderVisualizerProfileInRegion(
          ctx,
          width,
          height,
          box,
          center,
          analysis,
          config,
          palette,
          scale,
          currentTime,
        );
      }

      ctx.save();
      ctx.translate(cx, cy);
      const spinSpeed = config.effects.artworkMotion
        ? 0.65 + 0.3 * config.effects.artworkMotionAmount
        : 0.65;
      ctx.rotate(currentTime * spinSpeed);

      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 32 * scale;
      ctx.fillStyle = '#0b0d14';
      ctx.beginPath();
      ctx.arc(0, 0, discRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      for (let r = 0.56; r <= 0.94; r += 0.08) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1.5 * scale;
        ctx.beginPath();
        ctx.arc(0, 0, discRadius * r, 0, Math.PI * 2);
        ctx.stroke();
      }

      const labelR = discRadius * 0.52;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, labelR, 0, Math.PI * 2);
      ctx.clip();
      if (image) {
        drawImageCover(ctx, image, -labelR, -labelR, labelR * 2, labelR * 2, 1);
      } else {
        drawProceduralFallbackArt(ctx, -labelR, -labelR, labelR * 2, labelR * 2, palette, analysis);
      }
      ctx.restore();

      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(0, 0, discRadius * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (config.profile !== 'circle' && config.profile !== 'orbital') {
        renderVisualizerProfileInRegion(
          ctx,
          width,
          height,
          box,
          center,
          analysis,
          config,
          palette,
          scale,
          currentTime,
        );
      }

      drawLabels(
        ctx,
        marginX,
        marginY,
        width - marginX * 2,
        'left',
        config,
        palette,
        analysis,
        scale,
        0.85,
      );
      break;
    }

    case 'split-card': {
      const artSize = Math.min(
        height * 0.62,
        Math.min(height * 0.56, width * 0.34) * config.artworkScale,
      );
      const artX = marginX * 1.4;
      const artY = (height - bottomReserve - artSize) * 0.5 + 10 * scale;

      drawFramedArtwork(
        ctx,
        artX,
        artY,
        artSize,
        config.imageCornerRadius * scale,
        image,
        palette,
        analysis,
        scale,
        glow,
        motion,
      );

      const rightX = artX + artSize + 64 * scale;
      const rightW = Math.max(240 * scale, width - rightX - marginX * 1.2);

      const labelBottomY = drawLabels(
        ctx,
        rightX,
        artY + 10 * scale,
        rightW,
        'left',
        config,
        palette,
        analysis,
        scale,
        1.0,
      );

      const splitVizTop = Math.max(artY + artSize * 0.44, labelBottomY + 20 * scale);
      const splitVizH = Math.max(100 * scale, artY + artSize - splitVizTop);
      const box = {
        x: rightX,
        y: splitVizTop,
        w: rightW,
        h: splitVizH,
      };
      const center = {
        cx: rightX + rightW * 0.5,
        cy: splitVizTop + splitVizH * 0.52,
        radius: Math.min(rightW, splitVizH) * 0.36,
      };
      renderVisualizerProfileInRegion(
        ctx,
        width,
        height,
        box,
        center,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    }

    case 'bottom-left-minimal': {
      const artSize = 148 * scale * config.artworkScale;
      const artX = marginX;
      const artY = height - bottomReserve - artSize - 18 * scale;

      drawFramedArtwork(
        ctx,
        artX,
        artY,
        artSize,
        config.imageCornerRadius * scale,
        image,
        palette,
        analysis,
        scale,
        glow,
        motion,
      );

      const labelX = artX + artSize + 28 * scale;
      const estHeight = estimateLabelsHeight(config, scale, 0.85);
      const baseLabelY = Math.min(
        artY + 10 * scale,
        height - bottomReserve - estHeight - 10 * scale,
      );
      drawLabels(
        ctx,
        labelX,
        Math.max(marginY, baseLabelY),
        Math.max(140 * scale, width - labelX - marginX),
        'left',
        config,
        palette,
        analysis,
        scale,
        0.85,
      );

      const box = {
        x: marginX,
        y: marginY * 1.3,
        w: width - marginX * 2,
        h: Math.max(110 * scale, artY - marginY * 2.1),
      };
      const center = {
        cx: width * 0.5,
        cy: (marginY + artY) * 0.48,
        radius: Math.min(width, height) * 0.18,
      };
      renderVisualizerProfileInRegion(
        ctx,
        width,
        height,
        box,
        center,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    }

    case 'framed-center': {
      const artSize = Math.min(width, height) * 0.31 * config.artworkScale;
      const artX = (width - artSize) * 0.5;
      const artY = marginY * 1.1;

      drawFramedArtwork(
        ctx,
        artX,
        artY,
        artSize,
        config.imageCornerRadius * scale,
        image,
        palette,
        analysis,
        scale,
        glow,
        motion,
      );

      const labelY = artY + artSize + 24 * scale;
      const labelBottomY = drawLabels(
        ctx,
        width * 0.14,
        labelY,
        width * 0.72,
        'center',
        config,
        palette,
        analysis,
        scale,
        0.88,
      );

      const vizTop = Math.max(labelY + 120 * scale, labelBottomY + 14 * scale);
      const box = {
        x: marginX * 1.4,
        y: vizTop,
        w: width - marginX * 2.8,
        h: Math.max(120 * scale, height - bottomReserve - vizTop - 10 * scale),
      };
      const center = {
        cx: width * 0.5,
        cy: artY + artSize * 0.5,
        radius: artSize * 0.58,
      };
      renderVisualizerProfileInRegion(
        ctx,
        width,
        height,
        box,
        center,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    }

    case 'backdrop-only':
    default: {
      const labelBottomY = drawLabels(
        ctx,
        width * 0.1,
        marginY * 1.35,
        width * 0.8,
        'center',
        config,
        palette,
        analysis,
        scale,
        1.05,
      );

      const vizTop = Math.max(height * 0.36, labelBottomY + 24 * scale);
      const box = {
        x: marginX,
        y: vizTop,
        w: width - marginX * 2,
        h: Math.max(120 * scale, height - vizTop - bottomReserve),
      };
      const center = {
        cx: width * 0.5,
        cy: height * 0.57,
        radius: Math.min(width, height) * 0.185,
      };
      renderVisualizerProfileInRegion(
        ctx,
        width,
        height,
        box,
        center,
        analysis,
        config,
        palette,
        scale,
        currentTime,
      );
      break;
    }
  }

  drawLyricsOverlay(
    ctx,
    width,
    height,
    bottomReserve,
    currentTime,
    duration,
    analysis,
    config,
    palette,
    scale,
  );

  drawScanlinesEffect(ctx, width, height, config, scale);

  if (config.showTimeProgress) {
    drawProgressOverlay(ctx, width, height, currentTime, duration, palette, scale);
  }
}
