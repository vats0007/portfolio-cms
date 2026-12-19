import test from "node:test";
import assert from "node:assert/strict";
import { readMediaBody, inspect } from "../src/lib/media-storage.mjs";

const base = "http://localhost:" + Number(process.env.TEST_PORT || 3000);

test("media body limits apply during streaming and reject truncated data", async () => {
  const request = (headers = {}) => new Request(base, { method: "POST", headers, duplex: "half",
    body: new ReadableStream({ start(controller) {
      controller.enqueue(new Uint8Array([1, 2]));
      controller.enqueue(new Uint8Array([3]));
      controller.close();
    } }),
  });
  assert.deepEqual(await readMediaBody(request(), 3), Buffer.from([1, 2, 3]));
  await assert.rejects(readMediaBody(request(), 2), /exceeds/);
  await assert.rejects(readMediaBody(request({ "content-length": "4" }), 4), /Incomplete/);
});

test("unsupported or mislabeled uploads fail validation", async () => {
  for (const type of ["image/svg+xml", "image/png", "application/pdf", "video/mp4"]) {
    await assert.rejects(inspect(Buffer.from("plain text"), type), /Unsupported|contents/);
  }
});

test("public and private routes send browser protections", async () => {
  for (const path of ["/", "/admin/login", "/api/admin/media"]) {
    const response = await fetch(base + path);
    const h = response.headers;
    assert.equal(h.get("x-content-type-options"), "nosniff");
    assert.equal(h.get("x-frame-options"), "DENY");
    assert.match(h.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.equal(h.get("referrer-policy"), "strict-origin-when-cross-origin");
    if (path !== "/") assert.match(h.get("x-robots-tag"), /noindex/);
    await response.body?.cancel();
  }
});

test("media writes require a matching origin", async () => {
  for (const method of ["POST", "PATCH", "DELETE"]) {
    for (const headers of [{}, { Origin: "https://example.org" }]) {
      const response = await fetch(base + "/api/admin/media", { method, headers });
      assert.equal(response.status, 403);
      assert.match(response.headers.get("cache-control"), /no-store/);
    }
  }
});

test("malformed artwork IDs return a private 404", async () => {
  const response = await fetch(base + "/api/artwork/" + "-".repeat(36));
  assert.equal(response.status, 404);
  assert.match(response.headers.get("cache-control"), /no-store/);
});
