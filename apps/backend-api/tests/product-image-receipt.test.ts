import assert from "node:assert/strict";
import { test, mock } from "node:test";
import { createProductImageReceipt, verifyProductImageReceipt, isSafeProductImageUrl } from "../src/modules/v1/media/product-image-receipt";

test("product image receipts bind finalized URL, provider identity, actor and expiry",t=>{
  const now=Date.now(),time=mock.method(Date,"now",()=>now);
  t.after(()=>time.mock.restore());
  const actor="synthetic-actor",publicId="fixture/product",url="https://fixture.invalid/product.png";
  const receipt=createProductImageReceipt(actor,publicId,url);
  assert.equal(verifyProductImageReceipt(receipt,actor,publicId,url),true);
  assert.equal(verifyProductImageReceipt(receipt,actor+"2",publicId,url),false);
  assert.equal(verifyProductImageReceipt(receipt,actor,publicId+"2",url),false);
  assert.equal(verifyProductImageReceipt(receipt,actor,publicId,url+"?spoof"),false);
  assert.equal(verifyProductImageReceipt(receipt+".extra",actor,publicId,url),false);
  assert.equal(verifyProductImageReceipt("invalid",actor,publicId,url),false);
  assert.equal(verifyProductImageReceipt(undefined,actor,publicId,url),false);
  for(const unsafe of ["http://fixture.invalid/img.png","https://user:secret@fixture.invalid/img.png","https://fixture.invalid/img.png#fragment","https://fixture.invalid/\\bad","javascript:alert(1)"]){
    assert.equal(isSafeProductImageUrl(unsafe),false);
    assert.equal(verifyProductImageReceipt(createProductImageReceipt(actor,publicId,unsafe),actor,publicId,unsafe),false);
  }
  time.mock.mockImplementation(()=>now+24*60*60*1000);
  assert.equal(verifyProductImageReceipt(receipt,actor,publicId,url),false);
});
