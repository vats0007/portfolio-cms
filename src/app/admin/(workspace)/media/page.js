import LoadingState from "@/components/ui/LoadingState";
import { requireAdmin } from "@/lib/supabase/server";
import { mediaList } from "@/lib/admin-media.mjs";
import MediaLibrary from "@/components/admin/MediaLibrary";
import { Suspense } from "react";

export const instant = false;
export const metadata = { title: "Media Library" };

async function Files() {
  const client = await requireAdmin();
  const initial = await mediaList(client,new URLSearchParams("page=0")).catch(() => null);
  return <MediaLibrary initial={initial} />;
}

export default function MediaLibraryPage() {
  return <Suspense fallback={<LoadingState variant="gallery">Loading media library…</LoadingState>}><Files /></Suspense>;
}
