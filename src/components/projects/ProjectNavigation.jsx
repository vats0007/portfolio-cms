import Link from "next/link";
import Container from "@/components/layout/Container";
import ProjectDropdown from "./ProjectDropdown";
import styles from "./ProjectNavigation.module.css";

export default function ProjectNavigation({ projects, current }) {
  return (
    <nav className={styles.navigation} aria-label="Project index">
      <Container>
        <ul className={styles.list}>
          {projects.map(({ id, title, slug }) => (
            <li key={id}>
              <Link
                href={`/projects/${slug}`}
                aria-current={slug === current.slug ? "page" : undefined}
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>
        <ProjectDropdown title={current.title}>
          {projects.map(({ id, title, slug, engine }) => (
            <Link
              key={id}
              href={`/projects/${slug}`}
              aria-current={slug === current.slug ? "page" : undefined}
            >
              {title}
              {slug === current.slug ? (
                <span aria-hidden="true">✓</span>
              ) : (
                engine && <small>{engine}</small>
              )}
            </Link>
          ))}
        </ProjectDropdown>
      </Container>
    </nav>
  );
}
