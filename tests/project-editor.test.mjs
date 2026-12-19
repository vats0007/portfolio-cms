import test from "node:test";
import assert from "node:assert/strict";
import { slugify, projectFields } from "../src/lib/project-editor.mjs";

function form(changes = {}) {
  const input = new FormData();
  for (const [name, value] of Object.entries({
    title: " Test ", slug: "test", display_order: "2", status: "draft", ...changes,
  })) input.set(name, value);
  return input;
}

test("project slugs normalize accents, punctuation and trailing separators", () => {
  assert.equal(slugify("  Déjà Vu! 2.0 "), "deja-vu-2-0");
  assert.equal(slugify("a".repeat(119) + " b"), "a".repeat(119));
});

test("draft fields exclude injected columns and handle optional values", () => {
  const draft = projectFields(form({ id: "forged", published_at: "now", tools: " Unity \n\n Blender " }));
  assert.equal(draft.title, "Test");
  assert.equal(draft.description, "");
  assert.equal(draft.cover_path, null);
  assert.equal(draft.release_year, null);
  assert.equal(draft.is_featured, false);
  assert.equal(draft.display_order, 2);
  assert.deepEqual(draft.tools, ["Unity", "Blender"]);
  assert.ok(!("id" in draft || "published_at" in draft));
});

test("publish requires a description and preserves linked contributions", () => {
  assert.throws(() => projectFields(form({ status: "published", description: " " })), /description/);
  const data = form({ status: "published", is_featured: "on", description: "Demo", release_year: "2026",
    contributions_text: "Built ", contributions_url: "", contributions_id: "",
    external_links_text: "Store", external_links_url: "https://example.com/store", external_links_id: "store" });
  data.append("contributions_text", "AI");
  data.append("contributions_id", "ai");
  data.append("contributions_url", "https://example.org/ai");
  const saved = projectFields(data);
  assert.deepEqual(saved.contributions, [{ type: "text", text: "Built " },
    { type: "link", text: "AI", id: "ai", url: "https://example.org/ai" }]);
  assert.deepEqual(saved.external_links, [{ id: "store", label: "Store", url: "https://example.com/store" }]);
  assert.equal(saved.release_year, 2026);
  assert.equal(saved.is_featured, true);
});

test("invalid publishing options and unsafe links fail before writing", () => {
  for (const invalid of [{ title: " " }, { slug: "a--b" }, { display_order: "0" }, { display_order: "1.5" },
    { status: "hidden" }, { release_year: "1700" }, { tools: "a\n".repeat(65) },
    { development_process_url: "javascript:alert(1)" }, { contributions_text: "AI", contributions_url: "http://example.org" },
    { external_links_text: "Store", external_links_url: "https://example.org/\\bad" }]) {
    assert.throws(() => projectFields(form(invalid)));
  }
});
