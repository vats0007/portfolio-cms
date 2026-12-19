import sharp from "sharp";

// Only call after checking the current administrator and reading the media
// row under RLS. Uploads use unique paths, and edits change updated_at.
const cache = new Map();
const limit = 12 * 1024 * 1024;
let bytes = 0;

export async function thumbnail(row, download) {
  const key = JSON.stringify([row.id,row.storage_path,row.updated_at]);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key,hit);
    return hit;
  }
  const source = await download();
  if (!source) return null;
  const preview = await sharp(Buffer.from(await source.arrayBuffer()), {limitInputPixels:64000000})
    .rotate().resize(384,288,{fit:"inside",withoutEnlargement:true}).webp({quality:76}).toBuffer();
  if (preview.length > limit) return preview;
  if (!cache.has(key)) {
    while (bytes + preview.length > limit) {
      const oldest = cache.keys().next().value;
      bytes -= cache.get(oldest).length;
      cache.delete(oldest);
    }
    cache.set(key,preview);
    bytes += preview.length;
  }
  return preview;
}
