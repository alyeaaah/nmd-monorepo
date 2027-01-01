import { enableCatalogForTest } from "./catalog-setting.fixtures";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { mock, test } from "node:test";
import { createApp } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/config/prisma";
import { storageAdapter } from "../src/modules/v1/media/storage-adapter";
import { fixtureRole, fixtureUser } from "./rbac.fixtures";
import type { DirectUploadKind } from "@repo/shared-schema";

test("editorial media uses distinct grants and actor-bound signed uploads", {
  skip: process.env.RBAC_TEST_DATABASE !== "1",
}, async t => {
  await enableCatalogForTest(t);
  assert.equal(new URL(process.env.DATABASE_URL ?? "").hostname, "127.0.0.1");
  const suffix = randomUUID().slice(0,8);
  const role = await fixtureRole("news_media_" + suffix, ["news.view","news.create","news.update","news.upload"]);
  const viewerRole = await fixtureRole("news_view_" + suffix, ["news.view"]);
  const productRole = await fixtureRole("product_media_" + suffix, ["products.view","products.update"]);
  const [reporter, other, viewer, product] = await Promise.all([
    fixtureUser([role]), fixtureUser([role]), fixtureUser([viewerRole]), fixtureUser([productRole]),
  ]);
  const api = createApp().listen(0, "127.0.0.1");
  await new Promise<void>(resolve => api.once("listening", resolve));
  t.after(async () => { mock.restoreAll(); api.close(); await prisma.$disconnect(); });
  const base = "http://127.0.0.1:" + (api.address() as AddressInfo).port + "/api/v1/admin/media/direct-uploads";
  const request = async (token: string, data: unknown, finalize = false) => {
    const result = await fetch(base + (finalize ? "/finalize" : ""), {
      method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return { status: result.status, body: await result.json() };
  };
  const sign = (token:string, kind:DirectUploadKind = "news-image", bytes=8, name="cover.png") =>
    request(token, {kind, fileName:name, byteSize:bytes});
  const png = Buffer.from([137,80,78,71,13,10,26,10]);
  let head = png, bytes = png.length, readFail = false;
  const signMock = mock.method(storageAdapter, "signDirectUpload", ({publicId}) => ({
    uploadUrl: "http://127.0.0.1:1/synthetic", fields: {public_id: publicId},
  }));
  const destroy = mock.method(storageAdapter, "destroy", async () => undefined);
  const find = mock.method(storageAdapter, "findResource", async (publicId:string) => ({
    publicId, secureUrl: "https://synthetic.invalid/" + publicId, format: "png", bytes,
    width: 16, height: 16,
  }));
  mock.method(storageAdapter, "readHead", async () => {
    if (readFail) throw Error("synthetic read failure");
    return head;
  });
  for (const token of [viewer.token,product.token]) {
    assert.equal((await sign(token)).status,403);
  }
  for (const kind of ["product-image","dosage-form-icon"] as const) {
    assert.equal((await sign(reporter.token, kind)).status,403);
  }
  assert.equal((await request(reporter.token,{kind:"constructor",fileName:"x.png",byteSize:8})).status,400);
  assert.equal((await sign(reporter.token,"news-image",env.MEDIA_MAX_BYTES+1)).status,413);
  assert.equal((await sign(reporter.token,"news-image",8,"x.pdf")).status,415);
  assert.equal(signMock.mock.callCount(),0);
  const signed = await sign(reporter.token);
  assert.equal(signed.status,201,JSON.stringify(signed.body));
  const {publicId,uploadToken} = signed.body.data;
  const finish = (token=reporter.token,kind:DirectUploadKind="news-image") =>
    request(token,{kind,publicId,uploadToken},true);
  assert.equal((await finish(viewer.token)).status,403);
  assert.equal((await finish(other.token)).status,400);
  assert.equal((await finish(product.token,"product-image")).status,400);
  assert.equal(find.mock.callCount(),0);
  const verified = await finish();
  assert.equal(verified.status,201);
  assert.equal(verified.body.data.byteSize,png.length);
  assert.equal(verified.body.data.format,"png");
  const jpeg = await sign(reporter.token,"news-image",8,"inline.jpg");
  assert.equal(jpeg.status,201);
  head = Buffer.from([255,216,255,224]); bytes=head.length;
  const jpegResult = await request(reporter.token,{kind:"news-image",publicId:jpeg.body.data.publicId,uploadToken:jpeg.body.data.uploadToken},true);
  assert.equal(jpegResult.status,201);
  assert.equal(jpegResult.body.data.format,"jpg");
  const cleanupCount=destroy.mock.callCount();
  const findBeforeReplay=find.mock.callCount();
  assert.deepEqual((await finish()).body,verified.body); // never re-read/delete a verified object.
  assert.equal(find.mock.callCount(),findBeforeReplay);
  const finishFresh=async()=>{
    const fresh=await sign(reporter.token);
    assert.equal(fresh.status,201);
    return request(reporter.token,{kind:"news-image",publicId:fresh.body.data.publicId,uploadToken:fresh.body.data.uploadToken},true);
  };
  assert.equal((await finishFresh()).status,415); // Different PNG upload with JPEG bytes.
  head=png;bytes=env.MEDIA_MAX_BYTES+1;
  assert.equal((await finishFresh()).status,413);
  bytes=png.length;readFail=true;
  assert.equal((await finishFresh()).status,502);
  assert.equal(destroy.mock.callCount(),cleanupCount+2); // Transient read failure is retryable, not proof of corruption.
  readFail=false;
  const productSigned=await sign(product.token,"product-image");
  assert.equal(productSigned.status,201);
  assert.equal((await request(product.token,{kind:"product-image",publicId:productSigned.body.data.publicId,uploadToken:productSigned.body.data.uploadToken},true)).status,201);
  await prisma.rolePermission.delete({where:{roleId_permissionCode:{roleId:role.id,permissionCode:"news.upload"}}});
  assert.equal((await finish()).status,403); // auth epoch invalidates cached grant.
  assert.equal((await sign(reporter.token)).status,403);
});
