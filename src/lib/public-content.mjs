import { about } from "../data/about.js";
import { skillCategories } from "../data/skills.js";
import { contact } from "../data/contact.js";

// Only suppress exact starter values. Leave the original editor data intact.
const samples = new Set([
  "[Your Name]", "[Your Professional Introduction]", "[Your Projects Introduction]",
  "[Your availability and collaboration introduction]",
  "[Your professional biography and experience in game development.]",
  "[Your development philosophy and technical interests.]",
  contact.intro.description, ...about.intro.biography, ...about.journey.paragraphs,
  about.philosophy.text, about.exploring.text,
  ...about.experience.entries.flatMap(({role,studio,dates,summary}) => [role,studio,dates,summary]),
  ...skillCategories.flatMap(group => group.skills),
]);
export function copy(value) {
  return typeof value === "string" && !samples.has(value.trim()) ? value.trim() : "";
}

export function containsSample(value) {
  if (typeof value === "string") return samples.has(value.trim());
  return !!value && typeof value === "object" && Object.values(value).some(containsSample);
}

export function displaySettings(data) {
  return {
    name:copy(data?.full_name) || "Portfolio",
    designation:copy(data?.designation) || "Game Developer",
    title:copy(data?.site_title) || "Game Developer Portfolio",
    description:copy(data?.seo_description) || "Explore game projects and development experience.",
    shareImage:data?.share_image_id ?? null,
    footer:data?.footer_text ?? "",
    email:data?.email || null,
    profiles:data?.social_profiles ?? [],
    resume:data?.resume_path ? "/resume" : null,
    skills:(data?.skill_categories ?? []).map((group,id) => ({
      id, title:group.title, skills:group.skills.map(copy).filter(Boolean),
    })).filter(group => group.skills.length),
  };
}

export function aboutContent(row) {
  const content = { ...row.content };
  if (row.section_type === "text") return row;
  if (content.text) content.text = copy(content.text);
  if (content.paragraphs || content.biography)
    content.paragraphs = (content.paragraphs ?? content.biography).map(copy).filter(Boolean);
  if (content.entries) content.entries = content.entries.filter(item => item.visible !== false)
    .map(item => ({...item,role:copy(item.role),studio:copy(item.studio),dates:copy(item.dates),summary:copy(item.summary)}))
    .filter(item => item.role || item.studio || item.summary);
  return {...row,content};
}
