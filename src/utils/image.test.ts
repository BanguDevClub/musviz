import { describe, expect, it, vi } from 'vitest';
import { loadNormalizedImageAsset } from './image.ts';

function stubImageLoader(dimensions: { width: number; height: number; shouldFail?: boolean }) {
  class MockImage {
    naturalWidth = dimensions.width;
    naturalHeight = dimensions.height;
    width = dimensions.width;
    height = dimensions.height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    private _src = '';

    get src() {
      return this._src;
    }

    set src(val: string) {
      this._src = val;
      queueMicrotask(() => {
        if (dimensions.shouldFail) {
          this.onerror?.();
        } else {
          this.onload?.();
        }
      });
    }
  }

  vi.stubGlobal('Image', MockImage);
}

describe('Image normalization utilities', () => {
  it('passes through PNG/JPEG files within bounds without re-encoding', async () => {
    stubImageLoader({ width: 1200, height: 1200 });
    const bytes = new Uint8Array([137, 80, 78, 71]);
    const file = new File([bytes], 'cover.png', { type: 'image/png' });

    const asset = await loadNormalizedImageAsset(file, 'cover.png');
    expect(asset.fileName).toBe('cover.png');
    expect(asset.width).toBe(1200);
    expect(asset.height).toBe(1200);
    expect(asset.rasterMimeType).toBe('image/png');
    expect(asset.rasterBytes).toEqual(bytes);
  });

  it('rasterizes SVG data URLs and WebP uploads into PNG blobs for worker compatibility', async () => {
    stubImageLoader({ width: 400, height: 400 });

    const drawImage = vi.fn();
    const toBlob = vi.fn((cb: BlobCallback, mimeType?: string) => {
      cb(new Blob([new Uint8Array([1, 2, 3, 4])], { type: mimeType ?? 'image/png' }));
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(toBlob);

    const svgAsset = await loadNormalizedImageAsset('data:image/svg+xml;utf8,<svg/>', 'demo.svg');
    expect(svgAsset.rasterMimeType).toBe('image/png');
    expect(svgAsset.rasterBytes).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(drawImage).toHaveBeenCalled();

    const webpFile = new File([new Uint8Array([9, 8, 7])], 'art.webp', { type: 'image/webp' });
    const webpAsset = await loadNormalizedImageAsset(webpFile, 'art.webp');
    expect(webpAsset.rasterMimeType).toBe('image/png');
    expect(webpAsset.fileName).toBe('art.webp');
  });

  it('rejects cleanly when image fails to decode', async () => {
    stubImageLoader({ width: 0, height: 0, shouldFail: true });
    await expect(loadNormalizedImageAsset('data:image/png;base64,bad')).rejects.toThrow(
      'Failed to decode the uploaded image.',
    );
  });
});
