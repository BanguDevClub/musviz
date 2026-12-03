export const SAMPLE_AUDIO_FILENAME = 'Multifaros - The Factory.mp3';
export const SAMPLE_IMAGE_FILENAME = 'The Factory.webp';
export const SAMPLE_OFFICIAL_URL = 'https://freemusicarchive.org/music/Multifaros/The_Factory/';

export interface PublicSampleFiles {
  audioFile: File;
  imageFile: File;
}

function resolvePublicUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || '/musviz/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${encodeURIComponent(filename)}`;
}

/**
 * Fetches the bundled sample track ("Multifaros - The Factory.mp3") and cover image
 * ("The Factory.webp") from the Vite public directory as File instances for Mediabunny.
 */
export async function fetchPublicSampleFiles(): Promise<PublicSampleFiles> {
  const [audioResp, imageResp] = await Promise.all([
    fetch(resolvePublicUrl(SAMPLE_AUDIO_FILENAME)),
    fetch(resolvePublicUrl(SAMPLE_IMAGE_FILENAME)),
  ]);

  if (!audioResp.ok) {
    throw new Error(`Failed to fetch sample audio (${audioResp.status}).`);
  }
  if (!imageResp.ok) {
    throw new Error(`Failed to fetch sample artwork (${imageResp.status}).`);
  }

  const [audioBlob, imageBlob] = await Promise.all([audioResp.blob(), imageResp.blob()]);

  // Guard against SPA/404 HTML responses when sample files aren't served
  if (audioBlob.type.includes('text/html') || audioBlob.size < 1024) {
    throw new Error('Sample audio asset returned an invalid payload.');
  }

  return {
    audioFile: new File([audioBlob], SAMPLE_AUDIO_FILENAME, {
      type: audioBlob.type || 'audio/mpeg',
    }),
    imageFile: new File([imageBlob], SAMPLE_IMAGE_FILENAME, {
      type: imageBlob.type || 'image/webp',
    }),
  };
}
