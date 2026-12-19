import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

// Use the caller's verified session. Deny access on missing or unexpected results.
export async function isAdmin(client) {
  const { data, error } = await client.rpc("is_portfolio_admin");
  return !error && data === true;
}

// Only server code accesses the session. Never share a client between requests.
export function createAuthClient(store, setAll) {
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
      },
      cookies: {
        getAll: () => store.getAll(),
        // During rendering the proxy owns refresh writes.
        setAll: setAll ?? (() => {}),
      },
    }
  );
}

export async function actionClient() {
  const store = await cookies();
  return createAuthClient(store, (changes) => {
    for (const { name, value, options } of changes) store.set(name, value, options);
  });
}

export async function verifiedUser(client) {
  const { data, error } = await client.auth.getUser();
  return !error && !!data.user;
}

export async function hasAdminSession(client) {
  return await verifiedUser(client) && isAdmin(client);
}

// React cache deduplicates the layout and page checks within this render only.
export const requireAdmin = cache(async () => {
  // Supabase checks session expiry against the clock. Wait for a real request.
  await io();
  const client = createAuthClient(await cookies());
  // Proxy verifies the user on navigation. The RPC independently validates
  // the caller's JWT and current admin membership before any private render.
  if (!(await isAdmin(client))) redirect("/admin/login");
  return client;
});
