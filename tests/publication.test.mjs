import test from "node:test";
import assert from "node:assert/strict";
import { homepageArtwork, projectReviews, publicationStatus } from "../src/lib/publication.mjs";

function mock(settings, pages) {
  return { from:table => ({ select:() => table === "pages" ?
    { in:() => pages } : { maybeSingle:() => settings } }) };
}

test("public dashboard distinguishes defaults, hidden pages and live editor content", async () => {
  const rows = await publicationStatus(mock({data:null},{data:[
    {slug:"/",page_sections:[]},
    {slug:"/contact",page_sections:[{is_visible:true}]},
  ]}));
  assert.deepEqual(rows.map(row => row.status),["Defaults","All sections hidden","Defaults","Defaults","Published"]);
  for (const row of rows.slice(1)) assert.equal(new URL(row.href,"http://localhost").searchParams.get("page"),row.slug);
});

test("status omits addresses and file paths, and separates read errors from defaults", async () => {
  const rows = await publicationStatus(mock({data:{email:"private@example.org",resume_path:"library/cv.pdf",
    social_profiles:[],skill_categories:[]}},{error:true}));
  assert.doesNotMatch(JSON.stringify(rows),/private@example|library/);
  assert.match(rows[0].detail,/Résumé visible/);
  assert.ok(rows.slice(1).every(row => row.status==="Unavailable"));
});

test("public projection supports dashboard reads", {skip:process.env.TEST_SUPABASE_RPC!=="1"}, async () => {
  const {createClient} = await import("@supabase/supabase-js");
  const rows = await publicationStatus(createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY));
  assert.equal(rows.length,5);
  assert.ok(rows.every(row => row.status!=="Unavailable"));
});

test("dashboard separates missing contact details from hidden work and incomplete copy",async () => {
  const rows=await publicationStatus(mock({data:{social_profiles:[],skill_categories:[{skills:["[Tool 01]"]}]}},
    {data:[{slug:"/",page_sections:[{section_type:"hero",is_visible:true,content:{text:"[Your Professional Introduction]"}}]}]}));
  assert.match(rows[0].review,/public email.*sample skills/);
  assert.match(rows[1].review,/Starter copy.*Selected Work/);
});

test("homepage reports every hidden switch and checks the first featured cover", async () => {
  const rows = await publicationStatus(mock({data:null},{data:[{slug:"/",page_sections:[
    {section_type:"hero",is_visible:true},{section_type:"selected_work",is_visible:false},
  ]}]}));
  assert.match(homepageArtwork(rows[1], [{is_featured:false}]), /featured.*Show Selected Work/);
  assert.match(homepageArtwork({...rows[1],hero:false}, []), /Publish.*Selected Work.*hero/);
  const home = {...rows[1],selectedWork:true};
  const featured = {is_featured:true,cover_path:"example.webp"};
  assert.match(homepageArtwork(home,[{is_featured:true},featured]), /Add a cover/);
  assert.match(homepageArtwork(home,[featured]), /hero uses/);
  assert.match(homepageArtwork({status:"Unavailable"},[]), /Could not check/);
});

test("review prioritizes published cards and leaves completed projects out", () => {
  const card = {title:"Game",status:"published",cover_path:"game.jpg",description:"Game details",
    role:"Programmer",contributions:[{text:"Gameplay"}]};
  const results = projectReviews([{id:1,status:"draft",title:"[Project Title 01]"},
    {...card,id:2},{...card,id:3,contributions:[]}]);
  assert.deepEqual(results.map(item=>item.id),[3,1]);
  assert.match(results[0].review,/card contributions/);
  assert.match(results[1].review,/starter.*artwork.*description.*role/);
  assert.doesNotMatch(JSON.stringify(results),/game.jpg|Game details/);
});

test("hidden grid and empty skills are reported without exposing hidden content", async () => {
  const rows = await publicationStatus(mock({data:{social_profiles:[],skill_categories:[]}},
    {data:[{slug:"/projects",page_sections:[{section_type:"project_grid",is_visible:false}]},
      {slug:"/",page_sections:[{section_type:"skills",is_visible:true}]}]}));
  assert.match(rows.find(row=>row.slug==="/projects").review,/grid is hidden/);
  assert.match(rows.find(row=>row.slug==="/").review,/Add skills/);
  assert.match(rows.find(row=>row.slug==="/about").review,/biography/);
});
