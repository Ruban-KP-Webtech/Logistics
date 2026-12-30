import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Linking } from "react-native";

/** What RN's FormData accepts in place of a browser File. */
export type UploadFile = { uri: string; name: string; type: string };

function guessMime(name: string, fallback: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    jfif: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    avif: "image/avif",
    heic: "image/heic",
    heif: "image/heif",
    pdf: "application/pdf",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
  return map[ext] ?? fallback;
}

/** Photo library, one image. Null if cancelled. */
export async function pickImage(): Promise<UploadFile | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error("Photo library access is off. Turn it on in Settings → Logistics (or Expo Go) → Photos.");

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.7, // keeps the upload small; 1.0 gives 5–8MB files from a modern phone
  });

  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const name = asset.fileName ?? `photo-${Date.now()}.jpg`;
  return { uri: asset.uri, name, type: asset.mimeType ?? guessMime(name, "image/jpeg") };
}

/** Camera, one photo — a business card or a document. Null if cancelled. */
export async function pickCameraPhoto(): Promise<UploadFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error("Camera access is off. Turn it on in Settings → Logistics (or Expo Go) → Camera.");
  const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const name = asset.fileName ?? `photo-${Date.now()}.jpg`;
  return { uri: asset.uri, name, type: asset.mimeType ?? "image/jpeg" };
}

/** One PDF or image. */
export async function pickDocument(): Promise<UploadFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ["application/pdf", "image/*"],
    copyToCacheDirectory: true, // required, or the URI can be unreadable at upload time
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const name = asset.name ?? `document-${Date.now()}`;
  return { uri: asset.uri, name, type: asset.mimeType ?? guessMime(name, "application/octet-stream") };
}

/** Any number of files of any type (the web's <input type=file multiple>). */
export async function pickAnyFiles(): Promise<UploadFile[]> {
  const result = await DocumentPicker.getDocumentAsync({
    type: "*/*",
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled || !result.assets?.length) return [];
  return result.assets.map((a) => {
    const name = a.name ?? `file-${Date.now()}`;
    return { uri: a.uri, name, type: a.mimeType ?? guessMime(name, "application/octet-stream") };
  });
}

/** Appends a picked file the way RN's FormData expects. */
export function appendFile(form: FormData, key: string, file: UploadFile) {
  form.append(key, file as any);
}

/** path + fileName, opened in the browser. */
export async function openRemoteFile(path?: string, fileName?: string) {
  if (!path || !fileName) return;
  await Linking.openURL(path + fileName);
}
