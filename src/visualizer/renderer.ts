import type { AudioAnalysisFrame } from '../audio/fft.ts';
import type { TypographyStyle, VisualizerConfig } from './types.ts';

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

function getFontFamilies(style: TypographyStyle): {
  title: string;
  meta: string;
  weight: string;
} {
  switch (style) {
    case 'editorial':
      return {
        title: 'Georgia, "Times New Roman", serif',
        meta: 'ui-sans-serif, system-ui, -apple-system, sans-serif',
        weight: '700',
      };
    case 'mono':
      return {
        title: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        meta: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        weight: '700',
      };
    case 'bold-display':
      return {
        title: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        meta: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        weight: '900',
      };
    case 'modern':
    default:
      return {
        title: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        meta: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        weight: '800',
      };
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
  // Base dark studio canvas
  const baseGrad = ctx.createLinearGradient(0, 0, width, height);
  baseGrad.addColorStop(0, '#090b12');
  baseGrad.addColorStop(0.5, '#111424');
  baseGrad.addColorStop(1, '#070910');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  const pulseScale = config.beatPulse ? 1.03 + analysis.bass * 0.045 : 1.03;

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
    // Ambient radial color orbs when no image is uploaded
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

  // Atmospheric dim overlay + radial vignette for crisp contrast
  ctx.fillStyle = `rgba(7, 9, 16, ${Math.max(0.08, Math.min(0.94, config.backdropDim))})`;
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
): void {
  ctx.save();
  ctx.shadowColor = `rgba(0, 0, 0, 0.55)`;
  ctx.shadowBlur = 32 * scale;
  ctx.shadowOffsetY = 12 * scale;

  drawRoundedRectPath(ctx, x, y, size, size, cornerRadius);
  ctx.fillStyle = '#111420';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRectPath(ctx, x, y, size, size, cornerRadius);
  ctx.clip();
  if (image) {
    drawImageCover(ctx, image, x, y, size, size, 1);
  } else {
    drawProceduralFallbackArt(ctx, x, y, size, size, palette, analysis);
  }
  ctx.restore();

  // Luminous crisp border around artwork
  ctx.save();
  const borderGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  borderGrad.addColorStop(0, palette[0]);
  borderGrad.addColorStop(0.5, palette[1]);
  borderGrad.addColorStop(1, palette[2]);
  if (glowIntensity > 0) {
    ctx.shadowColor = palette[0];
    ctx.shadowBlur = (10 + analysis.beat * 18) * glowIntensity * scale;
  }
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = Math.max(2, 3 * scale);
  drawRoundedRectPath(ctx, x, y, size, size, cornerRadius);
  ctx.stroke();
  ctx.restore();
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

function drawLabels(
  ctx: AnyCanvas2DContext,
  x: number,
  y: number,
  maxWidth: number,
  align: CanvasTextAlign,
  config: VisualizerConfig,
  palette: [string, string, string],
  scale: number,
  titleSizeScale = 1,
): void {
  const fonts = getFontFamilies(config.typography);
  const titleFontSize = Math.round(48 * scale * titleSizeScale);
  const artistFontSize = Math.round(28 * scale * titleSizeScale);
  const subFontSize = Math.round(18 * scale * titleSizeScale);

  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = 14 * scale;
  ctx.shadowOffsetY = 3 * scale;

  let cursorY = y;

  if (config.title.trim()) {
    ctx.font = `${fonts.weight} ${titleFontSize}px ${fonts.title}`;
    ctx.fillStyle = '#f8fafc';
    drawEllipsisText(ctx, config.title.trim(), x, cursorY, maxWidth);
    cursorY += titleFontSize * 1.18;
  }

  if (config.artist.trim()) {
    ctx.font = `600 ${artistFontSize}px ${fonts.meta}`;
    ctx.fillStyle = palette[1];
    drawEllipsisText(ctx, config.artist.trim(), x, cursorY, maxWidth);
    cursorY += artistFontSize * 1.32;
  }

  if (config.subtitle.trim()) {
    ctx.font = `600 ${subFontSize}px ${fonts.meta}`;
    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    drawEllipsisText(ctx, config.subtitle.trim(), x, cursorY, maxWidth);
  }

  ctx.restore();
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

  ctx.save();
  if (config.glowIntensity > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = (16 + analysis.beat * 14) * config.glowIntensity * scale;
  }
  ctx.fillStyle = grad;

  for (let i = 0; i < count; i++) {
    const val = Math.max(0.03, Math.min(1, sampleBandInterpolated(analysis.bands, i, count)));
    const barH = Math.max(6 * scale, val * box.h * 0.92);
    const bx = box.x + i * (barW + gap);
    const by = box.y + box.h - barH;
    drawRoundedRectPath(ctx, bx, by, barW, barH, barW * 0.45);
    ctx.fill();

    // Subtle floating peak cap
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(bx, Math.max(box.y, by - 5 * scale), barW, Math.max(2, 2.5 * scale));
    ctx.fillStyle = grad;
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

  ctx.save();
  if (config.glowIntensity > 0) {
    ctx.shadowColor = palette[0];
    ctx.shadowBlur = 18 * config.glowIntensity * scale;
  }

  // Horizon guide line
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
      const envelope = Math.sin((i / (pts.length - 1)) * Math.PI); // Smooth taper at edges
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

    if (config.glowIntensity > 0) {
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 18 * config.glowIntensity * scale;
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
  const pulseRadius = baseRadius * (1 + analysis.bass * 0.08 + analysis.beat * 0.05);

  ctx.save();
  if (config.glowIntensity > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = (16 + analysis.beat * 14) * config.glowIntensity * scale;
  }

  // Inner luminous base ring
  ctx.strokeStyle = palette[0];
  ctx.lineWidth = Math.max(2, 3 * scale);
  ctx.beginPath();
  ctx.arc(cx, cy, pulseRadius, 0, Math.PI * 2);
  ctx.stroke();

  const spin = currentTime * 0.22;
  const barWidth = Math.max(2.5 * scale, ((2 * Math.PI * pulseRadius) / count) * 0.55);

  for (let i = 0; i < count; i++) {
    // Mirror low-to-high symmetrically around the ring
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
  ctx.save();
  if (config.glowIntensity > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = 18 * config.glowIntensity * scale;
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

    // Orbiting harmonic node
    const nodeAngle = offset * 1.4;
    const nx = cx + Math.cos(nodeAngle) * ring.r;
    const ny = cy + Math.sin(nodeAngle) * ring.r;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(nx, ny, (4 + ring.energy * 5) * scale, 0, Math.PI * 2);
    ctx.fill();
  }

  // Smooth harmonic waveform ring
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

  ctx.save();
  if (config.glowIntensity > 0) {
    ctx.shadowColor = palette[1];
    ctx.shadowBlur = 12 * config.glowIntensity * scale;
  }

  // Deterministic radial starfield reacting to bass & beat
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

  // Beat shockwave ring
  const shockRadius =
    Math.min(width, height) * (0.14 + analysis.bass * 0.18 + analysis.beat * 0.08);
  ctx.strokeStyle = palette[0];
  ctx.lineWidth = (2.5 + analysis.beat * 4) * scale;
  ctx.beginPath();
  ctx.arc(cx, cy, shockRadius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();

  // Baseline subtle spectrum bars at the bottom of the stage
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

function renderVisualizerProfileInRegion(
  ctx: AnyCanvas2DContext,
  width: number,
  height: number,
  box: { x: number; y: number; w: number; h: number },
  center: { cx: number; cy: number; radius: number },
  params: RenderFrameParams,
  scale: number,
): void {
  const { analysis, config, palette, currentTime } = params;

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

export function renderVisualizerFrame(params: RenderFrameParams): void {
  const { ctx, width, height, currentTime, duration, analysis, config, palette, image } = params;
  const scale = height / 1080;

  ctx.clearRect(0, 0, width, height);
  drawBackdrop(ctx, width, height, scale, config, palette, analysis, image);

  const marginX = 52 * scale;
  const marginY = 46 * scale;
  const bottomReserve = config.showTimeProgress ? 84 * scale : 44 * scale;

  switch (config.imagePreset) {
    case 'top-left-backdrop': {
      // Main preset: image framed at border top-left AND blended in the background
      const pulse = config.beatPulse ? 1 + analysis.beat * 0.035 : 1;
      const artSize = 188 * scale * pulse;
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
        config.glowIntensity,
      );

      const labelX = artX + artSize + 32 * scale;
      drawLabels(
        ctx,
        labelX,
        artY + 14 * scale,
        width - labelX - marginX,
        'left',
        config,
        palette,
        scale,
        0.95,
      );

      const isRadial = config.profile === 'circle' || config.profile === 'orbital';
      const vizTop = artY + artSize + 36 * scale;
      const box = {
        x: marginX,
        y: isRadial ? height * 0.56 : vizTop + (height - vizTop - bottomReserve) * 0.14,
        w: width - marginX * 2,
        h: isRadial ? height * 0.32 : (height - vizTop - bottomReserve) * 0.84,
      };
      const center = {
        cx: width * 0.5,
        cy: height * 0.58,
        radius: Math.min(width, height) * 0.165,
      };
      renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      break;
    }

    case 'center-vinyl': {
      const cx = width * 0.5;
      const cy = height * 0.47;
      const discRadius =
        Math.min(width, height) * 0.185 * (config.beatPulse ? 1 + analysis.bass * 0.04 : 1);

      // Draw visualizer behind or around vinyl disc
      const box = {
        x: marginX,
        y: height * 0.64,
        w: width - marginX * 2,
        h: height - height * 0.64 - bottomReserve,
      };
      const center = { cx, cy, radius: discRadius * 1.12 };

      if (config.profile === 'circle' || config.profile === 'orbital') {
        renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      }

      // Outer vinyl grooves
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(currentTime * 0.65);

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

      // Inner cover art label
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

      // Spindle hole
      ctx.fillStyle = '#090b12';
      ctx.beginPath();
      ctx.arc(0, 0, discRadius * 0.07, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (config.profile !== 'circle' && config.profile !== 'orbital') {
        renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      }

      drawLabels(ctx, marginX, marginY, width * 0.5, 'left', config, palette, scale, 0.85);
      break;
    }

    case 'split-card': {
      const artSize = Math.min(height * 0.56, width * 0.34);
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
        config.glowIntensity,
      );

      const rightX = artX + artSize + 64 * scale;
      const rightW = width - rightX - marginX * 1.2;

      drawLabels(ctx, rightX, artY + 10 * scale, rightW, 'left', config, palette, scale, 1.0);

      const box = {
        x: rightX,
        y: artY + artSize * 0.44,
        w: rightW,
        h: artSize * 0.56,
      };
      const center = {
        cx: rightX + rightW * 0.5,
        cy: artY + artSize * 0.68,
        radius: Math.min(rightW, artSize) * 0.28,
      };
      renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      break;
    }

    case 'bottom-left-minimal': {
      const artSize = 148 * scale;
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
        config.glowIntensity,
      );

      const labelX = artX + artSize + 28 * scale;
      drawLabels(
        ctx,
        labelX,
        artY + 10 * scale,
        width - labelX - marginX,
        'left',
        config,
        palette,
        scale,
        0.85,
      );

      const box = {
        x: marginX,
        y: marginY * 1.3,
        w: width - marginX * 2,
        h: artY - marginY * 2.1,
      };
      const center = {
        cx: width * 0.5,
        cy: (marginY + artY) * 0.48,
        radius: Math.min(width, height) * 0.18,
      };
      renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      break;
    }

    case 'framed-center': {
      const artSize = Math.min(width, height) * 0.31;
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
        config.glowIntensity,
      );

      const labelY = artY + artSize + 24 * scale;
      drawLabels(ctx, width * 0.5, labelY, width * 0.72, 'center', config, palette, scale, 0.88);

      const vizTop = labelY + 135 * scale;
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
      renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      break;
    }

    case 'backdrop-only':
    default: {
      drawLabels(
        ctx,
        width * 0.5,
        marginY * 1.35,
        width * 0.8,
        'center',
        config,
        palette,
        scale,
        1.05,
      );

      const box = {
        x: marginX,
        y: height * 0.36,
        w: width - marginX * 2,
        h: height - height * 0.36 - bottomReserve,
      };
      const center = {
        cx: width * 0.5,
        cy: height * 0.57,
        radius: Math.min(width, height) * 0.185,
      };
      renderVisualizerProfileInRegion(ctx, width, height, box, center, params, scale);
      break;
    }
  }

  if (config.showTimeProgress) {
    drawProgressOverlay(ctx, width, height, currentTime, duration, palette, scale);
  }
}
