// From the repository root: node --env-file=.env.local tests/storage.test.mjs --live
// Only --live contacts Supabase. Use a local terminal, never paste credentials in chat.
import { inspect, register, removeObject } from "../src/lib/media-storage.mjs";
import { usage, problem } from "../src/lib/media.mjs";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createClient } from "@supabase/supabase-js";

const live = process.argv.includes("--live");
const images = "portfolio-images";
const motion = "portfolio-motion";
const documents = "portfolio-documents";
const MiB = 1024 * 1024;

function pdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 32 32] /Resources << >> >>",
  ];
  let text = "%PDF-1.4\n";
  let entries = "0000000000 65535 f \n";
  objects.forEach((object, i) => {
    entries += String(text.length).padStart(10, "0") + " 00000 n \n";
    text += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const start = text.length;
  return Buffer.from(text + "xref\n0 4\n" + entries +
    "trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
}

function fixtures() {
  const render = (...args) => execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-f", "lavfi", "-i", "color=c=olive:s=32x32:d=0.2",
    ...args, "pipe:1",
  ]);
  const still = (codec) => render("-frames:v", "1", "-c:v", codec, "-f", "image2pipe");
  return [
    [images, "png", "image/png", still("png")],
    [images, "jpg", "image/jpeg", still("mjpeg")],
    [images, "webp", "image/webp", still("libwebp")],
    [motion, "gif", "image/gif", render("-f", "gif")],
    [motion, "mp4", "video/mp4", render("-c:v", "libx264", "-movflags", "frag_keyframe+empty_moov", "-f", "mp4")],
    [documents, "pdf", "application/pdf", pdf()],
  ];
}

// Keep identical guest credentials on both routes. Record only correlation
// IDs for failed downloads, never request headers, tokens or response bodies.
function storageFetch(explicitRoute, send = fetch) {
  return async (input, init) => {
    const url = new URL(input);
    const prefix = "/storage/v1/object/";
    const download = (init?.method ?? "GET") === "GET" &&
      url.pathname.startsWith(prefix + images + "/checks/");
    if (download && explicitRoute) {
      url.pathname = url.pathname.replace(prefix, prefix + "authenticated/");
    }
    const response = await send(url.href, init);
    if (live && download && !response.ok) {
      console.log(explicitRoute ? "Explicit route" : "SDK route", response.status,
        "request ID", response.headers.get("sb-request-id") ?? response.headers.get("cf-ray") ?? "unavailable");
    }
    return response;
  };
}

function client(explicitRoute = false) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  assert.ok(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url), "Expected a hosted Supabase project");
  assert.equal(url, process.env.TEST_STORAGE_URL, "Confirm the disposable test project with TEST_STORAGE_URL");
  assert.ok(key?.startsWith("sb_publishable_"), "Use the project's publishable key");
  return createClient(url, key, { global: { fetch: storageFetch(explicitRoute) }, auth: { persistSession: false, autoRefreshToken: false } });
}

function ok({ data, error }, operation) {
  if (error) throw new Error(`${operation}: ${error.code ?? error.statusCode ?? "error"} ${error.message}`);
  return data;
}

async function login(admin) {
  assert.ok(process.stdin.isTTY && process.stdout.isTTY, "Run --live in a local interactive terminal");
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, done) {
      if (!hidden) process.stdout.write(chunk);
      done();
    },
  });
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  try {
    const email = (await rl.question("Portfolio admin email: ")).trim();
    process.stdout.write("Admin password (hidden): ");
    hidden = true;
    const password = await rl.question("");
    process.stdout.write("\n");
    ok(await admin.auth.signInWithPassword({ email, password }), "Sign in");
  } finally {
    rl.close();
  }
  const allowed = ok(await admin.rpc("is_portfolio_admin"), "Verify membership");
  assert.equal(allowed, true, "Only an active administrator can run this test");
}

