import { publicSettings } from "@/lib/supabase/settings";
import { searchCopy, siteOrigin } from "@/lib/seo.mjs";

export default async function StructuredData({ project }) {
  const site = await publicSettings();
  const origin = siteOrigin(process.env.SITE_URL);
  const {title,description} = searchCopy(site, project);
  const schema = {
    "@context":"https://schema.org",
    "@type":project ? "CreativeWork" : "WebSite",
    name:title, description,
    url:origin + (project ? "/projects/"+project.slug : "/"),
    image:origin + "/share/" + (project ? "project-"+project.slug : "site"),
    ...(site.name !== "Portfolio" && {author:{"@type":"Person",name:site.name,sameAs:site.profiles.map(p=>p.url)}}),
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replaceAll("<","\\u003c")}} />;
}
