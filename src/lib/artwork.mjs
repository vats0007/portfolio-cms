import sharp from "sharp";
import { artworkWidths } from "./artwork-widths.mjs";

// Only transformed images are retained. Call after the visitor's media lookup.
const variants = new Map();
const budget = 24 * 1024 * 1024;
let bytes = 0;

export async function artworkBlob(media, width, download) {
  if (!artworkWidths.includes(width) || !["image/png", "image/jpeg", "image/webp"].includes(media.mime_type)) return download();
  const key = JSON.stringify([media.id, media.storage_path, media.updated_at, width]);
  if (variants.has(key)) return variants.get(key);
  const source = await download();
  if (!source) return null;
  try {
    const image = sharp(Buffer.from(await source.arrayBuffer()), { limitInputPixels: 64000000 });
    const meta = await image.metadata();
    if (meta.pages > 1 || (meta.format === "webp" && meta.width <= width)) return source;
    const output = await image.rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    if (output.length >= source.size) return source;
    const result = new Blob([output], { type: "image/webp" });
    if (variants.has(key)) return variants.get(key);
    if (result.size <= budget) {
      while (bytes + result.size > budget || variants.size >= 128) {
        const oldest = variants.keys().next().value;
        bytes -= variants.get(oldest).size;
        variants.delete(oldest);
      }
      variants.set(key, result);
      bytes += result.size;
    }
    return result;
  } catch {
    return source;
  }
}
