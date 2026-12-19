import { artworkBlob } from "@/lib/artwork.mjs";
import { visitorClient } from "@/lib/supabase/public";
import { formats } from "@/lib/media.mjs";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const missing = () => new Response(null, { status: 404, headers });

export async function GET(request, { params }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return missing();
  const client = visitorClient();
  const { data, error } = await client.from("media").select("id,storage_path,mime_type,updated_at").eq("id", id).maybeSingle();
  if (error) return new Response(null, { status: 503, headers });
  if (!data || data.mime_type === "application/pdf") return missing();
  const bucket = formats[data.mime_type][0];
  const width = Number(new URL(request.url).searchParams.get("w"));
  const blob = await artworkBlob(data, width, async () => {
    const file = await client.storage.from(bucket).download(data.storage_path, { cacheNonce: crypto.randomUUID() });
    return file.error ? null : new Blob([file.data], { type: data.mime_type });
  });
  if (!blob) return missing();
  const info = { ...headers, "Content-Type": blob.type, "Accept-Ranges": "bytes" };
  const range = request.headers.get("range")?.match(/^bytes=(\d+)-(\d*)$/);
  if (range) {
    const start = Number(range[1]);
    const end = Math.min(blob.size - 1, Number(range[2] || blob.size - 1));
    if (start > end) return new Response(null, { status: 416, headers: { ...info, "Content-Range": "bytes */" + blob.size } });
    return new Response(blob.slice(start, end + 1), { status: 206, headers: {
      ...info, "Content-Range": `bytes ${start}-${end}/${blob.size}`, "Content-Length": String(end - start + 1),
    } });
  }
  return new Response(blob, { headers: { ...info, "Content-Length": String(blob.size) } });
}
