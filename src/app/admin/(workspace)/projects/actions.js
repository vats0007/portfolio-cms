"use server";

import { revalidatePath } from "next/cache";
import { actionClient, hasAdminSession } from "@/lib/supabase/server";
import { sectionFields } from "@/lib/case-study.mjs";
import { projectFields } from "@/lib/project-editor.mjs";

export async function changeProject(operation, project, payload) {
  try {
    const client = await actionClient();
    if (!await hasAdminSession(client)) return "Sign in again to manage projects.";
    const table = client.from("projects");
    let result;
    if (operation === "swap") {
      result = await client.rpc("swap_project_order", {
        first_id: project.id, first_position: project.display_order,
        second_id: payload.id, second_position: payload.display_order,
      });
    } else if (operation === "delete") {
      result = await table.delete().eq("id", project.id).eq("updated_at", project.updated_at).select("id").single();
    } else if (operation === "save") {
      let fields;
      try { fields = projectFields(payload); } catch (error) { return error.message; }
      let sections;
      try { sections = sectionFields(JSON.parse(payload.get("sections"))); }
      catch (error) { return error.message; }
      result = await client.rpc("save_project_with_seo", {
        project_key: project?.id ?? null, expected_update: project?.updated_at ?? null,
        fields, sections,
      });
    } else return "Unknown operation.";
    const error = result.error;
    if (error) {
      if (error.code === "23505") return error.message.includes("project_position")
        ? "That position is taken. Choose an unused number or use the list arrows to swap positions."
        : "That URL slug is already in use.";
      if (error.code === "23503") return "This artwork is unavailable. Select another file.";
      if (error.code === "PGRST202") return operation === "save" ? "Run migration 017 in Supabase to save projects with search and sharing settings." : "Run migration 010 in Supabase to enable reordering.";
      if (["PGRST116", "P0002"].includes(error.code)) return "The project changed. Refresh before trying again.";
      return "Could not save this change. Check the fields and retry.";
    }
    revalidatePath("/admin", "layout");
    revalidatePath("/", "layout");
    return null;
  } catch {
    return "Could not confirm your change. Refresh to check the saved version.";
  }
}
