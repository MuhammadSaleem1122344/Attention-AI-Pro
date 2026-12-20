import { Alert, Linking, Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

export type PickedImage = { uri: string; name: string; mimeType: string; width?: number; height?: number };

function openSettingsPrompt(what: string) {
  if (Platform.OS === "web") return;
  Alert.alert(
    `${what} access is off`,
    `AttentionAI Pro needs ${what.toLowerCase()} access. Turn it on in Settings, then come back and try again.`,
    [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings", onPress: () => Linking.openSettings().catch(() => undefined) },
    ]
  );
}

/**
 * Asks for camera permission. If the user denied it permanently, offers a shortcut to the
 * system settings, because the OS will not show the prompt again.
 */
export async function ensureCameraPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true; // the browser asks when the camera opens
  let perm = await ImagePicker.getCameraPermissionsAsync();
  if (perm.granted) return true;
  if (perm.canAskAgain) perm = await ImagePicker.requestCameraPermissionsAsync();
  if (perm.granted) return true;
  openSettingsPrompt("Camera");
  return false;
}

/** Gallery access. Modern Android/iOS pickers work without it, so a denial is not fatal. */
export async function ensureLibraryPermission(): Promise<boolean> {
  if (Platform.OS === "web") return true;
  let perm = await ImagePicker.getMediaLibraryPermissionsAsync();
  if (perm.granted || perm.accessPrivileges === "limited") return true;
  if (perm.canAskAgain) perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (perm.granted || perm.accessPrivileges === "limited") return true;
  openSettingsPrompt("Photos");
  return false;
}

const MAX_SIDE = 1280;

/**
 * Phone cameras produce 8–12 MP files (3–6 MB). Shrink to ~1280 px JPEG so the upload is
 * small and fast on Wi-Fi; the face mesh does not need more.
 */
export async function prepareForUpload(asset: ImagePicker.ImagePickerAsset): Promise<PickedImage> {
  const base: PickedImage = {
    uri: asset.uri,
    name: asset.fileName || `photo_${Date.now()}.jpg`,
    mimeType: asset.mimeType || "image/jpeg",
    width: asset.width,
    height: asset.height,
  };
  try {
    const w = asset.width || 0;
    const h = asset.height || 0;
    const ctx = ImageManipulator.manipulate(asset.uri);
    if (Math.max(w, h) > MAX_SIDE || !w || !h) {
      ctx.resize(w >= h ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const ref = await ctx.renderAsync();
    const out = await ref.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    return {
      uri: out.uri,
      name: `${base.name.replace(/\.[a-z0-9]+$/i, "")}.jpg`,
      mimeType: "image/jpeg",
      width: out.width,
      height: out.height,
    };
  } catch {
    return base; // fall back to the original file
  }
}

/** Builds the multipart "file" part. Web needs a real Blob; native accepts {uri,name,type}. */
export async function filePart(image: { uri: string; name: string; mimeType: string }): Promise<{
  value: Blob;
  filename?: string;
}> {
  if (Platform.OS === "web") {
    const blob = await (await fetch(image.uri)).blob();
    return { value: blob, filename: image.name };
  }
  return {
    value: { uri: image.uri, name: image.name, type: image.mimeType } as unknown as Blob,
  };
}
