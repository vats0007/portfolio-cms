export function siteOrigin(value) {
  if (!value?.trim()) return "http://localhost:3000";
  const url = new URL(value);
  if ((url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "localhost")) ||
    url.pathname !== "/" || url.search || url.hash || url.username || url.password)
    throw Error("SITE_URL must be the HTTPS origin of your portfolio.");
  return url.origin;
}

export function shareImageId(value) {
  if (!value) return null;
  if (typeof value !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value))
    throw Error("Select a sharing image from the library.");
  return value;
}

export function searchCopy(site, project) {
  const title = project?.seo_title?.trim() || (project?.title ? project.title + " | " + site.title : site.title);
  const body = project?.description?.replace(/\s+/g," ").trim();
  const fallback = body && !body.startsWith("[") ? body : site.description;
  const short = Array.from(fallback || "");
  return {title, description:project?.seo_description?.trim() ||
    (short.length > 160 ? short.slice(0,159).join("").trimEnd()+"…" : fallback)};
}

export function buildMeta(origin, site, path, project) {
  const {title,description} = searchCopy(site,project);
  const url = origin + path;
  const image = origin + "/share/" + (project?.slug ? "project-"+project.slug : "site");
  return {
    title:{absolute:title},description,alternates:{canonical:url},
    openGraph:{title,description,url,siteName:site.title,type:"website",
      images:[{url:image,width:1200,height:630,alt:project?.title || site.title}]},
    twitter:{card:"summary_large_image",title,description,images:[image]},
    ...(origin.startsWith("http://localhost") ? { robots:{index:false,follow:false} } : {}),
  };
}
