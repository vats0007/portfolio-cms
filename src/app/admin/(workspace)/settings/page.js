import { siteOrigin } from "@/lib/seo.mjs";
import { mediaList } from "@/lib/admin-media.mjs";
import { requireAdmin } from "@/lib/supabase/server";
import SiteSettings from "@/components/admin/SiteSettings";
import { skillCategories } from "@/data/skills";

export const instant = false;
export const metadata = { title:"Site Settings" };

export default async function SettingsPage() {
  const client = await requireAdmin();
  const [{ data, error }, documents] = await Promise.all([
    client.from("site_settings").select("*").eq("id",1).single(),
    mediaList(client,new URLSearchParams("view=pdf")).catch(() => null),
  ]);
  if (error) return <p role="alert">Unable to load site settings. Refresh to retry.</p>;
  return <SiteSettings origin={siteOrigin(process.env.SITE_URL)} documentsList={documents} initial={{ ...data, skill_categories:data.skill_categories ?? skillCategories }} />;
}
