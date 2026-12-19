import { homepageArtwork, projectReviews, publicationStatus } from "@/lib/publication.mjs";
import { visitorClient } from "@/lib/supabase/public";
import { requireAdmin } from "@/lib/supabase/server";
import Link from "next/link";
import { projectRows } from "@/lib/supabase/projects";
import workspace from "@/components/admin/Workspace.module.css";
import styles from "@/components/admin/Overview.module.css";

// Wait for server-side authorization before showing this page.
export const instant = false;

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const client = await requireAdmin();
  const visitor = visitorClient();
  const status = Promise.all([
    publicationStatus(visitor),
    visitor.from("media").select("id",{count:"exact",head:true}).like("mime_type","image/%").eq("alt_text",""),
  ]);
  let projects;
  try {
    projects = await projectRows(client, "id,title,status,display_order,updated_at,is_featured,cover_path,description,role,contributions");
  } catch {
    return <p role="alert">Dashboard unavailable. <Link href="/admin/projects">Open projects</Link></p>;
  }
  const recent = [...projects].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 5);
  const publishedProjects = projects.filter(p => p.status === "published");
  const [rows, missingAlt] = await status;
  const reviews = projectReviews(projects);
  const home = rows.find(row => row.slug === "/");
  const metrics = [
    ["Total Projects", projects.length, "All projects in the portfolio."],
    ["Published Projects", publishedProjects.length, "Published in Supabase."],
    ["Draft Projects", projects.filter(({ status }) => status === "draft").length,
      "Hidden from the public site."],
  ];

  return (
    <div className={styles.overview}>
      <header className={`${workspace.heading} ${styles.row}`}>
        <div>
          <p className={workspace.label}>Dashboard</p>
          <h1>Overview</h1>
        </div>
        <div className={styles.action}>
          <Link href="/admin/projects?edit=new">＋ Create Project</Link>
        </div>
      </header>

      <section aria-label="Portfolio metrics">
        <dl className={styles.metrics}>
          {metrics.map(([label, count, description]) => (
            <div key={label} className={styles.card}>
              <dt className={workspace.label}>{label}</dt>
              <dd>{count}</dd>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={styles.panel} aria-labelledby="updates">
        <div className={styles.row}>
          <h2 id="updates">Recent Updates</h2>
          <Link href="/admin/projects">View all projects</Link>
        </div>
        <p className={styles.note}>
          {recent.length ? "Most recently edited projects, including drafts." : "No projects yet."}
        </p>
        {recent.length > 0 && (
          <ul aria-label="Recent projects">
            {recent.map(({ id, title, status, display_order }) => (
              <li key={id} className={styles.row}>
                <div className={styles.project}>
                  <span aria-hidden="true">{String(display_order).padStart(2, "0")}</span>
                  <h3>{title}</h3>
                </div>
                <div className={styles.links}>
                  <span>{status === "published" ? "Published" : "Draft"}</span>
                  <Link href={`/admin/projects?edit=${id}`} aria-label={`Edit ${title}`}>Edit ↗</Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className={styles.panel} aria-labelledby="readiness">
        <h2 id="readiness">Project card review</h2>
        <p className={styles.note}>Check the cover, description, role and contributions. Descriptions are required to publish. The other suggestions are optional.</p>
        {!projects.length ? <Link href="/admin/projects?edit=new">Create your first project</Link> :
          !reviews.length ? <p>All project cards have the suggested details.</p> :
          <ul>{reviews.map(item => (
            <li className={styles.row} key={item.id}>
              <div>
                <h3>{item.title}</h3>
                <p className={styles.review}>{item.review}</p>
              </div>
              <div className={styles.links}>
                <span>{item.published ? "Published" : "Draft"}</span>
                <Link href={`/admin/projects/preview/${item.id}`} aria-label={`Preview ${item.title}`}>Preview</Link>
                <Link href={`/admin/projects?edit=${item.id}`} aria-label={`Edit card for ${item.title}`}>Edit ↗</Link>
              </div>
            </li>
          ))}</ul>}
      </section>
      <section className={styles.panel} aria-labelledby="publication">
        <h2 id="publication">Public site status</h2>
        <p className={styles.note}>Defaults remain live until you publish in each editor. Page sections can also hide individual items.</p>
        <ul>
          <li className={styles.row}>
            <div>
              <h3>Homepage artwork</h3>
              <p className={styles.detail}>{homepageArtwork(home, publishedProjects)}</p>
            </div>
            <div className={styles.links}>
              <Link href={home.href}>Edit Home</Link>
              <Link href="/admin/projects">Manage projects</Link>
            </div>
          </li>
          <li className={styles.row}>
            <div>
              <h3>Image descriptions</h3>
              <p className={styles.detail}>{missingAlt.error || missingAlt.count == null ?
                "Could not check public image descriptions." :
                missingAlt.count + " public images without library alt text. Check individual placements before adding descriptions."}</p>
            </div>
            <Link href="/admin/media">Review images</Link>
          </li>
          {rows.map(item => (
            <li key={item.href} className={styles.row}>
              <div>
                <h3>{item.title}</h3>
                {item.review && <p className={styles.review}>{item.review}</p>}
                {item.detail && <p className={styles.detail}>{item.detail}</p>}
              </div>
              <div className={styles.links}>
                <span data-state={item.status}>{item.status}</span>
                {item.slug && <Link href={item.slug} aria-label={"View " + item.title}>View</Link>}
                <Link href={item.href} aria-label={"Edit " + item.title}>Edit ↗</Link>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
