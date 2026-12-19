import { hasContent, renderLink, renderRichText } from "./projectText";
import styles from "./ProjectMetadata.module.css";

function MetadataRow({ label, children }) {
  return (
    <div className={styles.row}>
      <dt className={styles.label}>{label}:</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  );
}

export default function ProjectMetadata({ project, showPortfolioLink = true }) {
  const portfolioUrl = project.slug
    ? `/projects/${project.slug}`
    : project.portfolioUrl;
  const platforms = (project.platforms ?? []).filter(hasContent).join(" | ");
  const tools = [project.engine, ...(project.tools ?? [])]
    .filter(hasContent)
    .join(", ");

  const rows = [
    ["Link", showPortfolioLink ? renderLink(portfolioUrl, "Portfolio Page ↗") : null],
    ["Job Title", project.role],
    ["Contributions", renderRichText(project.contributions)],
    ["Studio", project.studio],
    ["Platforms", platforms],
    ["Critical Reception", renderRichText(project.criticalReception)],
    ["Engine and Tools", tools],
    ["Team Size", project.teamSize],
    ["Development Duration", project.duration],
    ["Results", project.results],
    [
      "Development Process",
      renderLink(project.developmentProcessUrl, "View process →"),
    ],
  ].filter(([, value]) => hasContent(value));

  if (rows.length === 0) return null;

  return (
    <dl className={styles.metadata}>
      {rows.map(([label, value]) => (
        <MetadataRow key={label} label={label}>
          {value}
        </MetadataRow>
      ))}
    </dl>
  );
}
