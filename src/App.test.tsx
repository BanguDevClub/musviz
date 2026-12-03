import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DecodedAudioAsset } from './audio/decode-client.ts';
import * as decodeClient from './audio/decode-client.ts';
import * as demoTrack from './audio/demo-track.ts';
import * as sampleTrack from './audio/sample-track.ts';
import * as codecs from './export/codecs.ts';
import * as exportClient from './export/export-client.ts';
import { createMockCanvas2DContext } from './test/canvas-mock.ts';
import * as imageUtils from './utils/image.ts';
import { App } from './App.tsx';

function mockAudio(title = 'The Factory'): DecodedAudioAsset {
  return {
    file: new File([new Uint8Array(8)], 'Multifaros - The Factory.mp3', { type: 'audio/mpeg' }),
    fileName: 'Multifaros - The Factory.mp3',
    formatName: 'MP3',
    codec: 'mp3',
    sampleRate: 44100,
    numberOfChannels: 2,
    duration: 281,
    channels: [new Float32Array(4410), new Float32Array(4410)],
    monoPcm: new Float32Array(4410),
    waveformPeaks: new Float32Array(64).fill(0.4),
    decodeMode: 'single-worker',
    workerCount: 1,
    decodeTimeMs: 42,
    metadata: {
      title,
      artist: 'Multifaros',
      album: 'The Factory',
      coverDataUrl: 'data:image/png;base64,BBBB',
    },
  };
}