function denied(result, operation, pattern) {
  const error = result.error;
  assert.ok(error, operation + " unexpectedly succeeded");
  const status = Number(error.status ?? error.statusCode);
  assert.ok([400, 401, 403, 404, 413, 415].includes(status), operation + " unexpected status " + status);
  assert.match([error.code, error.message, status].join(" "), pattern, operation);
}

function freshDownload(bucket, key) {
  // Use a distinct URL for each role and publication state, including expected 404s.
  return bucket.download(key, { cacheNonce: randomUUID() }, { cache: "no-store" });
}

async function download(bucket, key, bytes, stage) {
  const blob = ok(await freshDownload(bucket, key), stage + " " + key);
  assert.ok(Buffer.from(await blob.arrayBuffer()).equals(bytes), stage + ": Byte mismatch for " + key);
}

async function checkPublicRows(guest, project, asset, key, published) {
  const projects = ok(await guest.from("projects").select("id,status,cover_path")
    .eq("id", project.id), "Anonymous project lookup");
  const media = ok(await guest.from("media").select("id,storage_path")
    .eq("id", asset.id), "Anonymous media lookup");
  console.log("Anonymous database visibility", { projects: projects.length, media: media.length });
  assert.equal(projects.length, published ? 1 : 0, "Unexpected public project visibility");
  assert.equal(media.length, published ? 1 : 0, "Unexpected public media visibility");
  if (published) {
    assert.equal(projects[0].status, "published");
    assert.equal(projects[0].cover_path, key);
    assert.equal(media[0].storage_path, key);
  }
}

const accessDenied = /denied|permission|policy|unauthorized|forbidden|401|403/i;
const unavailable = /not.?found|does not exist|404|denied|unauthorized|403/i;

const limits = [
  [images, "png", "image/png", 10],
  [motion, "gif", "image/gif", 25],
  [documents, "pdf", "application/pdf", 5],
];

async function checkLimit(upload, pause = delay) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { error } = await upload(attempt);
    assert.ok(error, "Oversized upload unexpectedly succeeded");
    const status = Number(error.status ?? error.statusCode);
    if (attempt === 1 && [500, 502, 503, 504, 520, 521, 522, 523, 524].includes(status)) {
      if (live) console.warn(`HTTP ${status} on oversized upload. Retrying once in 2 seconds.`);
      await pause(2000);
      continue;
    }
    const sizeError = /EntityTooLarge|PayloadTooLarge|exceed.*size|size.*exceed/i;
    if (status === 413 || (status === 400 && sizeError.test([error.code, error.message].join(" ")))) {
      return attempt;
    }
    throw new Error(`Size rejection unverified after ${attempt} attempt(s), HTTP ${status || "unknown"}`);
  }
}

