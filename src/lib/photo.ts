import { supabase } from './supabase';

/** Shrinks a photo to at most `max` px on the long side (phones take 4000px
 *  photos) and uploads it to the public "photos" bucket. Returns its URL. */
export async function uploadPhoto(file: File, folder: 'players' | 'teams', max = 600): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('INVALID_IMAGE');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('INVALID_IMAGE'))), 'image/jpeg', 0.85),
  );
  const path = `${folder}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from('photos').upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error('UPLOAD_FAILED');
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
