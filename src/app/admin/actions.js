"use server";

import { redirect } from "next/navigation";
import { actionClient, isAdmin } from "@/lib/supabase/server";

export async function signIn(previousState, formData) {
  const email = formData.get("email");
  const password = formData.get("password");
  if (typeof email !== "string" || !email.trim() ||
      typeof password !== "string" || !password) {
    return { error: "Enter your email address and password." };
  }

  const client = await actionClient();
  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error || !data.session || !(await isAdmin(client))) {
    if (data.session) await client.auth.signOut({ scope: "local" });
    if (error?.status === 429) return { error: "Please wait before trying again." };
    if (error && (!error.status || error.status >= 500)) {
      return { error: "Sign-in is temporarily unavailable. Please try again later." };
    }
    return { error: "Unable to sign in. Check your administrator credentials." };
  }
  redirect("/admin");
}

export async function signOut() {
  const client = await actionClient();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) {
    // Clear this browser's session even if Supabase cannot revoke it remotely.
    const { cookies } = await import("next/headers");
    const store = await cookies();
    const ref = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
    for (const { name } of store.getAll()) {
      if (name.startsWith(`sb-${ref}-auth-token`)) store.delete(name);
    }
  }
  redirect("/admin/login");
}
