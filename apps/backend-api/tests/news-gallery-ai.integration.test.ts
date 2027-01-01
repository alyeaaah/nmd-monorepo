import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { prisma } from "../src/config/prisma";
import { createDraftGenerator, type DraftProvider } from "../src/lib/draft-generator";
import { createNewsSuggestionService } from "../src/modules/v1/news/news-suggestions.service";
import { newsService, toNewsDto } from "../src/modules/v1/news/news.service";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";

test("private AI apply preserves exact gallery, references and human approval across a manual reorder",{
  skip:process.env.RBAC_TEST_DATABASE!=="1",
},async t=>{
  assert.equal(new URL(process.env.DATABASE_URL??"").hostname,"127.0.0.1");
  t.after(async()=>{await prisma.$disconnect()});
  const tag=randomUUID().slice(0,8);
  const writer=await fixtureUser([await fixtureRole("gallery-ai-writer-"+tag,["news.view","news.create","news.update","news.generate"])]);
  const editor=await fixtureUser([await fixtureRole("gallery-ai-editor-"+tag,["news.view","news.update","news.publish"])]);
  const session=(u:typeof writer)=>({userId:u.user.id,ver:u.user.tokenVersion,interactive:true});
  const category=await prisma.newsCategory.create({data:{name:"Gallery AI "+tag,slug:"gallery-ai-"+tag,status:true}});
  const asset=(key:string)=>prisma.mediaAsset.create({data:{provider:"fixture",publicId:"gallery-ai-"+tag+"-"+key,resourceType:"image",url:"https://gallery-ai-"+tag+".invalid/"+key+".png",format:"png",byteSize:128,verified:true,verifiedBy:writer.user.id,status:"ACTIVE"}});
  const [a,b]=await Promise.all([asset("a"),asset("b")]);
  const photo=(value:typeof a,position:number)=>({assetId:value.id,position,url:value.url,altText:"Synthetic photo "+position,caption:"Synthetic caption "+position,credit:"Fixture photographer"});
  const gallery=[photo(a,0),photo(b,1)];
  const story=await newsService.create({title:"Gallery AI "+tag,author:"Fixture reporter",categoryId:String(category.id),thumbnailUrl:a.url,thumbnailPublicId:a.publicId,thumbnailAltText:"Synthetic cover",content:null,metaDescription:"Original summary",gallery},writer.user.id);
  await newsService.review(story.id,1,"submit",session(writer));
  await newsService.review(story.id,1,"approve",session(editor));
  const publicBefore=toNewsDto((await newsService.findPublicById(String(story.id)))!);
  const provider:DraftProvider={async generate(){return {status:200,json:JSON.stringify({summary:"Suggested synthetic summary",sourceIds:["ref1"]})}}};
  const service=createNewsSuggestionService({providerName:"fake-"+tag,model:"fixture",hashSecret:"synthetic-gallery-ai-hash-only-fixture",
    monthlyBudgetMicros:100000n,reservationMicros:1000n,maxRequestsPerMinute:10,maxInputBytes:24000,
    generate:createDraftGenerator(provider,{AI_DRAFT_ENABLED:"true",AI_DRAFT_MODEL:"fixture",AI_DRAFT_TIMEOUT_MS:"5000"},()=>{})});
  const suggestion=await service.generate(story.id,session(writer),{baseVersion:1,requestId:randomUUID(),brief:"Synthetic gallery context",sources:[{id:"ref1",excerpt:"Synthetic fixture source."}],fields:["summary"]});
  const applied=await service.apply(story.id,session(writer),suggestion.data.suggestionId,{expectedRevisionVersion:1,fields:["summary"]});
  assert.equal(applied.revisionVersion,2);
  const v2=await newsService.findById(String(story.id));assert.ok(v2);
  assert.deepEqual(toNewsDto(v2).gallery,gallery);
  const refs=await prisma.newsMediaReference.findMany({where:{newsId:story.id,version:2,placement:"GALLERY"},orderBy:{ordinal:"asc"}});
  assert.deepEqual(refs.map(r=>[r.ordinal,r.assetId,r.sourceUrl]),gallery.map(p=>[p.position,p.assetId,p.url]));
  assert.deepEqual(toNewsDto((await newsService.findPublicById(String(story.id)))!),publicBefore);
  await assert.rejects(()=>newsService.update(v2,{expectedRevisionVersion:2,gallery:[{...photo(a,0),assetId:b.id}]},writer.user.id),{status:409});
  assert.equal(await prisma.newsRevision.count({where:{newsId:story.id}}),2);
  const reordered=[photo(b,0),photo(a,1)];
  const v3=await newsService.update(v2,{expectedRevisionVersion:2,gallery:reordered},writer.user.id);
  assert.deepEqual(toNewsDto(v3).gallery,reordered);
  const preview=await newsService.previewRevision(String(story.id),3);
  assert.equal(preview?.aiAssistance?.[0]?.generationId,suggestion.data.suggestionId);
  await newsService.review(story.id,3,"submit",session(writer));
  await assert.rejects(()=>newsService.review(story.id,3,"approve",session(editor)),{status:409});
  assert.deepEqual(toNewsDto((await newsService.findPublicById(String(story.id)))!),publicBefore);
  await newsService.review(story.id,3,"approve",session(editor),undefined,true);
  const publicAfter=toNewsDto((await newsService.findPublicById(String(story.id)))!);
  assert.deepEqual(publicAfter.gallery,reordered.map(({assetId,...p})=>p));
  assert.equal(publicAfter.metaDescription,"Suggested synthetic summary");
  assert.ok(publicAfter.aiDisclosure);assert.ok(!JSON.stringify(publicAfter).includes(suggestion.data.suggestionId));
  console.log("PASS AI apply retains gallery, exact media references, invalid reorders rollback and lineage plus human approval survive manual reorder");
});
