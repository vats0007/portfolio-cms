import assert from "node:assert/strict";
import test from "node:test";
import { allowedMediaOrigin } from "../src/lib/media-origin.mjs";

const staging = "https://preview.example.org";
const check = (origin, config, host = "internal:3000") => {
  const headers = new Headers({host, "x-forwarded-host":"other.example.org", "x-forwarded-proto":"https"});
  if (origin !== undefined) headers.set("origin", origin);
  return allowedMediaOrigin(headers, config);
};

test("a configured HTTPS origin works behind an internal proxy and ignores forwarded hosts", () => {
  assert.ok(check(staging, staging + "/"));
  for (const origin of [undefined, "null", staging + ".evil.test", staging + ":444",
    "https://other.example.org", "http://preview.example.org", "http://localhost:3000", staging + ", " + staging]) {
    assert.equal(check(origin, staging), false);
  }
});

test("invalid configuration denies writes and missing configuration allows only matching loopback", () => {
  for (const config of ["invalid", staging + "/admin", "http://preview.example.org", "https://user@preview.example.org"]) {
    assert.equal(check(staging, config), false);
  }
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) {
    assert.ok(check("http://" + host, undefined, host));
    assert.equal(check("http://localhost:4000", undefined, host), false);
  }
  assert.equal(check(staging, undefined, "preview.example.org"), false);
});
