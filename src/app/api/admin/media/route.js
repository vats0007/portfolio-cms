import { allowedMediaOrigin } from "@/lib/media-origin.mjs";
import { mediaList } from "@/lib/admin-media.mjs";
import { thumbnail } from "@/lib/admin-thumbnail.mjs";
import { validCrop } from "@/lib/visuals.mjs";
import { actionClient, hasAdminSession } from "@/lib/supabase/server";
import { formats, problem } from "@/lib/media.mjs";
import { MediaError, readMediaBody, register, removeObject } from "@/lib/media-storage.mjs";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const fail = (error, status = 400) => reply({ error }, status);

async function handle(request) {
  if (request.method !== "GET" && !allowedMediaOrigin(request.headers, process.env.ADMIN_ORIGIN))
    return fail("Invalid request origin.", 403);
  try {
    const client = await actionClient();
    if (!await hasAdminSession(client)) return fail("Sign in again to manage media.", 401);
    const id = request.nextUrl.searchParams.get("id");
    if (request.method === "POST") {
      const type = request.headers.get("content-type");
      const issue = problem(type, Number(request.headers.get("content-length")));
      if (issue) return fail(issue);
      const name = request.nextUrl.searchParams.get("name") || "media";
      let crop;
      try { crop = JSON.parse(request.headers.get("x-media-crop") || "null"); }
      catch { return fail("Invalid crop data."); }
      if (!validCrop(crop) || (crop && type === "application/pdf")) return fail("Invalid crop.");
      const path = await register(client, await readMediaBody(request, Number(request.headers.get("content-length"))), type, name, crop);
      return reply({ ok: true, path }, 201);
    }
    const media = client.from("media");
    if (request.method === "GET" && !id) {
      const params = request.nextUrl.searchParams;
      if (params.has("page") && !/^\d{1,5}$/.test(params.get("page"))) return fail("Invalid page.");
      return reply(await mediaList(client,params));
    }
    if (!id || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) return fail("Invalid media ID.");
    if (request.method === "PATCH") {
      if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
        return fail("Use JSON for metadata.", 415);
      const bytes = await readMediaBody(request, 16384);
      let metadata;
      try { metadata = JSON.parse(bytes.toString("utf8")); }
      catch { return fail("Invalid metadata."); }
      const { alt_text: alt, default_crop: crop } = metadata ?? {};
      if (crop !== undefined && !validCrop(crop)) return fail("Invalid crop.");
      if (typeof alt !== "string" || alt.length > 500) return fail("Use up to 500 characters.");
      const { error } = await media.update({ alt_text: alt.trim(), default_crop: crop }).eq("id", id).select("id").single();
      if (error) return fail("Could not update alt text. Refresh and try again.", 409);
      return reply({ ok: true });
    }
    const query = request.method === "DELETE" ? media.delete() : media;
    const { data, error } = await query.select("id,storage_path,mime_type,updated_at").eq("id", id).single();
    if (error?.code === "23503") return fail("This file is in use. Detach it before removing it.", 409);
    if (!data || error) return fail("File unavailable. Refresh the library.", 404);
    const store = client.storage.from(formats[data.mime_type][0]);
    if (request.method === "DELETE") {
      await removeObject(store, data.storage_path);
      return reply({ ok: true });
    }
    if (request.nextUrl.searchParams.get("thumb") === "1" && data.mime_type.startsWith("image/")) {
      const preview = await thumbnail(data, async () => (await store.download(data.storage_path)).data);
      if (!preview) return fail("Preview unavailable.",404);
      return new Response(preview,{headers:{...headers,"Content-Type":"image/webp",
        "Cross-Origin-Resource-Policy":"same-origin"}});
    }
    const file = await store.download(data.storage_path);
    if (file.error) return fail("Preview unavailable.", 404);
    return new Response(file.data, { headers: { ...headers, "Content-Type": data.mime_type,
      "Content-Disposition": "inline", "Cross-Origin-Resource-Policy": "same-origin" } });
  } catch (error) {
    if (error instanceof MediaError) return fail(error.message);
    console.error("Media request failed", error.code);
    return fail("Media request failed. Please retry.", 500);
  }
}

export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
