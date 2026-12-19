import { copy } from "@/lib/public-content.mjs";
import { CoverImage } from "@/components/projects/CoverImage";
import Link from "next/link";
import Container from "@/components/layout/Container";
import styles from "./Hero.module.css";

export default function Hero({ showWork, project, row, designation }) {
  const introduction = copy(row?.content.text);
  const custom = row?.heading && row.heading !== "Game Developer";
  return (
    <section className={styles.hero}>
      <Container className={styles.inner} data-artwork={!!project?.coverImage}>
        <div className={styles.content}>
          <p className={styles.label}>{custom ? designation : "Game Developer / Portfolio"}</p>
          <h1 className={styles.title}>{custom ? row.heading : designation}</h1>
          {introduction && <p className={styles.description}>{introduction}</p>}

          <Link href={showWork ? "#selected-work" : "/projects"} className={styles.cta}>
            View Projects <span aria-hidden="true">→</span>
          </Link>
        </div>

        {project?.coverImage && <figure className={styles.figure}>
          <CoverImage eager src={project.coverImage} crop={project.coverCrop} alt={project.imageAlt || project.title} />
          <figcaption className={styles.caption}>
            <span>
              <span className={styles.featuredLabel}>Featured: </span>
              <Link href={"/projects/" + project.slug}>{project.title}</Link>{project.engine && " (" + project.engine + ")"}
            </span>
            <span className={styles.year}>{project.releaseYear}</span>
          </figcaption>
        </figure>}
      </Container>
    </section>
  );
}
