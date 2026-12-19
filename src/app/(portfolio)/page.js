import EmptySection from "@/components/home/EmptySection";
import { metadataFor } from "@/lib/supabase/metadata";
import StructuredData from "@/components/ui/StructuredData";
import LoadingState from "@/components/ui/LoadingState";
import { publicSettings } from "@/lib/supabase/settings";
import Hero from "@/components/home/Hero";
import SelectedProjects from "@/components/home/SelectedProjects";
import AboutPreview from "@/components/home/AboutPreview";
import Skills from "@/components/home/Skills";
import ContactPreview from "@/components/home/ContactPreview";
import Container from "@/components/layout/Container";
import CustomSection from "@/components/pages/CustomSection";
import { publicSections } from "@/lib/supabase/pages";
import { Suspense } from "react";
import { publicProjects } from "@/lib/supabase/portfolio";
import { visibility } from "@/data/visibility";

export function generateMetadata() { return metadataFor("/"); }

export default function Home() {
  return <Suspense fallback={<LoadingState variant="hero">Loading portfolio…</LoadingState>}><Portfolio /></Suspense>;
}

async function Portfolio() {
  const [rows, projects, site] = await Promise.all([publicSections("/"), publicProjects(false, true), publicSettings()]);
  const featured = projects.filter(project => project.featured);
  const { home } = visibility;
  const sections = rows ?? [
    home.hero && "hero", home.selectedWork && "selected_work", home.about && "about_preview",
    home.skills && "skills", home.contact && "contact_preview",
  ].filter(Boolean).map(section_type => ({ section_type, id:section_type }));
  const showWork = sections.some(r => r.section_type === "selected_work") && featured.length > 0;
  return <main id="main-content" tabIndex={-1}>
    <StructuredData />
    {!sections.some(r => r.section_type === "hero") && <Container><h1>{site.title}</h1></Container>}
    {sections.map(section => {
      const row = rows ? section : undefined;
      const key = section.id;
      switch (section.section_type) {
        case "hero": return <Hero designation={site.designation} key={key} row={row} project={showWork ? featured[0] : null} showWork={showWork} />;
        case "selected_work": return showWork
          ? <SelectedProjects key={key} row={row} featuredProjects={featured} />
          : <EmptySection key={key} row={row}>No projects are featured yet.</EmptySection>;
        case "about_preview": return <AboutPreview key={key} row={row} />;
        case "skills": return site.skills.length
          ? <Skills skillCategories={site.skills} key={key} row={row} />
          : <EmptySection key={key} row={row}>Skills and tools will appear here.</EmptySection>;
        case "contact_preview": return <ContactPreview site={site} key={key} row={row} />;
        case "text": return <Container key={key}><CustomSection row={section} /></Container>;
      }
    })}
  </main>;
}
