import "server-only";
import { connection } from "next/server";
import { visible } from "../page-sections.mjs";
import { visitorClient } from "./public";

export async function readPage(client, slug) {
  const { data, error } = await client.from("pages").select(
    "id,title,slug,updated_at,is_visible,page_sections(*,media_references(*,media(id,mime_type,alt_text)))"
  ).eq("slug",slug).maybeSingle();
  if (error) throw error;
  return data;
}

export async function publicSections(slug) {
  await connection();
  const page = await readPage(visitorClient(),slug);
  // Null means the page hasn't switched to CMS content yet. An empty array
  // is an intentional choice to hide every section and must stay empty.
  return page ? visible(page.page_sections) : null;
}
