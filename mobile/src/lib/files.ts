import { Linking, Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { buildAuthenticatedUrl, buildUrl, getToken } from "../api/client";
import { ALLOWED_DOCUMENT_EXTENSIONS, getFileExt } from "../utils/formatters";

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024; // Matches backend/src/modules/meeting/documents/documents.routes.ts
const MAX_INLINE_EMBED_BYTES = 5 * 1024 * 1024; // Keeps embedded minutes HTML fast to sync

export interface PickedUploadFile {
  uri: string;
  name: string;
  type: string;
  size?: number;
  webFile?: Blob;
}

export function validateUploadFile(file: { name: string; size?: number }): string | null {
  const ext = getFileExt(file.name);
  if (!ext || !ALLOWED_DOCUMENT_EXTENSIONS.has(ext)) {
    return `File extension '.${ext || "unknown"}' is not permitted. Supported formats: PDF, Word, Excel, PowerPoint, CSV, TXT, and images.`;
  }
  if (file.size && file.size > MAX_UPLOAD_BYTES) {
    return "File exceeds the maximum allowable size of 50MB.";
  }
  return null;
}

export async function pickUploadDocument(): Promise<PickedUploadFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    copyToCacheDirectory: true,
    multiple: false,
    type: "*/*",
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const validationError = validateUploadFile({ name: asset.name, size: asset.size });
  if (validationError) {
    throw new Error(validationError);
  }

  return {
    uri: asset.uri,
    name: asset.name,
    type: asset.mimeType || "application/octet-stream",
    size: asset.size,
    webFile: (asset as any).file,
  };
}

export async function pickUploadImage(): Promise<PickedUploadFile | null> {
  if (Platform.OS !== "web") {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error("Photo library permission is required to attach images.");
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    quality: 0.9,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  const fileName = asset.fileName || `image-${Date.now()}.jpg`;
  const validationError = validateUploadFile({
    name: fileName,
    size: asset.fileSize,
  });
  if (validationError) {
    throw new Error(validationError);
  }

  return {
    uri: asset.uri,
    name: fileName,
    type: asset.mimeType || "image/jpeg",
    size: asset.fileSize,
    webFile: (asset as any).file,
  };
}

export function buildDocumentFormData(file: PickedUploadFile): FormData {
  const formData = new FormData();
  if (Platform.OS === "web" && file.webFile) {
    formData.append("file", file.webFile, file.name);
    return formData;
  }
  formData.append("file", {
    uri: file.uri,
    name: file.name,
    type: file.type,
  } as any);
  return formData;
}

/**
 * Convert a picked image or document into a data: URI matching web FileReader.readAsDataURL output.
 */
export async function readPickedFileAsDataUrl(
  file: PickedUploadFile,
  maxBytes: number = MAX_INLINE_EMBED_BYTES
): Promise<string> {
  if (file.size && file.size > maxBytes) {
    throw new Error(
      `File exceeds the ${Math.round(maxBytes / (1024 * 1024))}MB limit for inline minutes embedding. Use the Documents tab for large files.`
    );
  }

  if (Platform.OS === "web") {
    const blob =
      file.webFile ??
      ((await fetch(file.uri).then((res) => res.blob())) as Blob | undefined);
    if (!blob) {
      throw new Error("Failed to read selected file.");
    }
    if (blob.size > maxBytes) {
      throw new Error(
        `File exceeds the ${Math.round(maxBytes / (1024 * 1024))}MB limit for inline minutes embedding.`
      );
    }
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read file."));
      reader.readAsDataURL(blob);
    });
  }

  const nativeFile = new File(file.uri);
  const base64 = await nativeFile.base64();
  const mime = file.type || "application/octet-stream";
  return `data:${mime};base64,${base64}`;
}

/**
 * Save and share an inline base64 data: attachment chip tapped inside native RichTextViewer.
 */
export async function shareDataUriAttachment(
  dataUrl: string,
  fileName: string
): Promise<void> {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    throw new Error("Invalid attachment data.");
  }
  const base64Payload = dataUrl.slice(commaIdx + 1);
  const safeName = (fileName || "attachment").replace(/[^a-zA-Z0-9._-]/g, "_");
  const target = new File(Paths.cache, `${Date.now()}-${safeName}`);
  await target.write(base64Payload, { encoding: "base64" });

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is not available on this device.");
  }
  await Sharing.shareAsync(target.uri, { dialogTitle: fileName || safeName });
}

export function getDocumentViewUrl(meetingId: string, documentId: string): string {
  return buildAuthenticatedUrl(`/meetings/${meetingId}/documents/${documentId}/view`);
}

export async function downloadDocumentToCache(
  meetingId: string,
  documentId: string,
  fileName: string
): Promise<File> {
  const token = await getToken();
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const target = new File(Paths.cache, `${Date.now()}-${safeName}`);
  const url = buildUrl(`/meetings/${meetingId}/documents/${documentId}/download`);

  return File.downloadFileAsync(url, target, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    idempotent: true,
  });
}

export async function previewOrShareDocument(
  meetingId: string,
  documentId: string,
  fileName: string,
  mimeType?: string
): Promise<void> {
  if (Platform.OS === "web") {
    await Linking.openURL(getDocumentViewUrl(meetingId, documentId));
    return;
  }
  const downloaded = await downloadDocumentToCache(meetingId, documentId, fileName);
  const canPreview = await downloaded.canPreview({ mimeType }).catch(() => false);
  if (canPreview) {
    await downloaded.preview({ title: fileName, mimeType });
    return;
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(downloaded.uri, {
      mimeType,
      dialogTitle: fileName,
    });
    return;
  }
  throw new Error("No viewer or share handler is available on this device.");
}

export async function shareDownloadedDocument(
  meetingId: string,
  documentId: string,
  fileName: string,
  mimeType?: string
): Promise<void> {
  if (Platform.OS === "web") {
    await Linking.openURL(
      buildAuthenticatedUrl(`/meetings/${meetingId}/documents/${documentId}/download`)
    );
    return;
  }
  const downloaded = await downloadDocumentToCache(meetingId, documentId, fileName);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error("Sharing is not available on this device.");
  }
  await Sharing.shareAsync(downloaded.uri, {
    mimeType,
    dialogTitle: `Save or share ${fileName}`,
  });
}
