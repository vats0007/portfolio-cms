import { filename, usage } from "./media.mjs";

const basic = `*,projects!project_cover_media(title),site_settings!site_resume_media(resume_path),
  media_references(step_id,project_sections(heading,projects(title)),page_sections(heading,pages(title)))`;
const details = basic + ",project_shares:projects!project_share_media(title),site_shares:site_settings!site_share_media(id)";
const columns = {
  pdf:"id,storage_path",
  images:"id,storage_path,mime_type,alt_text,default_crop",
  visuals:"id,storage_path,mime_type,alt_text,default_crop",
};
const types = {
  Images:["image/png","image/jpeg","image/webp"],
  GIFs:["image/gif"], Videos:["video/mp4"], PDFs:["application/pdf"],
};

export const pageSize = 24;

export async function mediaList(client, params) {
  const view = params.get("view");
  const compact = Object.hasOwn(columns,view);
  const filter = params.get("type");
  const path = params.get("path");
  const page = Number(params.get("page"));
  const paged = params.has("page");
  const term = params.get("q")?.trim().toLowerCase();
  if (!Number.isInteger(page) || page < 0 || page > 100000) throw RangeError("Invalid page.");
  const items = [];
  const start = page * pageSize;
  // Usage search spans joined project and section labels. Scan only on an
  // explicit search so matches beyond the first page remain discoverable.
  const direct = paged && !term;
  let fields = compact ? columns[view] : details;
  let offset = direct ? start : 0;
  for (;;) {
    let query = client.from("media").select(fields)
      .order("created_at",{ascending:false}).order("id");
    if (view === "pdf") query = query.eq("mime_type","application/pdf");
    if (view === "images") query = query.like("mime_type","image/%");
    if (view === "visuals") query = query.neq("mime_type","application/pdf");
    if (path) query = query.eq("storage_path",path);
    if (Object.hasOwn(types,filter)) query = query.in("mime_type",types[filter]);
    const size = direct ? pageSize + 1 : 200;
    const {data,error} = await query.range(offset,offset+size-1);
    if (fields === details && error?.code === "PGRST200") {
      fields = basic;
      continue;
    }
    if (error) throw error;
    offset += data.length;
    for (const item of data) {
      if (!term || [filename(item),item.alt_text,...(compact ? [] : usage(item))]
        .join(" ").toLowerCase().includes(term)) items.push(item);
    }
    if (direct || data.length < size || (paged && items.length > start+pageSize)) break;
  }
  if (!paged) return items;
  const from = direct ? 0 : start;
  return {items:items.slice(from,from+pageSize),more:items.length>from+pageSize};
}
