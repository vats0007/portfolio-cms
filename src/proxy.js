import { NextResponse } from "next/server";
import { visitorClient } from "@/lib/supabase/public";

import { createAuthClient, hasAdminSession, verifiedUser } from "@/lib/supabase/server";

async function adminResponse(request) {
  const login = request.nextUrl.pathname === "/admin/login";
  const changes = [];
  const client = createAuthClient(request.cookies, (updates) => {
    for (const update of updates) {
      request.cookies.set(update.name, update.value);
      changes.push(update);
    }
  });

  // Server actions perform their own authorization and manage their own cookies.
  const read = request.method === "GET" || request.method === "HEAD";
  const allowed = read && await (login ? hasAdminSession(client) : verifiedUser(client));
  const shouldRedirect = login ? allowed : !allowed;
  const response = read && shouldRedirect
    ? NextResponse.redirect(new URL(allowed ? "/admin" : "/admin/login", request.url))
    : NextResponse.next({ request: { headers: request.headers } });

  for (const { name, value, options } of changes) response.cookies.set(name, value, options);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

// Check before Next.js streams the page shell and commits a 200 response.
export async function proxy(request) {
  if (request.nextUrl.pathname.startsWith("/admin")) return adminResponse(request);

  const slug = request.nextUrl.pathname.split("/")[2];
  if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    const { data, error } = await visitorClient().from("projects").select("id")
      .eq("slug", slug).eq("status", "published").maybeSingle();
    if (error) return new NextResponse("Portfolio temporarily unavailable", { status: 503 });
    if (data) return NextResponse.next();
  }

  const destination = request.nextUrl.clone();
  destination.pathname = "/project-unavailable";
  return NextResponse.rewrite(destination, { status: 404 });
}

export const config = { matcher: ["/projects/:slug", "/admin/:path*"] };
