import sharp from "sharp";
import { ObjectStorageService } from "./objectStorage";

export const MAX_BANNER_BYTES = 8 * 1024 * 1024;
export const bannerStorage = new ObjectStorageService();

export function isSafeBannerDestination(value: string | null | undefined): boolean {
  if (value == null || value === "") return true;
  if (/[\u0000-\u0020\u007f\\]/.test(value)) return false;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export async function readBannerObject(objectPath: string): Promise<Buffer> {
  const url = await bannerStorage.getObjectEntitySignedURL(objectPath, "GET");
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok || !response.body) throw new Error("image_unavailable");
  if (Number(response.headers.get("content-length")) > MAX_BANNER_BYTES) {
    await response.body.cancel();
    throw new Error("image_too_large");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BANNER_BYTES) throw new Error("image_too_large");
      chunks.push(value);
    }
    return Buffer.concat(chunks);
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function optimizeBannerImage(bytes: Buffer, contentType: string) {
  if (!bytes.length || bytes.length > MAX_BANNER_BYTES) throw new Error("invalid_image_size");
  const image = sharp(bytes, { limitInputPixels: 16_000_000, failOn: "warning" });
  const metadata = await image.metadata();
  const expected = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[contentType];
  if (!expected || metadata.format !== expected || (metadata.pages ?? 1) > 1
    || !metadata.width || !metadata.height || metadata.width < 64 || metadata.height < 64) {
    throw new Error("invalid_image_format");
  }
  const optimized = await image.rotate()
    .resize({ width: 1920, height: 1200, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82, effort: 4 })
    .toBuffer({ resolveWithObject: true });
  return { bytes: optimized.data, width: optimized.info.width, height: optimized.info.height };
}

export async function writeBannerObject(objectPath: string, bytes: Buffer): Promise<void> {
  const url = await bannerStorage.getObjectEntityUploadURL(objectPath);
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "image/webp" },
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error("optimized_image_upload_failed");
}
