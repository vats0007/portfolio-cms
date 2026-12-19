import test from "node:test";
import assert from "node:assert/strict";
import { homeSectionHint } from "../src/lib/home-sections.mjs";

const empty = {featured:false, skills:false, contact:false};
const complete = {featured:true, skills:true, contact:true};
for (const [section_type, text] of [
  ["selected_work", ""], ["skills", ""],
  ["about_preview", "[Your professional biography and experience in game development.]"],
  ["contact_preview", "[Your availability and collaboration introduction]"],
]) {
  test(section_type + " hints follow visibility, published data and unsaved text", () => {
    const row = { section_type, text, is_visible:true };
    assert.ok(homeSectionHint(row, empty));
    assert.equal(homeSectionHint({...row, is_visible:false}, empty), "");
    assert.equal(homeSectionHint({...row, text:"My own introduction"}, complete), "");
    assert.equal(homeSectionHint(row, null), "");
  });
}
test("contact can use body copy alone and custom sections are independent", () => {
  assert.equal(homeSectionHint({section_type:"contact_preview", is_visible:true, text:"Available for work."}, empty), "");
  assert.equal(homeSectionHint({section_type:"text", is_visible:true}, empty), "");
});
