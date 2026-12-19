import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { mediaList, pageSize } from "../src/lib/admin-media.mjs";
import { thumbnail } from "../src/lib/admin-thumbnail.mjs";

function fixture(length) {
  const log = [];
  const rows = Array.from({length},(_,i) => ({
    id:i,storage_path:"library/"+i+".png",mime_type:"image/png",alt_text:"",
    projects:[{title:"Project "+i}],site_settings:[],media_references:[],
  }));
  return { log, rows, from() {
    let items = rows;
    return {
      select(fields) { log.push(fields); return this; },
      order() { return this; },
      eq(key,value) { items=items.filter(row => row[key]===value); return this; },
      in(key,values) { items=items.filter(row => values.includes(row[key])); return this; },
      range(a,b) { log.push([a,b]); return {data:items.slice(a,b+1)}; },
    };
  }};
}
const params = value => new URLSearchParams(value);

test("library reads one extra row for next page, with stable boundaries and no count", async () => {
  const client = fixture(pageSize+1);
  const first = await mediaList(client,params("page=0"));
  assert.equal(first.items.length,pageSize);
  assert.equal(first.more,true);
  assert.deepEqual(client.log.at(-1),[0,pageSize]);
  const last = await mediaList(client,params("page=1"));
  assert.deepEqual(last.items.map(row=>row.id),[pageSize]);
  assert.equal(last.more,false);
  await assert.rejects(mediaList(client,params("page=-1")));
});

test("library search includes usage on later batches and filters before pagination",async () => {
  const client = fixture(253);
  client.rows[250].mime_type="application/pdf";
  const result = await mediaList(client,params("page=0&q=project+252"));
  assert.equal(result.items[0].id,252);
  const pdf = await mediaList(client,params("page=0&type=PDFs"));
  assert.equal(pdf.items[0].id,250);
  const choices = await mediaList(client,params("view=pdf"));
  assert.equal(choices.length,1);
  assert.equal(client.log.at(-2),"id,storage_path");
  assert.equal((await mediaList(client,params(""))).length,253);
});

test("thumbnail stays inside grid dimensions and avoids downloading the same revision twice",async () => {
  const file = await sharp({create:{width:1200,height:1600,channels:3,background:"olive"}}).png().toBuffer();
  const row = {id:"test",storage_path:"example.png",updated_at:"one"};
  let hits = 0;
  const download = async () => { hits++; return new Blob([file]); };
  const first = await thumbnail(row,download);
  const info = await sharp(first).metadata();
  assert.deepEqual([info.format,info.width,info.height],["webp",216,288]);
  assert.ok(first.length<file.length);
  assert.deepEqual(await thumbnail(row,download),first);
  assert.equal(hits,1);
  await thumbnail({...row,updated_at:"two"},download);
  assert.equal(hits,2);
});
