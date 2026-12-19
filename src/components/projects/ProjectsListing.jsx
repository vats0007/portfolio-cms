import { copy } from "@/lib/public-content.mjs";
import { publicSections } from "@/lib/supabase/pages";
import CustomSection from "../pages/CustomSection";
import Container from "@/components/layout/Container";
import FeaturedProjectCard from "./FeaturedProjectCard";
import { publicProjects } from "@/lib/supabase/portfolio";
import { visibility } from "@/data/visibility";
import styles from "./ProjectsListing.module.css";

export default async function ProjectsListing() {
  const [rows, projects] = await Promise.all([publicSections("/projects"), publicProjects()]);
  const { introduction, grid } = visibility.projects;
  const sections = rows ?? [
    ...(introduction ? [{ section_type:"projects_intro", heading:"Projects.", content:{ text:"" } }] : []),
    ...(grid ? [{ section_type:"project_grid",heading:"Projects" }] : []),
  ];
  const intro = sections.some(r => r.section_type === "projects_intro");
  return <section className={styles.section}>
    <Container>
      {!intro && <h1 className={styles.title}>Projects.</h1>}
      {sections.map(row => {
        if (row.section_type === "text") return <CustomSection key={row.id} row={row} />;
        if (row.section_type === "projects_intro") return <header key="intro" className={styles.header}>
          <p className={styles.label}>Archive / Curated Work</p>
          <h1 className={styles.title}>{row.heading}</h1>
          {copy(row.content.text) && <p className={styles.description}>{copy(row.content.text)}</p>}
        </header>;
        if (row.section_type === "project_grid") return <section key="grid" aria-label={row.heading}>
          {row.heading !== "Projects" && <h2>{row.heading}</h2>}
          {!projects.length ? <p>No published projects yet.</p> : <div className={styles.grid}>
            {projects.map((project, index) => <FeaturedProjectCard heading={row.heading === "Projects" ? "h2" : "h3"} eager={index === 0} key={project.id} project={project} />)}
          </div>}
        </section>;
      })}
    </Container>
  </section>;
}
