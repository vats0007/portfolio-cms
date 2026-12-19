import { shareImageId } from "./seo.mjs";
export function settingsFields(input) {
  function text(value, label, max, required = true) {
    const result = typeof value === "string" ? value.trim() : "";
    if ((required && !result) || result.length > max) throw Error(`Check ${label} (up to ${max} characters).`);
    return result;
  }
  const email = text(input.email, "email", 254, input.email_visible === true);
  if (email && !/^[^@\s?#%]+@[^@\s?#%]+\.[^@\s?#%]+$/.test(email)) throw Error("Enter a valid email address.");
  const resume = text(input.resume_path, "résumé selection", 512, input.resume_visible === true);
  if (resume && !/^[\w-]+(?:\/[\w-]+)*\.pdf$/.test(resume)) throw Error("Select a PDF from the library.");

  const profiles = input.social_profiles.map((profile,i) => {
    const name = text(profile.name, "profile " + (i+1), 80);
    const visible = profile.visible !== false;
    const url = text(profile.url, name + " URL", 2048, visible && input.profiles_visible === true);
    if (url && (!/^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+([/?#][^\s\\]*)?$/.test(url) || !URL.canParse(url))) {
      throw Error("Use an HTTPS URL for " + name + ".");
    }
    return { name, url:url || null, visible, showInMenu:profile.showInMenu !== false };
  });
  const groups = input.skill_categories.map((group,i) => {
    const title = text(group.title, "skill group " + (i+1), 100);
    const skills = group.skills.map(skill => text(skill, title + " skill", 120, false)).filter(Boolean);
    if (!skills.length) throw Error("Add a skill to " + title + " or remove the group.");
    return { title, skills, visible:group.visible !== false };
  });
  return {
    share_image_id:shareImageId(input.share_image_id),
    full_name:text(input.full_name,"your name",120), designation:text(input.designation,"designation",160),
    email:email || null, email_visible:input.email_visible === true,
    social_profiles:profiles, profiles_visible:input.profiles_visible === true,
    resume_path:resume || null, resume_visible:input.resume_visible === true,
    skill_categories:groups, site_title:text(input.site_title,"site title",160),
    seo_description:text(input.seo_description,"SEO description",500),
    footer_text:text(input.footer_text,"footer text",500,false), is_published:true,
  };
}
