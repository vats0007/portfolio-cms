import assert from "node:assert/strict";
import test from "node:test";
import { centered, copyBlock, cropStyle, displayWidth, editText, newBlock, pan, paragraphs, validCrop, youtube } from "../src/lib/visuals.mjs";
import { initialSections, projectView, sectionFields, sectionsView } from "../src/lib/case-study.mjs";

test("YouTube embeds accept video, share, Shorts and timestamp links, never third-party hosts", () => {
  const id = "AbC_01-xYz9";
  for (const url of ["https://www.youtube.com/watch?v=" + id, "https://youtu.be/" + id,
    "https://m.youtube.com/shorts/" + id, "https://www.youtube-nocookie.com/embed/" + id]) {
    assert.deepEqual(youtube(url), { youtube_id:id, start_seconds:0 });
  }
  assert.equal(youtube("https://youtu.be/" + id + "?t=1h2m3s").start_seconds,3723);
  assert.equal(youtube("https://www.youtube.com/watch?v=" + id + "&start=12").start_seconds,12);
  for (const source of ["https://youtube.com.attacker.test/watch?v=" + id,"https://youtu.be/abc","javascript:alert(1)",
    "https://example.org@youtube.com/watch?v=" + id, "https://youtu.be/" + id + "/other"]) {
    assert.equal(youtube(source),null);
  }
});

test("crop gestures respect cover fit, zoom, source limits and mobile inheritance", () => {
  const base = centered(1);
  assert.deepEqual(pan(base,2,100,100,10,50),{...base,x:40});
  assert.deepEqual(pan(base,.5,100,100,10,-100),{...base,y:100});
  assert.deepEqual(pan({...base,zoom:2},1,100,100,80,-10),{...base,zoom:2,x:0,y:60});
  const crop={desktop:base};
  assert.equal(cropStyle(crop)["--mobile-ratio"],1);
  crop.mobile=centered(9/16);
  assert.equal(validCrop(crop),true);
  assert.deepEqual(projectView({cover_crop:crop}).coverCrop,crop);
  assert.equal(cropStyle(crop)["--mobile-ratio"],9/16);
  for (const patch of [{x:-1},{ratio:0},{zoom:5},{y:"12"},{x:Infinity},{url:"unsafe"}]) {
    assert.equal(validCrop({desktop:base,mobile:{...base,...patch}}),false);
  }
});

test("multiple paragraphs with inline links round-trip and reject unsafe links", () => {
  const text="One paragraph.\n\nSee [the demo](https://example.com/demo) and [trailer](https://example.com/video).";
  const parts=paragraphs(text);
  assert.equal(parts.length,2);
  assert.equal(parts[1][1].type,"link");
  assert.equal(editText(parts),text);
  assert.throws(()=>paragraphs("[Click](javascript:alert)"));
});

test("blocks preserve order, crops, hidden media and old step/section attachments across edits", () => {
  const [section]=initialSections();
  const crop={desktop:centered(3/2)};
  const media=(id,block_position,display_order)=>({id,block_position,display_order,is_visible:true,media_id:id,
    media:{id,mime_type:"image/png"},layout:"detail",crop});
  section.project_blocks=[{...newBlock(),position_no:2,heading:"Private",is_visible:false,paragraphs:[]},
    {...newBlock(),position_no:1,heading:"Demo",paragraphs:["Content"]}];
  section.content.steps=[{id:"s",title:"Iteration"}];
  section.media_references=[media("two",1,2),media("one",1,1),media("old",null,1),media("secret",2,1),
    {...media("step",null,1),step_id:"s"},{...media("hidden",1,3),is_visible:false},
    {id:"yt",youtube_id:"AbC_01-xYz9",start_seconds:30,display_order:4,is_visible:true,layout:"detail",block_position:1}];
  const [view]=sectionsView({project_sections:[section]});
  assert.deepEqual(view.media.map(r=>r.id),["old"]);
  assert.equal(view.steps[0].media.id,"step");
  assert.equal(view.blocks.length,1);
  assert.deepEqual(view.blocks[0].media.map(r=>r.id),["one","two","yt"]);
  assert.equal(view.blocks[0].media[2].type,"youtube");
  const [edit]=initialSections([section]);
  const clone=copyBlock(edit.blocks[0]);
  assert.notEqual(clone.key,edit.blocks[0].key);
  assert.notEqual(clone.media_references[0].key,edit.blocks[0].media_references[0].key);
  const [saved]=sectionFields([edit]);
  assert.equal(saved.blocks[0].media_references.length,4);
  assert.deepEqual(saved.blocks[0].media_references[0].crop,crop);
  assert.equal(saved.blocks[0].media_references[3].start_seconds,30);
  assert.equal(saved.blocks[1].is_visible,false);
  assert.equal(saved.media_references.length,2);
});

test("portrait display size bounds old crops and scales without changing focal point or zoom", () => {
  const portrait = { ...centered(0.5), x: 15, y: 35, zoom: 2 };
  const legacy = cropStyle({ desktop: portrait });
  assert.equal(legacy["--display-width"], "min(100%, 30svh, 300px)");
  assert.equal(legacy["--mobile-width"], legacy["--display-width"]);
  const frames = { desktop: { ...portrait, size: 50 }, mobile: { ...portrait, size: 150 } };
  assert.ok(validCrop(frames));
  const resized = cropStyle(frames);
  assert.equal(resized["--display-width"], "min(50%, 15svh, 150px)");
  assert.equal(resized["--mobile-width"], "min(100%, 45svh, 450px)");
  for (const key of ["--zoom","--ratio","--focus"]) assert.equal(resized[key], legacy[key]);
  assert.equal(displayWidth(centered(16/9)), "100%");
  assert.equal(displayWidth({ ...centered(1), size: 75 }), "75%");
  for (const size of [24, 151, "50", null, NaN]) {
    assert.equal(validCrop({ desktop: { ...portrait, size } }), false);
  }
  const [section] = initialSections();
  section.media_references = [{ media_id: "art", crop: frames }];
  assert.deepEqual(sectionFields([section])[0].media_references[0].crop, frames);
});
