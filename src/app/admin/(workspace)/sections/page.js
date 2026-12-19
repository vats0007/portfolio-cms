import { requireAdmin } from "@/lib/supabase/server";
import { visitorClient } from "@/lib/supabase/public";
import { publicSettings } from "@/lib/supabase/settings";
import { readPage } from "@/lib/supabase/pages";
import { pages } from "@/lib/page-sections.mjs";
import PageEditor from "@/components/admin/PageEditor";

export const instant = false;
export const metadata = { title: "Section Editor" };

async function homeSources() {
  const [site, projects] = await Promise.all([
    publicSettings(),
    visitorClient().from("projects").select("id").eq("status", "published").eq("is_featured", true).limit(1),
  ]);
  return {
    contact: Boolean(site.email || site.profiles.length),
    skills: site.skills.length > 0,
    featured: projects.error ? null : projects.data.length > 0,
  };
}

export default async function SectionEditorPage({ searchParams }) {
  const client = await requireAdmin();
  const { page } = await searchParams;
  const slug = typeof page === "string" && Object.hasOwn(pages,page) ? page : "/";
  let data, sources;
  try {
    [data, sources] = await Promise.all([
      readPage(client,slug),
      slug === "/" ? homeSources().catch(() => null) : null,
    ]);
  }
  catch { return <p role="alert">Unable to load page sections. Refresh and try again.</p>; }
  if (!data) return <p role="alert">No page record found for {pages[slug]}.</p>;
  return <PageEditor key={data.id + data.updated_at} page={data} sources={sources} />;
}
