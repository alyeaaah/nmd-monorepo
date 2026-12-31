import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeCatalogProductId, productPageHref, productPageNumber, productHref, PUBLIC_CATALOG_TYPES } from "../src/utils/product";

test("catalog URLs retain actual numeric IDs, reject overflow and share all eligible sources",()=>{
  assert.equal(normalizeCatalogProductId("9223372036854775807"),"9223372036854775807");
  assert.equal(normalizeCatalogProductId("00042"),"42");
  for(const id of ["0","-1","bad","9223372036854775808","1e4","000000000000000000001"]) assert.equal(normalizeCatalogProductId(id),null);
  assert.equal(productHref({id:"42"}),"/products/42");
  assert.equal(PUBLIC_CATALOG_TYPES,"internal,external");
});
test("product paging uses safe offsets and preserves search/category on navigation",()=>{
  assert.equal(productPageNumber("2"),2);
  for(const page of [undefined,"0","-1","1e100","2.5","999999999999999","",["2","3"]]) assert.equal(productPageNumber(page),1);
  assert.equal(productPageHref({q:"synthetic & general",categoryId:"22",page:3}),"/products?q=synthetic+%26+general&categoryId=22&page=3#portfolio");
  assert.equal(productPageHref({categoryId:"22",page:1}),"/products?categoryId=22#portfolio");
});
