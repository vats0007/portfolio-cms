import { metadataFor } from "@/lib/supabase/metadata";
import LoadingState from "@/components/ui/LoadingState";
import { Suspense } from "react";
import ProjectsListing from "@/components/projects/ProjectsListing";

export function generateMetadata() {
  return metadataFor("/projects", {
  title: "Projects",
  description: "Browse game projects, development roles, contributions and tools.",
  });
}

export default function ProjectsPage() {
  return (
    <main id="main-content" tabIndex={-1}>
      <Suspense fallback={<LoadingState variant="projects">Loading projects…</LoadingState>}><ProjectsListing /></Suspense>
    </main>
  );
}
