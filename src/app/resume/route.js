import { visitorClient } from "@/lib/supabase/public";

const headers = { "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff" };

export async function GET() {
  const client = visitorClient();
  const { data, error } = await client.from("published_site_settings").select("resume_path").maybeSingle();
  if (error || !data?.resume_path) return new Response(null,{ status:error ? 503 : 404, headers });
  const file = await client.storage.from("portfolio-documents").download(data.resume_path,
    { cacheNonce:crypto.randomUUID() }, { cache:"no-store" });
  if (file.error) return new Response(null,{ status:404, headers });
  return new Response(file.data,{ headers:{ ...headers, "Content-Type":"application/pdf",
    "Content-Disposition":'inline; filename="resume.pdf"' } });
}
