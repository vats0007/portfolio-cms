import Link from "next/link";
import Container from "@/components/layout/Container";
import styles from "@/components/projects/ProjectsListing.module.css";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1}>
      <Container>
        <div className={styles.header}>
          <p className={styles.label}>404</p>
          <h1 className={styles.title}>Page unavailable</h1>
          <p className={styles.description}>This page may have moved or is no longer published.</p>
          <Link href="/projects">Browse projects →</Link>
        </div>
      </Container>
    </main>
  );
}
