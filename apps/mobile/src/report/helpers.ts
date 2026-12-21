import { ApiError } from '@/api/client';

export function buildDescription(description: string, notes: string): string | undefined {
  const parts = [description.trim(), notes.trim() ? `Additional notes: ${notes.trim()}` : ''].filter(Boolean);
  return parts.length ? parts.join('\n\n') : undefined;
}

export function scanErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.isNetwork) return 'A connection is needed to verify a QR code. Go back and choose the location manually.';
    if (e.status === 404) return 'This QR code is not recognised (it may be outdated or belong to another site).';
    if (e.status === 403) return 'You are not assigned to this building. Ask your supervisor, or choose another location.';
  }
  return 'Could not read this QR code. Try again.';
}
