import { metadataFor } from "@/lib/supabase/metadata";
import StructuredData from "@/components/ui/StructuredData";
import LoadingState from "@/components/ui/LoadingState";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Container from "@/components/layout/Container";
import ProjectNavigation from "@/components/projects/ProjectNavigation";
import ProjectIntro from "@/components/projects/ProjectIntro";
import ProjectSections from "@/components/projects/ProjectSections";
import { visibility } from "@/data/visibility";
import styles from "@/components/projects/ProjectDetail.module.css";
import { publicProjects, publishedDetail } from "@/lib/supabase/portfolio";
import { projectView, sectionsView } from "@/lib/case-study.mjs";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const project = await publishedDetail(slug);
  if (!project) return { title: "Project unavailable", robots: { index: false } };

  return metadataFor("/projects/"+slug,project);
}

async function ProjectDetails({ params }) {
  const { slug } = await params;
  const [row, published] = await Promise.all([publishedDetail(slug), publicProjects(true)]);
  const index = published.findIndex((project) => project.slug === slug);
  if (!row || index === -1) notFound();

  const project = projectView(row);
  const show = { ...visibility.project, ...project.visibility };
  return (
    <>
      <StructuredData project={row} />
      {show.navigation && <ProjectNavigation projects={published} current={project} />}
      <Container>
        <article className={styles.article}>
          {show.introduction ? (
            <ProjectIntro project={project} number={index + 1} />
          ) : (
            <header className={styles.intro}><h1>{project.title}</h1></header>
          )}
          {show.sections && <ProjectSections sections={sectionsView(row)} />}
        </article>
      </Container>
    </>
  );
}

export default function ProjectPage({ params }) {
  return (
    <main id="main-content" tabIndex={-1}>
      <Suspense fallback={<LoadingState variant="detail">Loading project…</LoadingState>}>
        <ProjectDetails params={params} />
      </Suspense>
    </main>
  );
}
