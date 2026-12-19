import test from "node:test";
import assert from "node:assert/strict";
import { editableSections, pageFields, visible } from "../src/lib/page-sections.mjs";
import { newBlock } from "../src/lib/visuals.mjs";

const hero = { id:"intro", section_type:"hero", display_order:1, heading:"Portfolio",
  content:{text:"Hello"}, is_visible:true };
const work = { id:"work", section_type:"selected_work", display_order:2, heading:"Work",
  content:{}, is_visible:false };

test("hidden rows remain editable and empty public pages stay empty", () => {
  const rows = [work,hero];
  assert.deepEqual(visible(rows),[hero]);
  assert.deepEqual(visible([work]),[]);
  const editor = editableSections(rows);
  assert.deepEqual(editor.map(r=>r.id),["intro","work"]);
  editor.reverse();
  editor[1].text="Updated";
  const result=pageFields(editor);
  assert.equal(result[0].is_visible,false);
  assert.deepEqual(result[1].content,{text:"Updated"});
  assert.equal(hero.content.text,"Hello");
});

test("projected page payload retains rich media and omits editor data", () => {
  const section={ ...newBlock(), section_type:"text", text:"Visit [site](https://example.com)",heading:"Demo",
    media_references:[{ youtube_id:"Ab12_34-567",start_seconds:20,layout:"detail",is_visible:true }] };
  const [result]=pageFields([section]);
  assert.equal(result.content.text,section.text);
  assert.equal(result.media_references[0].start_seconds,20);
  assert.ok(!("key" in result));
  assert.throws(()=>pageFields([{ ...section,text:"[bad](javascript:bad)" }]));
});

test("paragraphs and experience fields are checked before writing", () => {
  const rows=editableSections([{...hero,section_type:"journey",content:{paragraphs:["One","Two"]}}]);
  assert.deepEqual(pageFields(rows)[0].content.paragraphs,["One","Two"]);
  const experience={...rows[0],section_type:"experience",content:{entries:[{role:"Dev",studio:"Studio",dates:"2025",summary:"Game"}]}};
  assert.deepEqual(pageFields([experience])[0].content,experience.content);
  experience.content.entries[0].role="";
  assert.throws(()=>pageFields([experience]));
  assert.throws(()=>pageFields([]));
  assert.throws(()=>pageFields([{...rows[0],heading:" "}]));
});

test("About image round trip preserves hidden state, crop, caption and placement alt", () => {
  const image = {media_id:"image",media:{mime_type:"image/webp",alt_text:"default"},
    is_visible:false,alt_text:"Example",caption:"Demo",crop:{desktop:{x:50,y:50,ratio:1,zoom:1}}};
  const [row] = editableSections([{...hero,section_type:"about_intro",content:{paragraphs:["Bio"]},media_references:[image]}]);
  const [ref] = pageFields([row])[0].media_references;
  assert.deepEqual([ref.media_id,ref.is_visible,ref.alt_text,ref.caption,ref.crop],["image",false,"Example","Demo",image.crop]);
  assert.ok(!("media" in ref));
  for (const invalid of [[image,image],[{youtube_id:"123"}],[{...image,media:{mime_type:"video/mp4"}}]]) {
    assert.throws(()=>pageFields([{...row,media_references:invalid}]));
  }
  assert.deepEqual(pageFields([{...row,media_references:[]}])[0].media_references,[]);
});
