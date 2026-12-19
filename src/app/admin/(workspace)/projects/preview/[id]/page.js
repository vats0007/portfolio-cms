import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/supabase/server";
import { readDetail } from "@/lib/supabase/portfolio";
import { projectView, sectionsView } from "@/lib/case-study.mjs";
import ProjectIntro from "@/components/projects/ProjectIntro";
import ProjectSections from "@/components/projects/ProjectSections";
import styles from "@/components/projects/ProjectDetail.module.css";

export const instant = false;
export const metadata = { title: "Private project preview" };

export default async function Preview({ params }) {
  const client = await requireAdmin();
  const { id } = await params;
  const { data, error } = await readDetail(client, "id", id);
  if (error || !data) notFound();
  const { count } = await client.from("projects").select("id", { count: "exact", head: true })
    .eq("status", "published").lt("display_order", data.display_order);
  return <>
    <p>Private preview · Saved {data.status} · <Link href={"/admin/projects?edit=" + id}>Edit project</Link></p>
    <article className={styles.article}>
      <ProjectIntro project={projectView(data, true)} number={(count || 0) + 1} />
      <ProjectSections sections={sectionsView(data, true)} />
    </article>
  </>;
}
