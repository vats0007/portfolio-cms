import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { artworkSources } from "../src/lib/artwork-widths.mjs";
import { artworkBlob } from "../src/lib/artwork.mjs";

test("responsive URLs are limited to public artwork", () => {
  const src = "/api/artwork/00000000-0000-0000-0000-000000000000";
  assert.ok(artworkSources(src).includes(src + "?w=768 768w"));
  for (const url of ["blob:preview", "/api/admin/media?id=1", src + "?test", "https://example.org"]) {
    assert.equal(artworkSources(url), undefined);
  }
});

test("variants shrink images, reuse bytes and respect replacement versions", async () => {
  const source = new Blob([await sharp({ create: {
    width: 1600, height: 900, channels: 3, background: "red",
  } }).png().toBuffer()], { type: "image/png" });
  const media = { id: "test", storage_path: "test.png", mime_type: source.type, updated_at: "a" };
  const result = await artworkBlob(media, 480, () => source);
  assert.equal(result.type, "image/webp");
  assert.ok(result.size < source.size);
  const metadata = await sharp(Buffer.from(await result.arrayBuffer())).metadata();
  assert.deepEqual([metadata.width, metadata.height], [480, 270]);
  assert.equal(await artworkBlob(media, 480, () => assert.fail()), result);
  assert.equal(await artworkBlob({ ...media, updated_at: "b" }, 480, () => null), null);
  for (const width of [0, 42, 100000]) assert.equal(await artworkBlob(media, width, () => source), source);
  for (const mime_type of ["image/gif", "video/mp4"]) {
    assert.equal(await artworkBlob({ ...media, mime_type }, 480, () => source), source);
  }
});
