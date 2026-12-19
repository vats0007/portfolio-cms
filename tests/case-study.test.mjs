import assert from "node:assert/strict";
import test from "node:test";
import { initialSections, projectView, sectionFields, sectionsView } from "../src/lib/case-study.mjs";

const asset = (id, display_order, extras) => ({
  id, display_order, media_id: id, layout: "detail", is_visible: true,
  media: { id, mime_type: "image/png", alt_text: "Library alt" }, ...extras,
});

test("all four original case studies match the new eight section template", async () => {
  const { projects } = await import("./fixtures/projects.js");
  const { getProjectSections } = await import("./fixtures/projectSections.js");
  assert.equal(projects.length, 4);
  for (const project of projects) {
    assert.deepEqual(initialSections().map(row => [row.section_type, row.heading, row.pair_key]),
      getProjectSections(project).map(row => [row.id, row.heading, row.pair || null]));
  }
});

test("step attachments stay out of the gallery, hidden assets and sections are excluded", () => {
  const [overview, , process] = initialSections();
  overview.is_visible = false;
  process.content = { steps: [{ id: "test", title: "Prototype" }] };
  process.media_references = [
    asset("detail", 2), asset("wide", 1, { layout: "wide", caption: "World" }),
    asset("hidden", 3, { is_visible: false }), asset("missing", 4, { media: null }),
    asset("demo", 1, { step_id: "test", media: { id: "demo", mime_type: "video/mp4" } }),
  ];
  const row = { project_sections: [process, overview], media: { id: "cover" } };
  const sections = sectionsView(row);
  assert.equal(sections.length, 1);
  assert.equal(sections[0].steps[0].media.type, "video");
  assert.deepEqual(sections[0].media.map(m => m.src), ["/api/artwork/wide", "/api/artwork/detail"]);
  assert.equal(sections[0].media[0].caption, "World");
  assert.equal(sections[0].media[0].alt, "Library alt");
  assert.equal(sectionsView(row, true)[0].media[0].src, "/api/admin/media?id=wide");
  assert.equal(projectView(row, true).coverImage, "/api/admin/media?id=cover");
  assert.equal(projectView(row).coverImage, "/api/artwork/cover");
  assert.deepEqual(sectionsView({ project_sections: [] }), []);
});

test("serialize edited sections without file metadata or empty paragraphs", () => {
  const [row] = initialSections();
  row.content = { body: " ", items: [{ id: "x", body: "Example", title: "" }] };
  row.media_references = [asset("demo", 1, { is_visible: false })];
  const [saved] = sectionFields([row]);
  assert.deepEqual(saved.content, { items: [{ id: "x", body: "Example" }] });
  assert.deepEqual(saved.media_references, [{ media_id: "demo", layout: "detail",
    caption: null, alt_text: null, step_id: null, is_visible: false }]);
  assert.throws(() => sectionFields(null));
  assert.throws(() => sectionFields([{ ...row, heading: " " }]));
  assert.throws(() => sectionFields([{ ...row, content: { steps: [{ id: "x" }] } }]));
});

test("project details reuse contributions, results and links in the correct sections", () => {
  const row = { project_sections: initialSections(), results: "Shipped",
    contributions: [{ type: "text", text: "Built" }], critical_reception: [{ type: "text", text: "Award" }],
    external_links: [{ label: "Demo", url: "https://example.org" }] };
  const sections = sectionsView(row);
  assert.deepEqual(sections[1].body, row.contributions);
  assert.equal(sections[6].body, "Shipped");
  assert.deepEqual(sections[6].paragraphs, [row.critical_reception]);
  assert.deepEqual(sections[7].links, row.external_links);
});
