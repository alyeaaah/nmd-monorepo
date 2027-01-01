import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { catalogVisibilityKey } from "../src/lib/catalogVisibilityKey";
import { productCategoriesKeys, refreshAfterProductCategoryMutation } from "../src/hooks/product-categories";
import { productsKeys } from "../src/hooks/products";
import { toDashboardApiError } from "../src/hooks/roles/apiError";
import { toCreateProductCategoryRequest, toUpdateProductCategoryRequest, valuesFromProductCategory } from "../src/pages/product-categories/productCategoryFormSchema";

const version="2026-09-30T01:00:00.000Z";
test("category form sends normalized values and observed version only for edits",()=>{
  const values={name:"  Equipment  ",description:"  ",status:false};
  assert.deepEqual(toCreateProductCategoryRequest(values),{name:"Equipment",description:null,status:false});
  assert.deepEqual(toUpdateProductCategoryRequest(values,version),{name:"Equipment",description:null,status:false,expectedUpdatedAt:version});
  assert.throws(()=>toUpdateProductCategoryRequest(values,"invalid"));
  assert.deepEqual(valuesFromProductCategory({id:"1",name:"Equipment",description:null,status:false,createdAt:version,updatedAt:version,deletedAt:null}),{name:"Equipment",description:"",status:false});
});
test("stale conflict remains distinguishable from ordinary validation and duplicate names",()=>{
  const stale=toDashboardApiError({isAxiosError:true,response:{status:409,data:{error:"Changed",code:"CATEGORY_VERSION_CONFLICT"}}});
  const duplicate=toDashboardApiError({isAxiosError:true,response:{status:409,data:{error:"Duplicate name"}}});
  assert.equal(stale.code,"CATEGORY_VERSION_CONFLICT");assert.equal(duplicate.code,undefined);
  assert.equal(stale.kind,"conflict");
});
test("category mutations invalidate both option caches and product projections, not news filters",async()=>{
  const client=new QueryClient();
  const keys=[productCategoriesKeys.list({page:1,pageSize:20}),productCategoriesKeys.detail("1"),productCategoriesKeys.options(),productsKeys.list({page:1,pageSize:20,type:["internal"]}),productsKeys.detail("2"),productsKeys.categoryOptions()];
  const news=[{api:"news-categories",path:"/api/v1/admin/news/categories"}];
  client.setQueryData(catalogVisibilityKey,{showProducts:false});
  for(const key of [...keys,news])client.setQueryData(key,{data:[]});
  await refreshAfterProductCategoryMutation(client,{categoryId:"1"});
  for(const key of keys)assert.equal(client.getQueryState(key)?.isInvalidated,true,JSON.stringify(key));
  assert.equal(client.getQueryState(news)?.isInvalidated,false);
  client.clear();
});
