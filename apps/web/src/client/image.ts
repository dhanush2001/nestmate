/**
 * Resize and re-encode an image in the browser. Drawing to a canvas and
 * exporting a new JPEG drops all EXIF metadata, including GPS location.
 */
export async function prepareImage(file: File, maxEdge: number, quality = 0.82): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp|heic)$/i.test(file.name)) {
    throw new Error('Please choose a JPEG, PNG or WebP image.');
  }
  if (file.size > 25 * 1024 * 1024) throw new Error('That image is too large (25 MB max).');
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Could not open that image.'); });
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', quality));
  if (!blob) throw new Error('Could not process that image.');
  return blob;
}
