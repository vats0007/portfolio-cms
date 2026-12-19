import "server-only";
import { cache } from "react";
import { connection } from "next/server";
import { visitorClient } from "./public";
import { projectRows } from "./projects";
import { projectView } from "../case-study.mjs";

const detailColumns = "*,media!project_cover_media(id,alt_text),project_sections(*,media_references(*,media(id,mime_type,alt_text)))";

export const publicProjects = cache(async function publicProjects(indexOnly = false, featuredOnly = false) {
  await connection();
  const rows = await projectRows(visitorClient(), indexOnly ? "id,title,slug,engine,display_order,status" : "*,media!project_cover_media(id,alt_text)", true, featuredOnly);
  return rows.map(row => projectView(row));
});

export async function readDetail(client, key, value, published = false) {
  const query = columns => {
    const q = client.from("projects").select(columns).eq(key, value);
    if (published) q.eq("status", "published");
    return q.maybeSingle();
  };
  const result = await query(detailColumns.replace("project_sections(*,", "project_sections(*,project_blocks(*),"));
  // Preserve the existing public site while migration 012 is pending.
  return result.error?.code === "PGRST200" ? query(detailColumns) : result;
}

export const publishedDetail = cache(async function publishedDetail(slug) {
  await connection();
  const { data, error } = await readDetail(visitorClient(), "slug", slug, true);
  if (error) throw error;
  return data;
});
