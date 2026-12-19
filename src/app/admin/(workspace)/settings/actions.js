"use server";

import { revalidatePath } from "next/cache";
import { actionClient, hasAdminSession } from "@/lib/supabase/server";
import { settingsFields } from "@/lib/settings.mjs";

export async function publishSettings(version, input) {
  const client = await actionClient();
  if (!await hasAdminSession(client)) return { error:"Sign in again to update settings." };
  let values;
  try { values = settingsFields(input); }
  catch (error) { return { error:error.message }; }
  const { data, error } = await client.from("site_settings").update(values).eq("id",1)
    .eq("updated_at",version).select("updated_at").maybeSingle();
  if (error?.code === "PGRST204") return { error:"Run migration 017 in Supabase before publishing site settings." };
  if (error?.code === "23503") return { error:"The selected file is unavailable. Check the résumé and sharing image." };
  if (error) return { error:"Settings could not be saved. Check your entries and retry." };
  if (!data) return { error:"Settings changed in another tab. Reload before editing again." };
  revalidatePath("/", "layout");
  return { version:data.updated_at };
}
