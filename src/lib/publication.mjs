import { containsSample, copy, displaySettings } from "./public-content.mjs";
import { visibility } from "../data/visibility.js";
import { pages } from "./page-sections.mjs";

export async function publicationStatus(visitor) {
  const [settings, content] = await Promise.all([
    visitor.from("published_site_settings").select("full_name,designation,seo_description,email,resume_path,social_profiles,skill_categories").maybeSingle(),
    visitor.from("pages").select("slug,page_sections(is_visible,section_type,heading,content)").in("slug",Object.keys(pages)),
  ]);
  const site = settings.data;
  const rows = [{
    title:"Site settings", href:"/admin/settings",
    status:settings.error ? "Unavailable" : site ? "Published" : "Defaults",
    detail:settings.error ? "Could not check the public settings." : !site ?
      "Save & publish in Site Settings to replace the default profile." : [
        site.email ? "Email visible" : "Email hidden",
        site.resume_path ? "Résumé visible" : "Résumé hidden",
        "Profiles: " + site.social_profiles.length,
        site.skill_categories == null ? "Default skills" : "Skill groups: " + site.skill_categories.length,
      ].join(" · "),
  }];
  const settingsIssues = [];
  if (site && !settings.error) {
    if (!copy(site.full_name)) settingsIssues.push("Add your name.");
    if (!copy(site.designation)) settingsIssues.push("Add your professional title.");
    if (!copy(site.seo_description)) settingsIssues.push("Write a search description.");
    if (!site.email && !site.social_profiles.length) settingsIssues.push("No public email or social profile.");
    if (containsSample(site.skill_categories)) settingsIssues.push("Replace sample skills or hide unfinished groups.");
  }
  rows[0].review = settingsIssues.join(" ");
  for (const [slug,title] of Object.entries(pages)) {
    const page = content.data?.find(row => row.slug === slug);
    const enabled = page?.page_sections.some(section => section.is_visible);
    const sections = page?.page_sections.filter(section => section.is_visible);
    const notes = [];
    if (!content.error) {
      if (!page) notes.push("Review the default page and publish your own content.");
      else if (sections.some(row => containsSample([row.heading, row.content]))) notes.push("Starter copy found. Replace it in the editor.");
      if (slug === "/about" && !page) notes.push("Add your biography and experience.");
      if (slug === "/projects" && page && !sections.some(row => row.section_type === "project_grid"))
        notes.push("The project grid is hidden even when projects are published.");
      if (sections?.some(row => row.section_type === "skills") && !settings.error && !displaySettings(site).skills.length)
        notes.push("Add skills in Site Settings to display this section.");
      if (slug === "/" && page && !sections.some(row => row.section_type === "selected_work"))
        notes.push("Selected Work is hidden.");
      if (slug === "/contact" && site && page && (site.email || site.social_profiles.length) &&
          !sections.some(row => (row.section_type === "email" && site.email) ||
            (row.section_type === "profiles" && site.social_profiles.length)))
        notes.push("Contact sections hide all shared contact methods.");
    }
    rows.push({
      ...(slug === "/" && !content.error ? {
        hero: page ? sections.some(row => row.section_type === "hero") : visibility.home.hero,
        selectedWork: page ? sections.some(row => row.section_type === "selected_work") : visibility.home.selectedWork,
      } : {}),
      review:notes.join(" "),
      title, slug, href:"/admin/sections?page=" + encodeURIComponent(slug),
      status:content.error ? "Unavailable" : !page ? "Defaults" : enabled ? "Published" : "All sections hidden",
    });
  }
  return rows;
}

// Match the public homepage's ordering and independent visibility switches.
export function homepageArtwork(home, published) {
  if (!home || home.status === "Unavailable") return "Could not check homepage visibility.";
  const issues = [];
  const featured = published.find(project => project.is_featured);
  if (!published.length) issues.push("Publish a project with a cover and mark it featured.");
  else if (!featured) issues.push("Mark a published project as featured.");
  else if (!featured.cover_path) issues.push("Add a cover to the first featured project or reorder featured projects.");
  if (!home.selectedWork) issues.push("Show Selected Work in Home.");
  if (!home.hero) issues.push("Show the hero in Home.");
  return issues.join(" ") || "The hero uses the first featured project’s cover.";
}

export function projectReviews(projects) {
  return projects.map(project => {
    const missing = [];
    if (!project.cover_path) missing.push("cover artwork");
    if (!project.description?.trim()) missing.push("description");
    if (!project.role?.trim()) missing.push("role");
    if (!project.contributions?.some(item => item.text?.trim())) missing.push("card contributions");
    const starter = [project.title, project.description, project.role, ...(project.contributions ?? []).map(item => item.text)]
      .some(value => containsSample(value) || /^\[(Project Title \d+|Detailed Game Description|Your Job Title|Describe your contributions here\.)\]$/i.test(value?.trim()));
    return {
      id: project.id, title: project.title, published: project.status === "published",
      review: [
        starter && "Replace starter project text.",
        missing.length && "Consider adding " + missing.join(", ") + ".",
      ].filter(Boolean).join(" "),
    };
  }).filter(item => item.review).sort((a,b) => Number(b.published) - Number(a.published));
}
