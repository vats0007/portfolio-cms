// Start the local Next.js server before running npm test.
import test from "node:test";
import assert from "node:assert/strict";

const base = `http://localhost:${Number(process.env.TEST_PORT || 3000)}`;

async function page(path, status = 200) {
  const response = await fetch(base + path, { redirect: "manual" });
  assert.equal(response.status, status, path);
  return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
}

test("public pages keep their portfolio layout", async () => {
  for (const path of ["/", "/projects", "/about", "/contact"]) {
    const html = await page(path);
    assert.match(html, /aria-label="Primary navigation"/, path);
    assert.match(html, /<a [^>]*href="#main-content"[^>]*>Skip to content<\/a>/, path);
    assert.match(html, /<main id="main-content" tabindex="-1"/i, path);
    assert.match(html, /<footer\b/, path);
    assert.doesNotMatch(html, /aria-label="Admin navigation"/, path);
  }
});

test("an unknown project still returns 404", async () => {
  await page("/projects/missing-review", 404);
});

test("all private routes redirect visitors without exposing workspace content", async () => {
  for (const path of ["/admin", "/admin/projects", "/admin/sections", "/admin/settings", "/admin/media", "/admin/projects/preview/missing"]) {
    const response = await fetch(base + path, { redirect: "manual" });
    assert.equal(response.status, 307, path);
    assert.equal(new URL(response.headers.get("location"), base).pathname, "/admin/login");
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.doesNotMatch(await response.text(), /Portfolio metrics|Admin navigation/);
  }
});

// Optional authenticated checks use a local session supplied by the test runner.
const session = process.env.TEST_ADMIN_COOKIE;
async function workspace(path) {
  const response = await fetch(base + path, {
    redirect: "manual",
    headers: { cookie: session },
  });
  assert.equal(response.status, 200);
  return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
}

test("admin has an isolated layout and sign out action", { skip: !session }, async () => {
  for (const [path, heading] of [
    ["/admin", "Overview"],
    ["/admin/projects", "Projects"],
    ["/admin/sections", "Section Editor"],
    ["/admin/media", "Media Library"],
    ["/admin/settings", "Site Settings"],
  ]) {
    const html = await workspace(path);
    assert.match(html, /name="robots" content="noindex/);
    assert.match(html, /aria-label="Admin navigation"/);
    assert.match(html, new RegExp('<h1[^>]*>' + heading + '</h1>'));
    assert.match(html, /href="\/"/);
    assert.match(html, /Sign Out/);
    assert.doesNotMatch(html, /aria-label="Primary navigation"|<footer\b/);
  }
});

test("overview links to real admin projects and the editor", { skip: !session }, async () => {
  const html = await workspace("/admin");
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
  assert.ok(main?.includes('aria-label="Portfolio metrics"'));
  assert.match(main, /Public site status/);
  assert.ok(main.includes('href="/admin/settings"'));
  assert.ok(main.includes('href="/admin/sections?page=%2Fabout"'));
  const counts = ["Total", "Published", "Draft"].map(label => {
    const match = main.match(new RegExp(label + " Projects</dt>\\s*<dd[^>]*>([0-9]+)</dd>"));
    assert.ok(match);
    return Number(match[1]);
  });
  assert.equal(counts[0], counts[1] + counts[2]);
  assert.match(main, /href="\/admin\/projects\?edit=new"/);
  assert.match(main, /href="\/admin\/projects">View all projects/);
  assert.match(main, /Project card review/);
  const updates = main.match(/<section[^>]*aria-labelledby="updates"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(updates);
  assert.equal([...updates.matchAll(/href="\/admin\/projects\?edit=[a-f0-9-]+"/g)].length, Math.min(5, counts[0]));
  const editor = await workspace("/admin/projects?edit=new");
  assert.match(editor, /name="title"/);
  assert.match(editor, /name="cover_path"/);
  assert.match(editor, /name="status"/);
});

test("recent projects prioritize edit dates, exclude drafts and cap the list at five", async () => {
  const { getRecentProjects } = await import("./fixtures/projects.js");
  const items = [1, 2, 3, 4, 5, 6].map((displayOrder) => ({
    displayOrder, status: "published", slug: String(displayOrder),
  }));
  const order = (data) => getRecentProjects(data).map((item) => item.displayOrder);
  assert.deepEqual(order([]), []);
  assert.deepEqual(order(items.slice(0, 4)), [1, 2, 3, 4]);
  items[0].updatedAt = "invalid";
  items[2].status = "draft";
  items[3].updatedAt = "2026-01-01";
  items[5].updatedAt = "2026-02-01";
  assert.deepEqual(order(items), [6, 4, 1, 2, 5]);
  items[2].status = "published";
  assert.deepEqual(order(items), [6, 4, 1, 2, 3]);
  assert.equal(items[0].displayOrder, 1);
});

test("login uses a POST form outside the workspace", async () => {
  const html = await page("/admin/login");
  assert.match(html, /name="robots" content="noindex/);
  assert.match(html, /<h1[^>]*>Sign in to Portfolio CMS<\/h1>/);
  assert.match(html, /<input[^>]*type="email"/);
  assert.match(html, /<input[^>]*type="password"/);
  assert.match(html, /aria-label="Show password"/);
  assert.match(html, /<form[^>]*method="POST"/i);
  assert.match(html, /<button[^>]*type="submit"[^>]*>Sign In<\/button>/);
  assert.doesNotMatch(html, /Preview only|Sign-in is disabled/);
  assert.match(html, /href="\/"[^>]*>Back to portfolio/);
  assert.doesNotMatch(html, /aria-label="(Admin|Primary) navigation"/);
});

test("signed-in administrator is redirected away from login", { skip: !session }, async () => {
  const response = await fetch(base + "/admin/login", {
    redirect: "manual",
    headers: { cookie: session },
  });
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), base).pathname, "/admin");
  assert.match(response.headers.get("cache-control"), /no-store/);
});