async function exercise(admin, guest, files) {
  const run = randomUUID();
  const folder = "checks/" + run;
  const paths = new Map();
  const remember = (bucket, filename) => {
    const key = folder + "/" + filename;
    paths.set(key, bucket);
    return key;
  };
  const key = remember(images, "sample.png");
  const image = files[0][3];
  const adminImages = admin.storage.from(images);
  const publicImages = guest.storage.from(images);
  const explicitImages = client(true).storage.from(images);
  const projectSlug = randomUUID();
  const errors = [];
  const results = new Map([
    "Anonymous upload blocked", ...files.map(([, ext]) => ext + " round trip and privacy"),
    "MIME restriction", ...limits.map(([bucket]) => bucket + " size limit"),
    "Draft privacy", "Explicit draft privacy", "Deletion protection", "Publish",
    "Published download", "Explicit published download", "Anonymous listing blocked", "Unpublish",
    "Explicit unpublished download blocked",
    "Unpublished download blocked", "Cleanup",
  ].map(name => [name, "SKIP"]));
  let stage = "Anonymous upload blocked";
  function passed() {
    results.set(stage, "PASS");
  }
  function failed(error) {
    results.set(stage, "FAIL");
    errors.push(new Error(stage + " — " + error.message));
  }
  async function check(name, task) {
    stage = name;
    try {
      await task();
      passed();
    } catch (error) {
      failed(error);
    }
  }
  let metadataAttempted = false;
  let projectAttempted = false;
  console.log("Temporary folder", folder, "project slug", projectSlug);

  try {
    denied(await publicImages.upload(remember(images, "visitor.png"), image,
      { contentType: "image/png" }), "Anonymous upload", accessDenied);

    passed();
    for (const [bucket, extension, type, bytes] of files) {
      stage = extension + " round trip and privacy";
      const path = remember(bucket, "sample." + extension);
      const store = admin.storage.from(bucket);
      ok(await store.upload(path, bytes, { contentType: type, cacheControl: "0", upsert: false }), "Upload " + extension);
      await download(store, path, bytes, "Initial admin download");
      denied(await freshDownload(guest.storage.from(bucket), path), "Private " + extension, unavailable);
      passed();
      console.log(extension, "admin round trip and private download check passed");
    }

    stage = "MIME restriction";
    try {
      denied(await adminImages.upload(remember(images, "invalid.png"), Buffer.from("test"),
        { contentType: "text/plain" }), "Wrong MIME type", /mime|type|415/i);
      passed();
    } catch (error) {
      failed(error);
    }

    for (const [bucket, ext, type, limit] of limits) {
      stage = bucket + " size limit";
      try {
        console.log("Checking", stage);
        const bytes = Buffer.alloc(limit * MiB + 1);
        const store = admin.storage.from(bucket);
        // A gateway error can mask a completed write. Track both keys for cleanup.
        const attempts = await checkLimit(attempt =>
          store.upload(remember(bucket, `oversize-${attempt}.${ext}`), bytes,
            { contentType: type, upsert: false }));
        if (attempts > 1) {
          const entries = ok(await store.list(folder), "Verify first upload was not stored");
          assert.ok(!entries.some(file => file.name === "oversize-1." + ext),
            "First oversized file was stored despite the gateway error");
        }
        passed();
      } catch (error) {
        failed(error);
        console.error(stage, error.message);
      }
    }

    stage = "Draft privacy";
    metadataAttempted = true;
    const asset = ok(await admin.from("media").insert({
      storage_path: key, mime_type: "image/png", size_bytes: image.length,
      width: 32, height: 32, alt_text: "Storage verification",
    }).select("id").single(), "Register test image");
    const position = ok(await admin.from("projects").select("display_order")
      .order("display_order", { ascending: false }).limit(1), "Find available project position");
    projectAttempted = true;
    const project = ok(await admin.from("projects").insert({
      title: "Temporary storage verification", slug: projectSlug, cover_path: key,
      description: "Automatically removed after testing.", status: "draft",
      display_order: (position[0]?.display_order ?? 0) + 1,
    }).select("id").single(), "Create test draft");
    await checkPublicRows(guest, project, asset, key, false);
    denied(await freshDownload(publicImages, key), "Draft cover", unavailable);
    passed();
    stage = "Explicit draft privacy";
    denied(await freshDownload(explicitImages, key), "Explicit draft cover", unavailable);
    passed();
    stage = "Deletion protection";
    const deletion = await admin.from("media").delete().eq("id", asset.id);
    assert.equal(deletion.error?.code, "23503", "Referenced metadata must be protected");
    const removed = await adminImages.remove([key]);
    if (removed.error) denied(removed, "Registered file deletion", unavailable);
    else assert.equal(removed.data.length, 0, "Storage removed a registered object");
    const afterRemoval = ok(await adminImages.list(folder), "Admin listing after deletion attempt");
    assert.ok(afterRemoval.some(file => file.name === "sample.png"),
      "Admin listing no longer contains sample.png after the deletion attempt");
    console.log("Admin listing still contains sample.png after deletion attempt");
    await download(adminImages, key, image, "Admin download after deletion attempt");
    console.log("Admin verified original PNG bytes after deletion attempt");

    const setStatus = async (status) => {
      const row = ok(await admin.from("projects").update({ status }).eq("id", project.id)
        .select("id,status").single(), "Set project status " + status);
      assert.equal(row.status, status, "Unexpected status after project update");
      console.log("Confirmed project status", status);
      await checkPublicRows(guest, project, asset, key, status === "published");
    };
    passed();
    stage = "Publish";
    await setStatus("published");
    passed();
    await check("Published download", () =>
      download(publicImages, key, image, "SDK anonymous download"));
    await check("Explicit published download", () =>
      download(explicitImages, key, image, "Explicit anonymous download"));
    await check("Anonymous listing blocked", async () => {
      const listing = ok(await publicImages.list(folder), "Anonymous list");
      assert.equal(listing.length, 0, "Visitors should not be able to list media");
    });
    stage = "Unpublish";
    await setStatus("draft");
    passed();
    await check("Unpublished download blocked", async () => {
      denied(await freshDownload(publicImages, key), "Unpublished cover", unavailable);
    });
    await check("Explicit unpublished download blocked", async () => {
      denied(await freshDownload(explicitImages, key), "Explicit unpublished cover", unavailable);
    });
  } catch (error) {
    failed(error);
  } finally {
    stage = "Cleanup";
    // Always scope cleanup to this run, including unexpected successful uploads.
    const beforeCleanup = errors.length;
    const cleanup = async (task) => {
      try { await task(); } catch (error) { errors.push(error); }
    };
    if (projectAttempted) await cleanup(async () => {
      ok(await admin.from("projects").delete().eq("slug", projectSlug).eq("cover_path", key), "Remove test project");
    });
    if (metadataAttempted) await cleanup(async () => {
      ok(await admin.from("media").delete().eq("storage_path", key), "Remove test metadata");
    });
    for (const bucket of new Set(paths.values())) {
      await cleanup(async () => {
        const store = admin.storage.from(bucket);
        const keys = [...paths].filter(([, name]) => name === bucket).map(([path]) => path);
        ok(await store.remove(keys), "Remove test files in " + bucket);
        const remaining = ok(await store.list(folder), "Confirm cleanup in " + bucket);
        assert.equal(remaining.length, 0, "Check remaining files in " + bucket + "/" + folder);
      });
    }
    if (projectAttempted) await cleanup(async () => {
      const rows = ok(await admin.from("projects").select("id").eq("slug", projectSlug), "Check test project cleanup");
      assert.equal(rows.length, 0, "Test project remains");
    });
    if (metadataAttempted) await cleanup(async () => {
      const rows = ok(await admin.from("media").select("id").eq("storage_path", key), "Check metadata cleanup");
      assert.equal(rows.length, 0, "Test metadata remains");
    });
    if (errors.length === beforeCleanup) {
      passed();
      console.log("Test object and database cleanup verified");
    } else {
      results.set(stage, "FAIL");
      console.error("Cleanup incomplete. Check", folder, "and project", projectSlug);
    }
    console.log("\nStorage verification summary");
    for (const [name, result] of results) console.log(result, name);
  }
  if (errors.length) throw new Error(errors.map((error) => error.message).join("\n"));
}

