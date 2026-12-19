export const formats = {
  "image/png": ["portfolio-images", 10, "png"],
  "image/jpeg": ["portfolio-images", 10, "jpg"],
  "image/webp": ["portfolio-images", 10, "webp"],
  "image/gif": ["portfolio-motion", 25, "gif"],
  "video/mp4": ["portfolio-motion", 25, "mp4"],
  "application/pdf": ["portfolio-documents", 5, "pdf"],
};

export function problem(type, size) {
  if (!Object.hasOwn(formats, type)) return "Unsupported file type.";
  const limit = formats[type][1];
  if (!Number.isSafeInteger(size) || size <= 0) return "Empty or missing file.";
  if (size > limit * 1048576) return `File exceeds the ${limit} MB limit.`;
}

export function filename(item) {
  return item.storage_path.split("/").at(-1);
}

export function usage(item) {
  return [
    ...(item.project_shares ?? []).map(p => p.title + " · Sharing image"),
    ...(item.site_shares ?? []).map(() => "Site sharing image"),
    ...item.projects.map(p => p.title + " · Cover"),
    ...item.site_settings.map(() => "Site résumé"),
    ...item.media_references.map(r => {
      const section = r.project_sections || r.page_sections;
      return [section?.projects?.title || section?.pages?.title, section?.heading || "Section", r.step_id].filter(Boolean).join(" · ");
    }),
  ];
}
