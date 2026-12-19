import test from "node:test";
import assert from "node:assert/strict";
import { settingsFields } from "../src/lib/settings.mjs";

const form = {
  full_name:" Developer ", designation:" Designer ", site_title:"Example", seo_description:"Studio",
  email:"", resume_path:"", social_profiles:[{ name:"Profile",url:null,visible:false }],
  skill_categories:[{title:"Tools",skills:[" Unity ","","Godot"],visible:false}],
};
test("settings normalize fields and whitelist publication data", () => {
  const result = settingsFields({...form, id:5, updated_at:"other"});
  assert.equal(result.full_name,"Developer");
  assert.equal(result.email,null);
  assert.equal(result.resume_path,null);
  assert.equal(result.is_published,true);
  assert.equal(result.id,undefined);
  assert.equal(result.updated_at,undefined);
  assert.deepEqual(result.skill_categories,[{title:"Tools",skills:["Unity","Godot"],visible:false}]);
  assert.equal(result.social_profiles[0].visible,false);
});
test("reject incomplete or unsafe settings", () => {
  for (const change of [
    {full_name:" "},{email_visible:true},{email:"a@b.co?cc=x"},{resume_visible:true},
    {resume_path:"../hidden.pdf"},{resume_path:"art.png"},{site_title:"x".repeat(161)},
    {skill_categories:[{title:"Empty",skills:[" "]}]},
    ...["javascript:alert(1)","https://example.com\\bad","http://example.com",""].map(url =>
      ({profiles_visible:true,social_profiles:[{name:"Demo",url}]}))
  ]) assert.throws(() => settingsFields({...form,...change}));
});
test("accept a library PDF and an HTTPS profile excluded from the mobile menu", () => {
  const data=settingsFields({...form,resume_path:"library/example-1.pdf",resume_visible:true,
    profiles_visible:true,social_profiles:[{name:"Studio",url:"https://example.org/work",showInMenu:false}]});
  assert.equal(data.social_profiles[0].showInMenu,false);
  assert.equal(data.resume_visible,true);
});
