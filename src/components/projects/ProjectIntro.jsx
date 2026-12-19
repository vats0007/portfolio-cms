import ProjectMedia from "./ProjectMedia";
import styles from "./ProjectDetail.module.css";

export default function ProjectIntro({ project, number }) {
  const facts = [
    ["Role", project.role],
    ["Engine", project.engine],
    ["Technologies", project.tools?.join(", ")],
    ["Studio", project.studio],
    ["Platforms", project.platforms?.join(", ")],
    ["Duration & Team", [project.duration, project.teamSize].filter(Boolean).join(" · ")],
    ["Release year", project.releaseYear],
    ["Category", project.category],
  ].filter(([, value]) => value);

  return (
    <header className={styles.intro}>
      <p className={styles.label}>Case study · {String(number).padStart(2, "0")}</p>
      <h1>{project.title}</h1>
      <div className={styles.split}>
        <ProjectMedia eager media={{
          src: project.coverImage, crop: project.coverCrop,
          alt: project.imageAlt || project.title,
          placeholder: project.title,
        }} />
        <div>
          {project.description && <p className={styles.lead}>{project.description}</p>}
          {facts.length > 0 && (
            <dl className={styles.facts}>
              {facts.map(([label, value]) => (
                <div key={label}>
                  <dt className={styles.label}>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </header>
  );
}
