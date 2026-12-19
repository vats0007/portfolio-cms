import { editText, paragraphs, validCrop } from "./visuals.mjs";

export const templates = [
  ["overview", "Overview", "work"],
  ["contributions", "My Contributions", "work"],
  ["development-process", "Development Process"],
  ["technical", "Technical Breakdown", "engineering"],
  ["challenges", "Challenges & Solutions", "engineering"],
  ["gallery", "Gallery"],
  ["results", "Results & Achievements", "outcome"],
  ["links", "External Links", "outcome"],
  ["custom", "Custom Section"],
];

export function sectionTemplate([section_type, heading, pair_key]) {
  return {
    section_type, heading, pair_key: pair_key || null,
    layout: pair_key ? "split" : section_type === "gallery" ? "gallery" : "full",
    content: {}, is_visible: true, media_references: [],
  };
}

function source(id, preview) {
  return id ? (preview ? "/api/admin/media?id=" : "/api/artwork/") + id : null;
}

export function projectView(row, preview = false) {
  return {
    id: row.id, slug: row.slug, title: row.title, description: row.description,
    category: row.category, role: row.role, studio: row.studio, engine: row.engine,
    tools: row.tools, platforms: row.platforms, contributions: row.contributions,
    duration: row.duration, results: row.results, releaseYear: row.release_year,
    teamSize: row.team_size, criticalReception: row.critical_reception,
    externalLinks: row.external_links, developmentProcessUrl: row.development_process_url,
    featured: row.is_featured, displayOrder: row.display_order, status: row.status,
    coverCrop: row.cover_crop, coverImage: source(row.media?.id, preview), imageAlt: row.image_alt || row.media?.alt_text,
  };
}

const byOrder = (a, b) => a.display_order - b.display_order;

export function mediaView(ref, preview = false) {
  const file = ref.media;
  return {
    id: ref.key || ref.id, src: source(ref.media_id || file?.id, preview), layout: ref.layout,
    type: ref.youtube_id ? "youtube" : file?.mime_type === "video/mp4" ? "video" : "image",
    youtubeId: ref.youtube_id, start: ref.start_seconds || 0, crop: ref.crop,
    alt: ref.alt_text ?? file?.alt_text, caption: ref.caption,
  };
}

export function sectionsView(row, preview = false) {
  return row.project_sections.filter(section => section.is_visible).sort(byOrder).map(section => {
    const { id, section_type, heading, layout, pair_key, content } = section;
    const media = [], steps = new Map();
    const visible = section.media_references.filter(ref => ref.is_visible && (ref.media || ref.youtube_id)).sort(byOrder);
    for (const ref of visible) {
      if (ref.block_position) continue;
      const asset = mediaView(ref, preview);
      if (ref.step_id) steps.set(ref.step_id, asset);
      else media.push(asset);
    }
    const blocks = (section.project_blocks || []).filter(b => b.is_visible).sort((a,b) => a.position_no-b.position_no)
      .map(b => ({ ...b, media: visible.filter(r => r.block_position === b.position_no).map(r => mediaView(r, preview)) }))
      .filter(b => b.heading || b.paragraphs.length || b.media.length);
    const result = {
      id, heading, pair: layout === "split" ? pair_key : null, ...content, media, blocks,
      steps: content.steps?.map(step => ({ ...step, media: steps.get(step.id) })),
    };
    if (section_type === "contributions") result.body ??= row.contributions;
    if (section_type === "results") {
      result.body ??= row.results;
      result.paragraphs = [...(content.paragraphs || []), row.critical_reception];
    }
    if (section_type === "links") result.links = [...row.external_links, ...(content.links || [])];
    return result;
  });
}

// Editor-only keys keep open sections stable while the user changes their order.
export function initialSections(rows) {
  const defaults = templates.slice(0, 8).map(sectionTemplate);
  return (rows?.length ? [...rows].sort(byOrder) : defaults).map((row, i) => ({
    ...row, key: row.id || "template-" + i,
    media_references: row.media_references.filter(r => !r.block_position).sort(byOrder).map(ref => ({ ...ref, key: ref.id })),
    blocks: [...(row.project_blocks || [])].sort((a,b) => a.position_no-b.position_no).map(b => ({
      ...b, key: "block-" + b.position_no, text: editText(b.paragraphs),
      media_references: row.media_references.filter(r => r.block_position === b.position_no)
        .sort(byOrder).map(ref => ({ ...ref, key: ref.id })),
    })) ,
  }));
}

export function sectionFields(rows) {
  if (!Array.isArray(rows)) throw Error("The case study is missing. Reload before saving.");
  return rows.map(row => {
    const { id, section_type, heading, layout, pair_key, is_visible } = row;
    if (!heading.trim()) throw Error("Every section needs a heading.");
    const content = { ...row.content };
    if (typeof content.body === "string" && !content.body.trim()) delete content.body;
    for (const name of ["items", "steps"]) {
      if (!content[name]) continue;
      content[name] = content[name].map(block => {
        const item = { id: block.id };
        if (block.title?.trim()) item.title = block.title.trim();
        if (Array.isArray(block.body) || block.body?.trim()) item.body = block.body;
        if (!item.title && !item.body) throw Error("Add text or a title to each block in " + heading + ".");
        return item;
      });
    }
    const blocks = (row.blocks || []).map(block => ({
      heading: block.heading.trim(), paragraphs: paragraphs(block.text), arrangement: block.arrangement,
      text_width: block.text_width, alignment: block.alignment, columns_count: block.columns_count,
      spacing: block.spacing, is_visible: block.is_visible, media_references: block.media_references.map(placement),
    }));
    return { id, section_type, heading: heading.trim(), layout, blocks,
      pair_key: layout === "split" ? pair_key : null, is_visible, content, media_references: row.media_references.map(placement) };
  });
}

export function placement(ref) {
  if (ref.crop && !validCrop(ref.crop)) throw Error("Adjust the artwork crop before saving.");
  if (ref.youtube_id && (!/^[a-zA-Z0-9_-]{11}$/.test(ref.youtube_id) || ref.media_id || ref.crop ||
      !Number.isInteger(ref.start_seconds) || ref.start_seconds < 0 || ref.start_seconds > 604800))
    throw Error("Check the YouTube link and start time.");
  return {
    step_id: ref.step_id || null, layout: ref.layout,
    ...(ref.youtube_id ? { youtube_id: ref.youtube_id, start_seconds: ref.start_seconds } :
      { media_id: ref.media_id, ...(ref.crop ? { crop: ref.crop } : {}) }),
    caption: ref.caption?.trim() || null, alt_text: ref.alt_text?.trim() || null, is_visible: ref.is_visible,
  };
}
