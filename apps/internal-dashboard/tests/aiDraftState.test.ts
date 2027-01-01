import assert from "node:assert/strict";
import {test} from "node:test";
import {currentDraftText,isCurrentSuggestion,unrelatedLocalEdits} from "../src/pages/news/aiDraftState";
import {defaultNewsFormValues} from "../src/pages/news/newsFormSchema";
import type {NewsSuggestionData} from "@repo/shared-schema";

test("partial apply preserves every unrelated dirty field and only replaces selected field",()=>{
  const saved={...defaultNewsFormValues,title:"Original",content:"<p>Saved</p>",metaDescription:"Old"};
  const local={...saved,title:"Manual headline",content:"<p>Manual body</p>",author:"Manual writer",metaDescription:"Manual summary"};
  assert.deepEqual(unrelatedLocalEdits(saved,local,["body"]).map(e=>e.key).sort(),["author","metaDescription","title"]);
  assert.equal(currentDraftText({...local,content:"<p>50% &amp; &lt;script&gt;</p>"},"body"),"50% & <script>");
});
test("only exact unexpired same-story base revision may apply",()=>{
  const data:NewsSuggestionData={suggestionId:"11111111-1111-4111-8111-111111111111",newsId:"5",baseVersion:3,expiresAt:new Date(Date.now()+10000).toISOString(),draft:{body:"test",sourceIds:[]},sourceReferences:[],review:{requiresFactCheck:true,missingReferences:true}};
  assert.equal(isCurrentSuggestion(data,"5",3),true);
  assert.equal(isCurrentSuggestion(data,"5",4),false);
  assert.equal(isCurrentSuggestion(data,"6",3),false);
  assert.equal(isCurrentSuggestion({...data,expiresAt:"2000-01-01T00:00:00.000Z"},"5",3),false);
});

test("AI partial apply preserves dirty ordered photo placements and photo-story mode",()=>{
  const saved={...defaultNewsFormValues,title:"Saved headline",metaDescription:"Saved summary",photoStory:false,gallery:[]};
  const ordered=[{assetId:"11111111-1111-4111-8111-111111111111",position:0,url:"https://fixture.invalid/image.png",altText:"Synthetic alt",caption:"Synthetic caption",credit:"Reporter"}];
  const local={...saved,title:"Local headline",photoStory:true,gallery:ordered};
  const edits=unrelatedLocalEdits(saved,local,["title"]);
  assert.deepEqual(edits.map(e=>e.key).sort(),["gallery","photoStory"]);
  assert.deepEqual(edits.find(e=>e.key==="gallery")?.value,ordered);
});