// Opt in explicitly to a read-only check against the configured Supabase project.
test("anonymous callers cannot execute the administrator RPC", {
  skip: process.env.TEST_SUPABASE_RPC !== "1",
}, async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { error, data } = await client.rpc("is_portfolio_admin");
  assert.equal(error?.code, "42501");
  assert.equal(data, null);
});

test("media API requires an administrator for files and metadata", async () => {
  const endpoint = base + "/api/admin/media";
  for (const method of ["GET", "POST", "PATCH", "DELETE"]) {
    const response = await fetch(endpoint, { method, headers: { Origin: base } });
    assert.equal(response.status, 401, method);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  const crossSite = await fetch(endpoint, { method: "DELETE", headers: { Origin: "https://example.org" } });
  assert.equal(crossSite.status, 403);
});

test("admin library lists private media", { skip: !session }, async () => {
  const response = await fetch(base + "/api/admin/media", { headers: { cookie: session } });
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(await response.json()));
});

test("admin media upload, private preview, edit and removal", {
  skip: !session || process.env.TEST_MEDIA_WRITE !== "1",
}, async () => {
  const endpoint = base + "/api/admin/media";
  const headers = { cookie: session, Origin: base };
  const name = "test-" + crypto.randomUUID() + ".png";
  const { execFileSync } = await import("node:child_process");
  const body = execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=s=32x32",
    "-frames:v", "1", "-c:v", "png", "-f", "image2pipe", "pipe:1"]);
  async function find() {
    const response = await fetch(endpoint, { headers });
    assert.equal(response.status, 200);
    return (await response.json()).find(row => row.storage_path.endsWith("/" + name));
  }
  const upload = await fetch(endpoint + "?name=" + name, {
    method: "POST", headers: { ...headers, "Content-Type": "image/png" }, body,
  });
  assert.equal(upload.status, 201, await upload.text());
  const item = await find();
  assert.ok(item);
  const file = endpoint + "?id=" + item.id;
  try {
    assert.equal(item.width, 32);
    assert.equal((await fetch(file)).status, 401);
    const preview = await fetch(file, { headers });
    assert.equal(preview.status, 200);
    assert.deepEqual(Buffer.from(await preview.arrayBuffer()), body);
    const saved = await fetch(file, { method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ alt_text: "Test image" }) });
    assert.equal(saved.status, 200);
    assert.equal((await find()).alt_text, "Test image");
  } finally {
    const removal = await fetch(file, { method: "DELETE", headers });
    assert.equal(removal.status, 200, await removal.text());
    assert.equal(await find(), undefined);
  }
});
