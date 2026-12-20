import { AttachmentKind } from '../generated/prisma/client';

export interface DetectedMedia { mime: string; kind: AttachmentKind; ext: string; maxBytes: number }
export const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

const HEIC = new Set(['heic', 'heix', 'hevc', 'heim', 'heis', 'mif1', 'msf1', 'heif']);
const MP4 = new Set(['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'm4v ', 'msnv', 'dash']);

/**
 * Identifies the file from its CONTENT (magic bytes). The client-supplied Content-Type and file name are never trusted.
 * Only photos and videos are accepted; anything else (HTML, SVG, scripts, executables, PDFs...) is rejected.
 */
export function detectMedia(b: Buffer): DetectedMedia | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', kind: 'PHOTO', ext: 'jpg', maxBytes: MAX_IMAGE_BYTES };
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: 'image/png', kind: 'PHOTO', ext: 'png', maxBytes: MAX_IMAGE_BYTES };
  if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return { mime: 'image/webp', kind: 'PHOTO', ext: 'webp', maxBytes: MAX_IMAGE_BYTES };
  if (b.toString('ascii', 4, 8) === 'ftyp') {
    const brand = b.toString('ascii', 8, 12).toLowerCase();
    if (HEIC.has(brand)) return { mime: 'image/heic', kind: 'PHOTO', ext: 'heic', maxBytes: MAX_IMAGE_BYTES };
    if (brand === 'qt  ') return { mime: 'video/quicktime', kind: 'VIDEO', ext: 'mov', maxBytes: MAX_VIDEO_BYTES };
    if (MP4.has(brand)) return { mime: 'video/mp4', kind: 'VIDEO', ext: 'mp4', maxBytes: MAX_VIDEO_BYTES };
  }
  return null;
}
