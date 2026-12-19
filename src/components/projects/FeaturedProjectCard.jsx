import { CoverImage } from "./CoverImage";
import Link from "next/link";
import ProjectMetadata from "./ProjectMetadata";
import styles from "./FeaturedProjectCard.module.css";

export default function FeaturedProjectCard({ project, eager = false, heading: Heading = "h3" }) {
  const { title, releaseYear, slug, description, coverImage, imageAlt } = project;
  const projectUrl = slug ? `/projects/${slug}` : null;

  const artwork = coverImage ?
    <CoverImage eager={eager} src={coverImage} alt={imageAlt || title} crop={project.coverCrop} /> :
    <div className={styles.artwork}><span>{title}</span></div>;

  return (
    <article className={styles.card}>
      <Heading className={styles.title}>
        {projectUrl ? <Link href={projectUrl}>{title}</Link> : title}
        {releaseYear && <span className={styles.year}> ({releaseYear})</span>}
      </Heading>

      {projectUrl ? (
        <Link
          href={projectUrl}
          className={styles.artworkLink}
          aria-label={`View ${title}`}
        >
          {artwork}
        </Link>
      ) : (
        artwork
      )}

      {description && <p className={styles.description}>{description}</p>}

      <ProjectMetadata project={project} />
    </article>
  );
}
