import crypto from "node:crypto";
import { env } from "../../../config/env";

/** Separate domain from signed upload instructions and session tokens. This
 * attests that the actor's product-image bytes were actually finalized, not
 * simply that an upload URL was signed. No provider calls inside DB writes. */
function mac(payload: string) {
  return crypto.createHmac("sha256",env.JWT_SECRET).update("finalized-product-image:"+payload).digest("base64url");
}

export function isSafeProductImageUrl(value: string): boolean {
  if (!value.startsWith("https://") || value.length > 2048 || /[\\\x00-\x1f\x7f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !!url.hostname && !url.username && !url.password && !url.hash;
  } catch { return false; }
}

export function createProductImageReceipt(actorId: string, publicId: string, url: string): string {
  const payload = Buffer.from(JSON.stringify({actorId,publicId,url,expiresAt:Date.now()+24*60*60*1000})).toString("base64url");
  return payload+"."+mac(payload);
}

export function verifyProductImageReceipt(receipt: string | undefined, actorId: string, publicId: string, url: string): boolean {
  if (!receipt || receipt.length>4096 || !isSafeProductImageUrl(url)) return false;
  const parts=receipt.split(".");
  if(parts.length!==2||!parts.every(part=>/^[A-Za-z0-9_-]+$/.test(part))) return false;
  const [payload,signature]=parts;
  const expected=Buffer.from(mac(payload)),actual=Buffer.from(signature);
  if(expected.length!==actual.length||!crypto.timingSafeEqual(expected,actual))return false;
  try {
    const claims=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));
    return claims.actorId===actorId&&claims.publicId===publicId&&claims.url===url
      &&Number.isSafeInteger(claims.expiresAt)&&claims.expiresAt>Date.now();
  } catch { return false; }
}
