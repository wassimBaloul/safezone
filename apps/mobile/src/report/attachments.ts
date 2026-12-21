import * as ImagePicker from 'expo-image-picker';
import type { PendingAttachment } from '@/offline/queue';

export const MAX_ATTACHMENTS = 8;
const LIMIT = { PHOTO: 12 * 1024 * 1024, VIDEO: 40 * 1024 * 1024 };
export type Source = 'camera' | 'photo' | 'video';

export function toAttachment(a: { uri: string; fileName?: string | null; mimeType?: string | null; fileSize?: number | null; type?: string | null }): { ok: true; value: PendingAttachment } | { ok: false; error: string } {
  const kind = a.type === 'video' || (a.mimeType ?? '').startsWith('video/') ? 'VIDEO' : 'PHOTO';
  if (a.fileSize && a.fileSize > LIMIT[kind]) return { ok: false, error: `${kind === 'VIDEO' ? 'Videos' : 'Photos'} can be at most ${LIMIT[kind] / 1024 / 1024} MB.` };
  const name = a.fileName ?? a.uri.split('/').pop() ?? (kind === 'VIDEO' ? 'video.mp4' : 'photo.jpg');
  return { ok: true, value: { uri: a.uri, name, mime: a.mimeType ?? (kind === 'VIDEO' ? 'video/mp4' : 'image/jpeg'), kind } };
}

/** Returns the new attachment, null if the user cancelled, or an error message to show. */
export async function pick(source: Source): Promise<{ attachment?: PendingAttachment; error?: string }> {
  if (source !== 'photo') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return { error: 'Camera permission is off. Enable it in Settings to take photos or video.' };
  }
  const res = source === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 })
    : source === 'video' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['videos'], videoMaxDuration: 30 })
    : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (res.canceled || !res.assets?.[0]) return {};
  const r = toAttachment(res.assets[0]);
  return r.ok ? { attachment: r.value } : { error: r.error };
}
