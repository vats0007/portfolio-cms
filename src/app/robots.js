import { siteOrigin } from "@/lib/seo.mjs";

export default function robots() {
  const origin = siteOrigin(process.env.SITE_URL);
  if (origin.startsWith("http://localhost")) return {rules:{userAgent:"*",disallow:"/"}};
  return {
    rules:{userAgent:"*",allow:"/",disallow:["/admin","/api/admin/","/project-unavailable"]},
    sitemap:origin + "/sitemap.xml",
  };
}
