import { execFile } from "node:child_process";
import { formats, problem } from "./media.mjs";

export class MediaError extends Error {}

export async function readMediaBody(request, limit) {
  const reader = request.body?.getReader();
  if (!reader) throw new MediaError("Missing request body.");
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new MediaError("Request exceeds the allowed size.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (request.headers.has("content-length") && Number(request.headers.get("content-length")) !== size)
    throw new MediaError("Incomplete request body.");
  return Buffer.concat(chunks, size);
}

export async function inspect(bytes, type) {
  const issue = problem(type, bytes.length);
  if (issue) throw new MediaError(issue);
  const invalid = new MediaError("File contents do not match the selected format or the file is damaged.");
  if (type === "application/pdf") {
    if (!bytes.subarray(0, 8).toString().startsWith("%PDF-") ||
        !bytes.subarray(-1024).includes("%%EOF")) throw invalid;
    return {};
  }
  const ext = formats[type][2];
  const [signature, offset] = {
    png: ["89504e470d0a1a0a", 0], jpg: ["ffd8ff", 0], webp: ["57454250", 8],
    gif: ["47494638", 0], mp4: ["66747970", 4],
  }[ext];
  if (bytes.subarray(offset, offset + signature.length / 2).toString("hex") !== signature) throw invalid;
  const output = await new Promise((resolve, reject) => {
    const proc = execFile("ffprobe", ["-v", "error", "-protocol_whitelist", "pipe",
      "-format_whitelist", "png_pipe,jpeg_pipe,webp_pipe,gif,mov,mp4,m4a,3gp,3g2,mj2",
      "-select_streams", "V:0", "-show_entries", "stream=width,height,codec_name",
      "-of", "json", "pipe:0"], { timeout: 10000 }, (error, stdout) => {
      if (error?.code === "ENOENT") reject(new MediaError("Install ffprobe on the server to verify uploads."));
      else if (error) reject(invalid);
      else resolve(stdout);
    });
    proc.stdin.on("error", error => { if (error.code !== "EPIPE") reject(invalid); });
    proc.stdin.end(bytes);
  });
  const { width, height, codec_name } = JSON.parse(output).streams?.[0] || {};
  if (!(width > 0 && height > 0) || (ext !== "mp4" && codec_name !== (ext === "jpg" ? "mjpeg" : ext))) throw invalid;
  if (ext !== "mp4" && width * height > 64000000)
    throw new MediaError("Use an image up to 64 megapixels.");
  return { width, height };
}

export async function register(client, bytes, type, name, crop = null) {
  const dimensions = await inspect(bytes, type);
  const [bucket, , ext] = formats[type];
  const stem = name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 100);
  const path = `library/${crypto.randomUUID()}/${stem || "media"}.${ext}`;
  const store = client.storage.from(bucket);
  const uploaded = await store.upload(path, bytes, { contentType: type, upsert: false, cacheControl: "0" });
  if (uploaded.error) throw new MediaError("Storage rejected the upload. Check the connection and try again.");
  try {
    const { data, error } = await store.download(path);
    if (error || !Buffer.from(await data.arrayBuffer()).equals(bytes)) throw new MediaError("Upload verification failed.");
    const result = await client.from("media").insert({
      storage_path: path, mime_type: type, size_bytes: bytes.length, ...dimensions, ...(crop ? { default_crop: crop } : {}),
    });
    if (result.error) throw new MediaError("Could not register the file.");
  } catch (error) {
    await removeObject(store, path);
    throw error;
  }
  return path;
}

export async function removeObject(store, path) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await store.remove([path]);
      if (!result.error && result.data?.some(file => file.name === path)) return;
    } catch { /* Retry a dropped connection once. */ }
  }
  throw new MediaError("Could not confirm storage cleanup. Check the bucket for " + path);
}
