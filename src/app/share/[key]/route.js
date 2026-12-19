import sharp from "sharp";
import { publicSettings } from "@/lib/supabase/settings";
import { visitorClient } from "@/lib/supabase/public";
import { formats } from "@/lib/media.mjs";

const headers = { "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff", "X-Robots-Tag":"noindex" };
const fail = status => new Response(null,{status,headers});

function card(title, label) {
  function escape(text, limit) {
    const chars = Array.from(text.replace(/[\u0000-\u001f]/g," "));
    const line = chars.length > limit ? chars.slice(0,limit-1).join("")+"…" : chars.join("");
    return line.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#293526"/>
    <path d="M710 0h140l150 359L1150 0h140L1035 630h-70z" fill="#364631"/>
    <path d="M80 78h22l22 52 22-52h22l-32 74h-24z" fill="#faf9f4"/>
    <path d="M113 78h22l-11 27z" fill="#bccf85"/>
    <g font-family="sans-serif"><text x="80" y="344" font-size="46" fill="#faf9f4" font-weight="bold">${escape(title,24)}</text>
    <text x="80" y="423" font-size="28" fill="#dbe5c3">${escape(label,38)}</text></g>
    <path d="M80 548h1040" stroke="#79876e"/></svg>`);
}

export async function GET(request,{params}) {
  const { key } = await params;
  if (key !== "site" && !/^project-[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) return fail(404);
  const client = visitorClient();
  let project;
  if (key !== "site") {
    const result = await client.from("projects").select("*,media!project_cover_media(id)")
      .eq("status","published").eq("slug",key.slice(8)).maybeSingle();
    if (result.error) return fail(503);
    if (!result.data) return fail(404);
    project = result.data;
  }
  const site = await publicSettings();
  const id = project?.share_image_id || project?.media?.id || site.shareImage;
  let source;
  if (id) {
    const {data} = await client.from("media").select("mime_type,storage_path").eq("id",id).maybeSingle();
    if (data?.mime_type.startsWith("image/")) {
      const file = await client.storage.from(formats[data.mime_type][0]).download(data.storage_path,
        {cacheNonce:crypto.randomUUID()},{cache:"no-store"});
      if (file.data) source = Buffer.from(await file.data.arrayBuffer());
    }
  }
  const fallback = () => sharp(card(project?.title || site.name, project ? site.title : site.designation)).jpeg().toBuffer();
  const bytes = source ? await sharp(source,{limitInputPixels:64000000}).rotate()
    .resize(1200,630,{fit:"cover"}).flatten({background:"#293526"}).jpeg({quality:85}).toBuffer().catch(fallback) : await fallback();
  return new Response(bytes,{headers:{...headers,"Content-Type":"image/jpeg"}});
}
