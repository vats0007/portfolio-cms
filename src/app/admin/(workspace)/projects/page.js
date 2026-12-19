import { publicSettings } from "@/lib/supabase/settings";
import { siteOrigin } from "@/lib/seo.mjs";
import Link from "next/link";
import { requireAdmin } from "@/lib/supabase/server";
import { projectRows } from "@/lib/supabase/projects";
import { readDetail } from "@/lib/supabase/portfolio";
import ProjectManager from "@/components/admin/ProjectManager";

export const instant = false;
export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }) {
  const client = await requireAdmin();
  const { edit } = await searchParams;
  let projects = [], project;
  try {
    if (!edit) {
      projects = await projectRows(client, "id,title,slug,status,engine,display_order,is_featured,updated_at,media!project_cover_media(id)");
    } else if (edit === "new") {
      const { data, error } = await client.from("projects").select("display_order")
        .order("display_order", { ascending:false }).limit(1);
      if (error) throw error;
      projects = data;
    } else if (typeof edit === "string" && /^[a-f0-9-]{36}$/i.test(edit)) {
      const { data, error } = await readDetail(client, "id", edit);
      if (error) throw error;
      project = data;
    }
  } catch {
    return <p role="alert">Could not load projects. <Link href="/admin/projects">Return to projects</Link></p>;
  }
  if (edit && edit !== "new" && !project) return <p>Project unavailable. <Link href="/admin/projects">Back to projects</Link></p>;
  const site = edit ? await publicSettings() : null;
  const preview = site && {origin:siteOrigin(process.env.SITE_URL),title:site.title,description:site.description,shareImage:site.shareImage};
  return <ProjectManager site={preview} key={edit || "list"} projects={projects} editing={!!edit} project={project} />;
}
