import test from "node:test";
import assert from "node:assert/strict";
import { siteOrigin, buildMeta, searchCopy, shareImageId } from "../src/lib/seo.mjs";
import { projectFields } from "../src/lib/project-editor.mjs";
import { usage } from "../src/lib/media.mjs";

const site = {title:"Dev Portfolio",description:"Site description"};
const project = {title:"Demo",slug:"demo",description:"Demo project"};
test("canonical URLs use only the configured origin and local previews opt out of indexing",()=>{
  assert.equal(siteOrigin("https://example.org/"),"https://example.org");
  for (const invalid of ["http://example.org","https://example.org/path","https://me@example.org","https://example.org/?query"])
    assert.throws(()=>siteOrigin(invalid));
  const local=buildMeta(siteOrigin(""),site,"/");
  assert.equal(local.robots.index,false);
  const live=buildMeta("https://example.org",site,"/projects/demo",project);
  assert.equal(live.alternates.canonical,live.openGraph.url);
  assert.equal(live.openGraph.images[0].url,"https://example.org/share/project-demo");
  assert.equal(live.twitter.images[0],live.openGraph.images[0].url);
  assert.equal(live.robots,undefined);
});
test("project metadata overrides do not change portfolio titles or artwork",()=>{
  assert.deepEqual(searchCopy(site,project),{title:"Demo | Dev Portfolio",description:"Demo project"});
  assert.deepEqual(searchCopy(site,{...project,seo_title:"  Custom ",seo_description:" New "}),{title:"Custom",description:"New"});
  assert.equal(Array.from(searchCopy(site,{description:"🎮".repeat(200)}).description).length,160);
  const form=new FormData();
  for(const [key,value] of Object.entries({...project,status:"draft",display_order:1,seo_title:"Custom"}))form.set(key,value);
  assert.equal(projectFields(form).seo_title,"Custom");
  form.set("seo_title","a".repeat(161));
  assert.throws(()=>projectFields(form));
  assert.throws(()=>shareImageId("../secret"));
  assert.equal(shareImageId(""),null);
});
test("sharing images appear in the media usage list",()=>{
  assert.equal(usage({projects:[],site_settings:[],media_references:[],site_shares:[{}],project_shares:[project]}).length,2);
});
