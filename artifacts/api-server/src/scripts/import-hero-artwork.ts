import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { bannerStorage } from "../lib/promotional-banner-images";

// Explicitly imported artwork; original JPEG bytes are preserved, not cropped or recomposed.
const files = [
  ["mobile-legends", "b4526cd8806ac26217036f7e2617506e_1796078122855.jpg"],
  ["genshin-impact", "IMG_20261130_233316_1796078131772.jpg"],
  ["honkai-star-rail", "a0a344727910d89d05e66fa5e327f01e_1796078143894.jpg"],
  ["zenless-zone-zero", "IMG_20261130_233341_1796078156979.jpg"],
  ["wuthering-waves", "13a208c3032458c7d497a4b1edc7d4e6_1796078296607.jpg"],
  ["neverness-to-ever", "0_1000142216_1796078375536.jpg"],
];

async function main() {
  for (const [key, file] of files) {
    const bytes = await readFile(`../../attached_assets/${file}`);
    const { width, height, format } = await sharp(bytes).metadata();
    if (format !== "jpeg" || !width || !height) throw new Error(`Invalid artwork: ${key}`);
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 32);
    const objectPath = `/objects/uploads/${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20)}`;
    const url = await bannerStorage.getObjectEntityUploadURL(objectPath);
    const response = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body: bytes });
    if (!response.ok) throw new Error(`Artwork upload failed: ${key}`);
    console.log(JSON.stringify({ key, objectPath, width, height, bytes: bytes.length }));
  }
}
main().catch(() => { console.error("Hero artwork import failed"); process.exitCode = 1; });
