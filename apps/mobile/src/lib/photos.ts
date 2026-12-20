import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * Pick → resize → re-encode as JPEG, returning the bytes for Backend.uploadPhoto.
 * Re-encoding strips EXIF metadata, including GPS location.
 */
export async function pickPhoto(maxEdge: number, quality: number): Promise<ArrayBuffer | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Allow photo access in Settings to add photos.');
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 1, exif: false,
  });
  if (picked.canceled || !picked.assets[0]) return null;
  const asset = picked.assets[0];

  const ctx = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width ?? 0, asset.height ?? 0) > maxEdge) {
    if ((asset.width ?? 0) >= (asset.height ?? 0)) ctx.resize({ width: maxEdge });
    else ctx.resize({ height: maxEdge });
  }
  const rendered = await ctx.renderAsync();
  const out = await rendered.saveAsync({ compress: quality, format: SaveFormat.JPEG });
  return (await fetch(out.uri)).arrayBuffer();
}
