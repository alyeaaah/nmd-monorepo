import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProductDto } from "@repo/shared-schema/v1";
import { assessPublishReadiness, defaultProductFormValues, MAX_IMAGES, newImageCard, productFormSchema, richTextFromStored, sameProductForm, toCreateProductRequest, toPublishProductRequest, toUpdateProductRequest, valuesFromProduct } from "../src/pages/products/productFormSchema";
import { toDashboardApiError } from "../src/hooks/roles/apiError";
import { productListReturnPath } from "../src/pages/products/productNavigation";

const version = "2026-09-30T01:00:00.000Z";
const first = { id:"21", imageUrl:"https://fixture.invalid/old.png", publicId:"old", isPrimary:true, sortOrder:0, createdAt:version };
const product: ProductDto = {
  id:"42", name:"Reviewed item", categoryId:"3", category:null, type:"internal",
  catalogEligible:true, description:encodeURIComponent("<p>Sample <strong>description</strong></p>"),
  dosageFormId:null,dosageForm:null,isActive:true,publicationStatus:"DRAFT",publishedAt:null,
  indication:"Untouched legacy clinical value", composition:null, package:null, flavour:null, atcClassification:null,
  dosages:[], warnings:[], images:[first], createdAt:version, updatedAt:version, deletedAt:null,
};

test("general draft accepts incomplete content and needs a name",()=>{
  assert.equal(productFormSchema.safeParse(defaultProductFormValues).success,false);
  const body=toCreateProductRequest({...defaultProductFormValues,name:"  Draft product  "});
  assert.deepEqual(body,{name:"Draft product",categoryId:null,description:null,isActive:true,images:[]});
  for(const field of ["indication","composition","dosages","warnings","type","publicationStatus","catalogEligible"])
    assert.ok(!Object.hasOwn(body,field));
});
test("hydration retains product image identity and decodes stored description, without clinical fields",()=>{
  const values=valuesFromProduct(product);
  assert.equal(values.description,"<p>Sample <strong>description</strong></p>");
  assert.deepEqual(values.images,[{key:"21",id:"21",imageUrl:first.imageUrl,publicId:"old",isPrimary:true,sortOrder:0}]);
  assert.ok(!Object.hasOwn(values,"indication"));
  assert.ok(!Object.hasOwn(values,"type"));
});
test("draft edits map only changed general fields and preserve explicit null",()=>{
  const baseline=valuesFromProduct(product);
  assert.deepEqual(toUpdateProductRequest({...baseline,name:"Renamed",categoryId:null},version,baseline),{
    expectedUpdatedAt:version,name:"Renamed",categoryId:null,
  });
  assert.deepEqual(toUpdateProductRequest({...baseline,isActive:false},version,baseline),{
    expectedUpdatedAt:version,isActive:false,
  });
  assert.throws(()=>toUpdateProductRequest(baseline,version,baseline));
});
test("new image requires real receipt, retained image does not",()=>{
  assert.throws(()=>newImageCard({url:"https://fixture.invalid/new.png",publicId:"new"},1),/receipt/);
  const uploaded=newImageCard({url:"https://fixture.invalid/new.png",publicId:"new",productImageReceipt:"synthetic-signed-receipt"},1);
  const baseline=valuesFromProduct(product);
  const body=toUpdateProductRequest({...baseline,images:[...baseline.images,uploaded]},version,baseline);
  assert.deepEqual(body.images,[{imageUrl:first.imageUrl,publicId:"old",isPrimary:true,sortOrder:0},
    {imageUrl:uploaded.imageUrl,publicId:"new",isPrimary:false,sortOrder:1,receipt:"synthetic-signed-receipt"}]);
  assert.equal(body.expectedUpdatedAt,version);
  assert.ok(!Object.hasOwn(body.images![0],"receipt"));
  assert.ok(!Object.hasOwn(body.images![0],"id"));
});
test("reordered retained placements use canonical order and no synthetic receipt",()=>{
  const original=valuesFromProduct({...product,images:[first,{...first,id:"22",publicId:"second",imageUrl:"https://fixture.invalid/second.png",sortOrder:1,isPrimary:false}]});
  const images=[original.images[1],original.images[0]].map((image,sortOrder)=>({...image,sortOrder}));
  const update=toUpdateProductRequest({...original,images},version,original);
  assert.deepEqual(update.images?.map(i=>[i.publicId,i.sortOrder,i.receipt]),[["second",0,undefined],["old",1,undefined]]);
});
test("reject missing upload receipts, unsafe urls, duplicate identities and too many images",()=>{
  const baseline=valuesFromProduct(product);
  const invalid={...baseline.images[0],id:null,key:"new"};
  assert.equal(productFormSchema.safeParse({...baseline,images:[invalid]}).success,false);
  assert.equal(productFormSchema.safeParse({...baseline,images:[{...baseline.images[0],imageUrl:"javascript:alert(1)"}]}).success,false);
  assert.equal(productFormSchema.safeParse({...baseline,images:[...baseline.images,{...baseline.images[0],key:"duplicate"}]}).success,false);
  const many=Array.from({length:MAX_IMAGES+1},(_,i)=>({...baseline.images[0],key:String(i),publicId:"key-"+i,imageUrl:"https://fixture.invalid/"+i+".png",sortOrder:i,isPrimary:i===0}));
  assert.equal(productFormSchema.safeParse({...baseline,images:many}).success,false);
});
test("separate publish readiness needs active category, meaningful description, image and activation",()=>{
  const baseline=valuesFromProduct(product);
  assert.equal(assessPublishReadiness(baseline,new Set(["3"])).ready,true);
  assert.equal(assessPublishReadiness(baseline,new Set()).ready,false);
  const incomplete=assessPublishReadiness({...defaultProductFormValues,name:"Draft",description:"<p>&nbsp;<br></p>",isActive:false},new Set());
  assert.equal(incomplete.ready,false);
  assert.equal(incomplete.missing.length,4);
  assert.deepEqual(toPublishProductRequest(baseline,version,baseline),{expectedUpdatedAt:version});
  assert.throws(()=>toPublishProductRequest(baseline,"bad",baseline));
});
test("general description normalizes editor spaces and empty markup without inventing markup",()=>{
  assert.equal(toCreateProductRequest({...defaultProductFormValues,name:"Draft",description:"<p>&nbsp;<br></p>"}).description,null);
  assert.equal(toCreateProductRequest({...defaultProductFormValues,name:"Draft",description:"<p>A&nbsp;word</p>"}).description,"<p>A word</p>");
  assert.equal(richTextFromStored("A & B\nC < D"),"<p>A &amp; B</p><p>C &lt; D</p>");
});
test("closed or unsaved image identity cannot be silently fabricated",()=>{
  const values=valuesFromProduct({...product,images:[{...first,publicId:null}]});
  assert.equal(values.images[0].id,first.id);
  assert.equal(productFormSchema.safeParse(values).success,false);
});
test("product return path preserves list context and rejects external paths",()=>{
  assert.equal(productListReturnPath(new URLSearchParams({returnTo:"/products?q=fixture&page=2"})),"/products?q=fixture&page=2");
  assert.equal(productListReturnPath(new URLSearchParams({returnTo:"https://example.invalid/"})),"/products");
});


