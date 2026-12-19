import { connection } from "next/server";
import { siteOrigin } from "@/lib/seo.mjs";
import { visitorClient } from "@/lib/supabase/public";
import { projectRows } from "@/lib/supabase/projects";
import { pages } from "@/lib/page-sections.mjs";

export default async function sitemap() {
  await connection();
  const origin = siteOrigin(process.env.SITE_URL);
  const rows = await projectRows(visitorClient(),"slug,updated_at",true);
  return [
    ...Object.keys(pages).map(path => ({url:origin+path})),
    ...rows.map(row => ({url:origin+"/projects/"+row.slug,lastModified:row.updated_at})),
  ];
}
