import Link from "next/link";
import Container from "@/components/layout/Container";
import FeaturedProjectCard from "@/components/projects/FeaturedProjectCard";
import styles from "./SelectedProjects.module.css";

export default function SelectedProjects({ featuredProjects, row }) {
  return (
    <section id="selected-work" className={styles.section}>
      <Container>
        <div className={styles.header}>
          <div>
            <p className={styles.label}>Selected Work</p>
            <h2 className={styles.title}>{row?.heading ?? "Selected Work"}</h2>
          </div>

          <Link href="/projects" className={styles.link}>
            View All Projects <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className={styles.grid}>
          {featuredProjects.map((project) => (
            <FeaturedProjectCard key={project.id} project={project} />
          ))}
        </div>
      </Container>
    </section>
  );
}