test("catalog unavailable response is distinct from missing product",()=>{
  const unavailable=toDashboardApiError({isAxiosError:true,response:{status:404,data:{code:"CATALOG_UNAVAILABLE",error:"Catalog unavailable"}}});
  assert.equal(unavailable.kind,"catalogUnavailable");
  assert.match(unavailable.message,/unsaved changes/);
  assert.equal(toDashboardApiError({isAxiosError:true,response:{status:404,data:{error:"Product not found"}}}).kind,"notFound");
});
test("reject two primary images and overlong general description",()=>{
  const baseline=valuesFromProduct(product);
  assert.equal(productFormSchema.safeParse({...baseline,description:"a".repeat(20001)}).success,false);
  assert.equal(productFormSchema.safeParse({...baseline,images:[...baseline.images,{...baseline.images[0],id:"22",key:"22",publicId:"second",imageUrl:"https://fixture.invalid/second.png",sortOrder:1}]}).success,false);
});
test("retained placement never copies an upload receipt into the request",()=>{
  const baseline=valuesFromProduct(product);
  const values={...baseline,images:[{...baseline.images[0],receipt:"must-not-be-sent"}]};
  assert.equal(toUpdateProductRequest(values,version).images?.[0].receipt,undefined);
});

test("clearing a draft description back to empty does not invent unsaved changes",()=>{
  const draft={...defaultProductFormValues,name:"Draft"};
  assert.equal(sameProductForm(draft,{...draft,description:"<p><br></p>"}),true);
  assert.equal(sameProductForm(draft,{...draft,description:"<p>Changed</p>"}),false);
});
