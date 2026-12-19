import { placement } from "./case-study.mjs";
import { paragraphs } from "./visuals.mjs";

export const pages = { "/": "Home", "/projects": "Projects", "/about": "About", "/contact": "Contact" };
export const ordered = rows => [...rows].sort((a,b) => a.display_order - b.display_order);
export const visible = rows => ordered(rows.filter(row => row.is_visible));

export function editableSections(rows) {
  return ordered(rows).map(row => ({
    ...row, key: row.id,
    text: row.content.paragraphs?.join("\n\n") ?? row.content.text ?? "",
    media_references: ordered(row.media_references || []).map(ref => ({ ...ref, key: ref.id })),
  }));
}

export function pageFields(rows) {
  if (!Array.isArray(rows) || !rows.length) throw Error("Reload the page before saving.");
  return rows.map((row,i) => {
    const { id, section_type, is_visible } = row;
    const heading = row.heading.trim();
    if (!heading || heading.length > 160) throw Error("Check the heading of section " + (i+1) + ".");
    const result = { id, section_type, is_visible, heading, content: {} };
    const text = row.text.trim();
    if (["about_preview","journey","about_intro"].includes(section_type)) {
      if (!text) throw Error("Add a paragraph to " + heading + ".");
      result.content.paragraphs = text.split(/\n\s*\n/).map(p => p.trim());
    } else if (section_type === "experience") {
      const entries = row.content.entries.map(entry => {
        const { role, studio, dates, summary } = entry;
        if (![role, studio, dates, summary].every(value => value.trim())) throw Error("Complete every experience entry.");
        return { role, studio, dates, summary };
      });
      if (!entries.length) throw Error("Keep at least one experience entry.");
      result.content.entries = entries;
    } else if (["hero","contact_preview","projects_intro","philosophy","exploring","contact_intro","text"].includes(section_type)) {
      if (!text) throw Error("Add body copy to " + heading + ".");
      result.content.text = text;
    }
    if (section_type === "about_intro") {
      const refs = row.media_references ?? [];
      if (refs.length > 1 || refs.some(ref => !ref.media_id || ref.youtube_id ||
          !ref.media?.mime_type?.startsWith("image/"))) throw Error("Choose one image for About.");
      result.media_references = refs.map(placement);
    }
    if (section_type === "text") {
      paragraphs(text);
      const { arrangement, alignment, columns_count, text_width, spacing } = row;
      Object.assign(result,{ arrangement, alignment, columns_count, text_width, spacing,
        media_references: row.media_references.map(placement) });
    }
    return result;
  });
}
