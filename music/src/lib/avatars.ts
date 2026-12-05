// Uploaded profile photos in R2 (accounts step 5): what may be stored, and deleting one that was replaced or removed.
/** The largest upload: a 256 × 256 WebP or JPEG is usually 10 to 40 KB. */
export const PHOTO_MAX = 100_000;

/** The picture's type from its first bytes (never from what the browser says), or null if it's not JPEG, PNG or WebP. */
export function imageType(b: Uint8Array): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  const at = (i: number, ...bytes: number[]) => bytes.every((x, j) => b[i + j] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp'; // RIFF….WEBP
  return null;
}

/** The R2 key of an upload's address (music.ar-va.com/avatars/<key>), or null for any other address. */
export const avatarKey = (url: string | null) => url?.match(/\/avatars\/([\w-]{20,64})$/)?.[1] ?? null;

/** Deletes an upload that was replaced or removed (anything that isn't one is left alone). */
export async function deleteAvatar(bucket: R2Bucket, url: string | null) {
  const key = avatarKey(url);
  if (key) await bucket.delete(key).catch((e) => console.log('avatar delete failed', key, e));
}
