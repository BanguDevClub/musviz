export interface LoadedImageAsset {
  previewUrl: string;
  rasterBlob: Blob;
  rasterBytes: Uint8Array;
  rasterMimeType: string;
  element: HTMLImageElement;
  width: number;
  height: number;
  fileName: string;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode the uploaded image.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to rasterize image blob.'));
        }
      },
      mimeType,
      quality,
    );
  });
}

/**
 * Loads an image file or data URL into both an HTMLImageElement (for instant DOM preview)
 * and a worker-safe raster PNG/JPEG Blob (so SVG and arbitrary image formats decode cleanly
 * via createImageBitmap inside Web Workers and embed cleanly into Mediabunny metadata tags).
 */
export async function loadNormalizedImageAsset(
  source: File | string,
  fileName = 'artwork.png',
): Promise<LoadedImageAsset> {
  let previewUrl: string;
  let originalBlob: Blob | null = null;

  if (typeof source === 'string') {
    previewUrl = source;
  } else {
    previewUrl = URL.createObjectURL(source);
    originalBlob = source;
  }

  const element = await loadImageElement(previewUrl);
  const natW = element.naturalWidth || element.width || 1024;
  const natH = element.naturalHeight || element.height || 1024;

  // Rasterize SVG or overly huge images into a clean worker-safe PNG/JPEG blob
  const needsRasterize =
    !originalBlob ||
    originalBlob.type === 'image/svg+xml' ||
    originalBlob.type === '' ||
    natW > 3840 ||
    natH > 3840;

  let rasterBlob: Blob;
  let rasterMimeType: string;

  if (
    !needsRasterize &&
    originalBlob &&
    (originalBlob.type === 'image/png' ||
      originalBlob.type === 'image/jpeg' ||
      originalBlob.type === 'image/webp')
  ) {
    rasterBlob = originalBlob;
    rasterMimeType = originalBlob.type === 'image/webp' ? 'image/png' : originalBlob.type;
    if (originalBlob.type === 'image/webp') {
      const canvas = document.createElement('canvas');
      canvas.width = natW;
      canvas.height = natH;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(element, 0, 0, natW, natH);
      rasterBlob = await canvasToBlob(canvas, 'image/png');
    }
  } else {
    const maxDim = 2160;
    const scale = Math.min(1, maxDim / Math.max(natW, natH));
    const targetW = Math.max(2, Math.round(natW < 512 ? 1080 : natW * scale));
    const targetH = Math.max(2, Math.round(natH < 512 ? (1080 * natH) / natW : natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not acquire 2D canvas context for image normalization.');
    }
    ctx.drawImage(element, 0, 0, targetW, targetH);
    rasterMimeType = 'image/png';
    rasterBlob = await canvasToBlob(canvas, rasterMimeType);
  }

  const arrayBuffer = await rasterBlob.arrayBuffer();
  const rasterBytes = new Uint8Array(arrayBuffer);

  return {
    previewUrl,
    rasterBlob,
    rasterBytes,
    rasterMimeType,
    element,
    width: natW,
    height: natH,
    fileName,
  };
}
