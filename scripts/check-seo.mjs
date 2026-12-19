import assert from "node:assert/strict";
import sharp from "sharp";
import { siteOrigin } from "../src/lib/seo.mjs";

assert.ok(process.env.SITE_URL?.startsWith("https://"), "Set SITE_URL to your production HTTPS origin");
const origin = siteOrigin(process.env.SITE_URL);
// A local production server can be tested with the real canonical origin.
const server = process.env.TEST_PORT ? "http://localhost:" + Number(process.env.TEST_PORT) : origin;
async function get(path, status = 200) {
  const response = await fetch(server + path, {
    redirect: "manual", signal: AbortSignal.timeout(90000),
    headers: { "User-Agent": "Twitterbot/1.0" },
  });
  assert.equal(response.status, status, path + " returned " + response.status);
  return response;
}

const robots = await (await get("/robots.txt")).text();
assert.ok(robots.includes("Sitemap: " + origin + "/sitemap.xml"), "Check SITE_URL and rebuild robots.txt");
assert.doesNotMatch(robots, /^Disallow:\s*\/\s*$/mi);
const xml = await (await get("/sitemap.xml")).text();
const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1]);
assert.equal(urls.length, new Set(urls).size, "Duplicate sitemap entries");
for (const path of ["/", "/projects", "/about", "/contact"]) assert.ok(urls.includes(origin + path), path);
const images = new Set();
for (const url of urls) {
  const { pathname } = new URL(url);
  assert.equal(url, origin + pathname);
  assert.match(pathname, /^\/(?:about|contact|projects(?:\/[a-z0-9-]+)?)?$/);
  const response = await get(pathname);
  const html = await response.text();
  const head = html.split("</head>")[0];
  assert.doesNotMatch(response.headers.get("x-robots-tag") || "", /noindex/i);
  assert.doesNotMatch(head, /name="robots" content="[^"]*noindex/i);
  assert.match(head, /<title>[^<]+<\/title>/);
  assert.match(head, /name="description" content="[^"]+"/);
  for (const tag of ['rel="canonical" href="', 'property="og:url" content="']) {
    assert.ok(head.includes(tag + url + '"'), "Incorrect " + tag + " on " + pathname);
  }
  const image = head.match(/property="og:image" content="([^"]+)"/)?.[1];
  const slug = pathname.startsWith("/projects/") && pathname.split("/")[2];
  const card = "/share/" + (slug ? "project-" + slug : "site");
  assert.equal(image, origin + card);
  assert.ok(head.includes('name="twitter:image" content="' + image + '"'));
  images.add(card);
  if (slug || pathname === "/") {
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1] || "null");
    assert.equal(schema?.url, url);
    assert.equal(schema.image, image);
  }
  if (pathname === "/") {
    const token = head.match(/name="google-site-verification" content="([^"]+)"/)?.[1];
    if (process.env.GOOGLE_SITE_VERIFICATION) assert.ok(token === process.env.GOOGLE_SITE_VERIFICATION.trim(), "Verification tag mismatch");
    console.log("Google verification tag", token ? "present" : "absent");
  }
  console.log("PASS", pathname);
}
for (const path of images) {
  const metadata = await sharp(Buffer.from(await (await get(path)).arrayBuffer())).metadata();
  assert.deepEqual([metadata.width, metadata.height], [1200, 630], path);
}
for (const [path, status] of [["/admin", 307], ["/admin/login", 200]]) {
  const response = await get(path, status);
  assert.match(response.headers.get("x-robots-tag") || "", /noindex/i);
  await response.body?.cancel();
}
console.log("PASS robots, sitemap,", images.size, "sharing images and admin exclusions");
