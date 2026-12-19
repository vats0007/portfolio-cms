import { copy } from "./public-content.mjs";

export function homeSectionHint(row, sources) {
  if (!row.is_visible || !sources) return "";
  switch (row.section_type) {
    case "selected_work":
      if (sources.featured == null) return "Could not check featured projects. Refresh to retry.";
      return sources.featured ? "" : "In Projects, publish a project and mark it as featured.";
    case "about_preview":
      return row.text.split(/\n\s*\n/).some(copy) ? "" : "Replace the starter biography in Body copy below.";
    case "skills":
      return sources.skills ? "" : "In Site Settings, publish a visible skill group with your own skills.";
    case "contact_preview":
      return sources.contact || copy(row.text) ? "" : "Write an introduction below or publish an email or profile in Site Settings.";
    default:
      return "";
  }
}