if (live) {
  const files = fixtures();
  const admin = client();
  try {
    await login(admin);
    await exercise(admin, client(), files);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    ok(await admin.auth.signOut({ scope: "local" }), "Close test session");
  }
} else {
  test("storage: compare guest routes without changing credentials, writes or listing", async () => {
    const url = "https://example.test/storage/v1/object/portfolio-images/checks/id/sample.png?cacheNonce=1";
    const init = { method: "GET", headers: { apikey: "test" } };
    const send = async (path, options) => ({ path, options, ok: true });
    const explicit = storageFetch(true, send);
    const result = await explicit(url, init);
    assert.equal(result.path, url.replace("/object/", "/object/authenticated/"));
    assert.equal(result.options, init);
    assert.equal((await storageFetch(false, send)(url, init)).path, url);
    assert.equal((await explicit(url, { method: "DELETE" })).path, url);
    const listing = url.replace("/object/", "/object/list/");
    assert.equal((await explicit(listing, { method: "POST" })).path, listing);
  });

  test("storage: SDK reads identical bytes on both paths and detects wrong bytes", async () => {
    const paths = [];
    const fixture = Buffer.from("sample");
    const send = async (input) => {
      const url = new URL(input);
      paths.push(url.pathname);
      assert.ok(url.searchParams.has("cacheNonce"));
      return new Response(fixture, { headers: { "Content-Type": "image/png" } });
    };
    for (const explicit of [false, true]) {
      const guest = createClient("https://example.test", "sb_publishable_test", {
        global: { fetch: storageFetch(explicit, send) },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const bucket = guest.storage.from(images);
      const key = "checks/id/sample.png";
      await download(bucket, key, fixture, "Simulated download");
      assert.equal(paths.at(-1), "/storage/v1/object/" +
        (explicit ? "authenticated/" : "") + images + "/" + key);
      await assert.rejects(download(bucket, key, Buffer.from("wrong"), "Mismatch"), /Byte mismatch/);
    }
  });

  test("storage: a transient size error gets one retry and requires a real rejection", async () => {
    const response = status => ({ error: { status } });
    const pause = async () => {};
    assert.equal(await checkLimit(n => response(n === 1 ? 520 : 413), pause), 2);
    assert.equal(await checkLimit(() => response(413), pause), 1);
    let calls = 0;
    await assert.rejects(checkLimit(() => {
      calls++;
      return response(520);
    }, pause), /HTTP 520/);
    assert.equal(calls, 2);
    await assert.rejects(checkLimit(() => response(403), pause), /1 attempt/);
    await assert.rejects(checkLimit(() => ({ error: null }), pause), /unexpectedly succeeded/);
  });

  test("media: file limits, spoofed formats and usage", async () => {
    for (const [, , type, limit] of limits) {
      assert.ok(problem(type, limit * MiB + 1));
      assert.equal(problem(type, limit * MiB), undefined);
    }
    assert.ok(problem("text/html", 12));
    await assert.rejects(inspect(Buffer.from("not an image"), "image/png"));
    await assert.rejects(inspect(Buffer.from("%PDF-"), "application/pdf"));
    assert.deepEqual(usage({ projects: [{ title: "Demo" }], site_settings: [{}],
      media_references: [{ project_sections: { projects: { title: "Demo" }, heading: "Intro" }, step_id: "step1" }]
    }), ["Demo · Cover", "Site résumé", "Demo · Intro · step1"]);
  });

  test("media: verify bytes, compensate failed registration and retry cleanup", async () => {
    const bytes = pdf();
    let removed = 0, inserts = 0;
    const store = {
      upload: async () => ({}),
      download: async () => ({ data: new Blob(["wrong"]) }),
      remove: async ([name]) => ++removed === 1 ? { error: true } : { data: [{ name }] },
    };
    const client = { storage: { from: () => store }, from: () => ({
      insert: async row => {
        inserts++;
        assert.match(row.storage_path, /^library\/[a-f0-9-]+\/brief.pdf$/);
        return { error: inserts === 1 };
      },
    }) };
    const upload = () => register(client, bytes, "application/pdf", "brief.pdf");
    await assert.rejects(upload(), /verification/);
    assert.equal(inserts, 0);
    assert.equal(removed, 2);
    store.download = async () => ({ data: new Blob([bytes]) });
    await assert.rejects(upload(), /register/);
    await upload();
    assert.equal(removed, 3);
    assert.equal(inserts, 2);
    await assert.rejects(removeObject({ remove: async () => ({ data: [] }) }, "test"), /cleanup/);
  });

  test("storage: generate six in-memory files without contacting Supabase", async () => {
    const files = fixtures();
    assert.equal(files.length, 6);
    for (const [, ext, type, bytes] of files) {
      assert.deepEqual(await inspect(bytes, type), ext === "pdf" ? {} : { width: 32, height: 32 });
      if (ext === "pdf") {
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        assert.ok(bytes.toString().endsWith("%%EOF\n"));
      } else {
        const dimensions = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0",
          "-show_entries", "stream=width,height", "-of", "csv=p=0", "pipe:0"], { input: bytes });
        assert.equal(dimensions.toString().trim(), "32,32");
      }
    }
  });
}