describe('App end-to-end orchestration', () => {
  it('loads public sample media on mount, toggles Credits modal, switches themes, and exports', async () => {
    localStorage.clear();
    const mockCtx = createMockCanvas2DContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    vi.spyOn(sampleTrack, 'fetchPublicSampleFiles').mockResolvedValue({
      audioFile: new File([new Uint8Array(8)], 'Multifaros - The Factory.mp3', {
        type: 'audio/mpeg',
      }),
      imageFile: new File([new Uint8Array(8)], 'The Factory.webp', { type: 'image/webp' }),
    });
    vi.spyOn(demoTrack, 'createDemoAudioFile').mockResolvedValue(
      new File([new Uint8Array(8)], 'demo.wav', { type: 'audio/wav' }),
    );
    vi.spyOn(demoTrack, 'createDemoArtworkDataUrl').mockReturnValue('data:image/svg+xml,<svg/>');

    const loadImgSpy = vi.spyOn(imageUtils, 'loadNormalizedImageAsset').mockResolvedValue({
      previewUrl: 'blob:mock-cover',
      rasterBlob: new Blob([new Uint8Array([1])], { type: 'image/png' }),
      rasterBytes: new Uint8Array([1]),
      rasterMimeType: 'image/png',
      element: {
        naturalWidth: 290,
        naturalHeight: 290,
        width: 290,
        height: 290,
      } as HTMLImageElement,
      width: 290,
      height: 290,
      fileName: 'The Factory.webp',
    });

    const decodeSpy = vi.spyOn(decodeClient, 'decodeAudioFile').mockResolvedValue(mockAudio());

    vi.spyOn(codecs, 'probeBrowserCodecCapabilities').mockResolvedValue({
      videoEncodable: {
        avc: true,
        hevc: false,
        vp9: true,
        av1: false,
        vp8: true,
        prores: false,
      },
      audioEncodable: {
        aac: false,
        opus: true,
        mp3: false,
        vorbis: true,
        flac: true,
        ac3: false,
        eac3: false,
        dts: false,
        truehd: false,
        'pcm-s16': true,
        'pcm-s16be': true,
        'pcm-s24': true,
        'pcm-s24be': true,
        'pcm-s32': true,
        'pcm-s32be': true,
        'pcm-f32': true,
        'pcm-f32be': true,
        'pcm-f64': true,
        'pcm-f64be': true,
        'pcm-u8': true,
        'pcm-s8': true,
        ulaw: true,
        alaw: true,
      },
    });

    const startExportSpy = vi
      .spyOn(exportClient, 'startVideoExport')
      .mockImplementation((params) => {
        params.onProgress({
          phase: 'rendering',
          progress: 0.6,
          renderedFrames: 180,
          totalFrames: 300,
          speedMultiplier: 6.0,
          encodedBytes: 1_000_000,
        });
        return {
          promise: Promise.resolve({
            blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }),
            url: 'blob:exported-mp4',
            fileName: 'multifaros-the-factory-1080p-30fps.mp4',
            mimeType: 'video/mp4',
            elapsedMs: 900,
            totalFrames: 300,
          }),
          cancel: vi.fn(),
        };
      });

    const { container } = render(<App />);

    // Verify GitHub links
    expect(screen.getByRole('link', { name: /musviz github repository/i })).toHaveAttribute(
      'href',
      'https://github.com/BanguDevClub/musviz',
    );

    await waitFor(() => expect(decodeSpy).toHaveBeenCalledTimes(1));
    expect(loadImgSpy).toHaveBeenCalledWith(expect.any(File), 'The Factory.webp');

    // Open Saves modal, save configuration in localStorage, and reload it
    fireEvent.click(screen.getByRole('button', { name: /open saved configurations/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Configuration Name'), {
      target: { value: 'Red Factory Preset' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save to browser/i }));
    expect(localStorage.getItem('musviz-saved-configs-v1')).toContain('Red Factory Preset');
    fireEvent.click(screen.getByRole('button', { name: /^load$/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Open and close Credits modal
    fireEvent.click(screen.getByRole('button', { name: /open credits and licenses/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/MIT License • BanguDevClub/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /close/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Switch theme and check persistence
    fireEvent.click(screen.getByRole('button', { name: /dark/i }));
    fireEvent.click(screen.getByRole('option', { name: /catppuccin mocha/i }));
    expect(localStorage.getItem('musviz-theme')).toBe('catppuccin-mocha');

    // Upload custom audio and image
    const userAudio = new File([new Uint8Array([3])], 'user-song.mp3', { type: 'audio/mpeg' });
    const userImage = new File([new Uint8Array([4])], 'user-art.png', { type: 'image/png' });
    const fileInputs = container.querySelectorAll('input[type="file"]');

    fireEvent.change(fileInputs[0]!, { target: { files: [userAudio] } });
    await waitFor(() => expect(decodeSpy).toHaveBeenCalledTimes(2));

    fireEvent.change(fileInputs[1]!, { target: { files: [userImage] } });
    await waitFor(() => expect(loadImgSpy).toHaveBeenCalledWith(userImage, 'user-art.png'));

    // Reset Media in Media tab
    fireEvent.click(screen.getByRole('button', { name: /reset media/i }));
    await waitFor(() => expect(decodeSpy).toHaveBeenCalledTimes(3));

    // Restore embedded cover
    fireEvent.click(screen.getByRole('button', { name: /use embedded art/i }));
    await waitFor(() =>
      expect(loadImgSpy).toHaveBeenCalledWith('data:image/png;base64,BBBB', 'embedded-cover.jpg'),
    );

    // Export workflow & Reset Export
    fireEvent.click(screen.getByRole('button', { name: /export/i }));
    fireEvent.click(screen.getByRole('button', { name: /reset export/i }));
    const exportButton = await screen.findByRole('button', { name: /export 1080p @ 30fps/i });
    fireEvent.click(exportButton);

    await waitFor(() => expect(startExportSpy).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        screen.getByRole('link', { name: /download multifaros-the-factory-1080p-30fps.mp4/i }),
      ).toBeInTheDocument(),
    );
  });

  it('falls back to synthesized demo track when sample fetch fails on startup', async () => {
    const mockCtx = createMockCanvas2DContext();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D,
    );

    vi.spyOn(sampleTrack, 'fetchPublicSampleFiles').mockRejectedValue(new Error('offline'));
    const demoSpy = vi
      .spyOn(demoTrack, 'createDemoAudioFile')
      .mockResolvedValue(new File([new Uint8Array(8)], 'demo.wav', { type: 'audio/wav' }));
    vi.spyOn(demoTrack, 'createDemoArtworkDataUrl').mockReturnValue('data:image/svg+xml,<svg/>');
    vi.spyOn(imageUtils, 'loadNormalizedImageAsset').mockResolvedValue({
      previewUrl: 'blob:mock-demo',
      rasterBlob: new Blob([new Uint8Array([1])], { type: 'image/png' }),
      rasterBytes: new Uint8Array([1]),
      rasterMimeType: 'image/png',
      element: {
        naturalWidth: 800,
        naturalHeight: 800,
        width: 800,
        height: 800,
      } as HTMLImageElement,
      width: 800,
      height: 800,
      fileName: 'neon-horizon-cover.svg',
    });
    vi.spyOn(decodeClient, 'decodeAudioFile').mockResolvedValue(mockAudio('Neon Horizon'));
    vi.spyOn(codecs, 'probeBrowserCodecCapabilities').mockResolvedValue({
      videoEncodable: { avc: true, hevc: false, vp9: true, av1: false, vp8: true, prores: false },
      audioEncodable: {
        aac: true,
        opus: true,
        mp3: false,
        vorbis: true,
        flac: true,
        ac3: false,
        eac3: false,
        dts: false,
        truehd: false,
        'pcm-s16': true,
        'pcm-s16be': true,
        'pcm-s24': true,
        'pcm-s24be': true,
        'pcm-s32': true,
        'pcm-s32be': true,
        'pcm-f32': true,
        'pcm-f32be': true,
        'pcm-f64': true,
        'pcm-f64be': true,
        'pcm-u8': true,
        'pcm-s8': true,
        ulaw: true,
        alaw: true,
      },
    });

    render(<App />);
    await waitFor(() => expect(demoSpy).toHaveBeenCalledTimes(1));
  });
});
