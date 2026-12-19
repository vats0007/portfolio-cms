import test from "node:test";
import assert from "node:assert/strict";
import { aboutContent, copy, displaySettings } from "../src/lib/public-content.mjs";

test("settings outage uses neutral defaults without contact, résumé or sample skills",()=>{
  const site = displaySettings(null);
  assert.deepEqual([site.email, site.resume, site.profiles, site.skills],[null,null,[],[]]);
  assert.equal(site.name,"Portfolio");
});
test("preserve real skills, bracketed titles and private editor text",()=>{
  const data={skill_categories:[{title:"Engine",skills:["[Engine 01]","Godot"]}]};
  assert.deepEqual(displaySettings(data).skills[0].skills,["Godot"]);
  assert.equal(data.skill_categories[0].skills.length,2);
  assert.equal(copy("[Prototype]"),"[Prototype]");
  const row={section_type:"journey",content:{paragraphs:["[How you got started in game development.]","My story"]}};
  assert.deepEqual(aboutContent(row).content.paragraphs,["My story"]);
  assert.equal(row.content.paragraphs.length,2);
});
