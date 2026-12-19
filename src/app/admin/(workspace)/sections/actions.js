"use server";

import { revalidatePath } from "next/cache";
import { actionClient, hasAdminSession } from "@/lib/supabase/server";
import { pageFields } from "@/lib/page-sections.mjs";

export async function saveSections(id, version, rows) {
  const client = await actionClient();
  if (!await hasAdminSession(client)) return { error:"Sign in again before saving." };
  let sections;
  try { sections = pageFields(rows); }
  catch (error) { return { error:error.message }; }
  const about = sections.some(row => row.section_type === "about_intro");
  const { data, error } = await client.rpc(about ? "save_about_sections" : "save_page_sections", {
    page_key:id, expected_update:version, sections,
  });
  if (error) {
    if (error.code === "P0002") return { error:"Another edit was saved. Reload before editing again." };
    if (error.code === "PGRST202") return { error:about ? "Run migration 016 in Supabase to enable About artwork." : "Run migration 014 in Supabase to enable page saves." };
    return { error:"Save failed. Check the section text and media and try again." };
  }
  revalidatePath("/", "layout");
  return { version:data };
}
