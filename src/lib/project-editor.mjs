import { shareImageId } from "./seo.mjs";
import { validCrop } from "./visuals.mjs";
export const details = {
  category: ["Category", 120], role: ["Role", 160], studio: ["Studio", 160],
  engine: ["Engine", 120], team_size: ["Team size", 120], duration: ["Duration", 120],
};

export function slugify(title) {
  return title.normalize("NFKD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").slice(0, 120).replace(/^-|-$/g, "");
}

export function projectFields(form) {
  const read = key => String(form.get(key) ?? "").trim();
  const title = read("title"), slug = read("slug"), description = read("description");
  const status = read("status"), display_order = Number(read("display_order"));
  const release_year = read("release_year") ? Number(read("release_year")) : null;
  if (!title || title.length > 160) throw Error("Enter a title up to 160 characters.");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 120) throw Error("Use lowercase letters, numbers and single hyphens in the slug.");
  if (!["draft", "published"].includes(status)) throw Error("Choose a publishing status.");
  if (status === "published" && !description) throw Error("Add a description before publishing.");
  if (!Number.isInteger(display_order) || display_order < 1 || display_order > 2147483647) throw Error("Enter a positive display order.");
  if (release_year !== null && (!Number.isInteger(release_year) || release_year < 1900 || release_year > 9999)) throw Error("Enter a year from 1900 to 9999.");
  const seo_title = read("seo_title") || null;
  const seo_description = read("seo_description") || null;
  if (seo_title?.length > 160 || seo_description?.length > 500) throw Error("Shorten the search title or description.");
  const values = { seo_title, seo_description, share_image_id:shareImageId(read("share_image_id")), title, slug, description, status, display_order, release_year,
    is_featured: form.has("is_featured"), cover_path: read("cover_path") || null,
    image_alt: read("image_alt") || null, results: read("results") || null };
  values.cover_crop = values.cover_path ? JSON.parse(read("cover_crop") || "null") : null;
  if (!validCrop(values.cover_crop)) throw Error("Invalid cover framing.");
  for (const key of Object.keys(details)) values[key] = read(key) || null;
  for (const key of ["tools", "platforms"]) {
    values[key] = read(key).split("\n").map(v => v.trim()).filter(Boolean);
    if (values[key].length > 64 || values[key].some(v => v.length > 120)) throw Error("Use up to 64 entries of 120 characters each.");
  }
  const url = value => {
    if (!/^https:\/\/[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#][^\s\\]*)?$/.test(value) ||
        !value.startsWith("https://") || !URL.canParse(value) || value.length > 2048)
      throw Error("Use a complete HTTPS link with a domain name.");
    return value;
  };
  values.development_process_url = read("development_process_url") ? url(read("development_process_url")) : null;
  for (const key of ["contributions", "critical_reception", "external_links"]) {
    const links = form.getAll(key + "_url");
    const ids = form.getAll(key + "_id");
    values[key] = form.getAll(key + "_text").flatMap((text, i) => {
      const href = String(links[i] || "").trim();
      if (!text.trim() && !href) return [];
      if (!text.trim()) throw Error("Add a label to each link.");
      const id = ids[i] || crypto.randomUUID();
      if (key === "external_links") return [{ id, label: text.trim(), url: url(href) }];
      return [href ? { type: "link", id, text, url: url(href) } : { type: "text", text }];
    });
  }
  return values;
}
