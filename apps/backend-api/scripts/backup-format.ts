// Versioned authenticated checkpoint. Keep the randomly generated key separate
// from the archive and use a private operator directory for all files.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { open, realpath, stat, unlink, link } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";

const magic = Buffer.from("NMDCBKP1");
const nonceLength = 12;
const tagLength = 16;
const headerLength = magic.length + nonceLength;
function requireSafe(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message);
}
function owned(info: { uid: number; mode: number }) {
  return (info.mode & 0o077) === 0 && (process.getuid === undefined || info.uid === process.getuid());
}
export async function privateDirectory(path: string) {
  requireSafe(isAbsolute(path), "An absolute private directory is required.");
  const dir = await realpath(path);
  const repo = await realpath(resolve(__dirname, "../../.."));
  const rel = relative(repo, dir);
  requireSafe(rel === ".." || rel.startsWith(".." + sep) || isAbsolute(rel), "Directory must be outside the repository.");
  const info = await stat(dir);
  requireSafe(info.isDirectory() && owned(info), "Directory must be private and owned by the operator.");
  return dir;
}
export async function readBackupKey(path: string) {
  requireSafe(isAbsolute(path), "Use an absolute private backup key path.");
  const actual = await realpath(path);
  await privateDirectory(dirname(actual));
  const file = await open(actual, "r");
  try {
    const info = await file.stat();
    requireSafe(info.isFile() && owned(info) && info.size === 32, "Expected a private 32-byte random key.");
    return await file.readFile();
  } finally {
    await file.close();
  }
}
export async function encryptCheckpoint(source: Readable, output: string, key: Buffer, sourceCompleted: Promise<void>) {
  const nonce = randomBytes(nonceLength);
  const header = Buffer.concat([magic, nonce]);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(header);
  const partial = join(dirname(output), ".checkpoint-" + randomUUID() + ".partial");
  const file = await open(partial, "wx", 0o600);
  try {
    await pipeline(source, cipher, async function* (encrypted) {
      yield header;
      for await (const chunk of encrypted) yield chunk;
      yield cipher.getAuthTag();
    }, file.createWriteStream());
    await sourceCompleted; // never publish an archive from an unsuccessful dump
    const complete = await open(partial, "r+");
    try {
      requireSafe((await complete.stat()).size > headerLength + tagLength, "Empty archive.");
      await complete.sync();
    } finally { await complete.close(); }
    await link(partial, output); // exclusive publish, never replace existing output
  } finally {
    await file.close().catch(() => undefined);
    await unlink(partial).catch(() => undefined);
  }
}
export async function decryptCheckpoint(input: string, output: string, key: Buffer) {
  await privateDirectory(dirname(input));
  await privateDirectory(dirname(output));
  const source = await open(input, "r");
  const partial = join(dirname(output), ".restore-" + randomUUID() + ".partial");
  let target: Awaited<ReturnType<typeof open>> | undefined;
  try {
    const info = await source.stat();
    requireSafe(info.isFile() && owned(info) && info.size > headerLength + tagLength, "Invalid private encrypted checkpoint.");
    const header = Buffer.alloc(headerLength);
    const tag = Buffer.alloc(tagLength);
    requireSafe((await source.read(header, 0, header.length, 0)).bytesRead === header.length && header.subarray(0, magic.length).equals(magic), "Unknown checkpoint format.");
    requireSafe((await source.read(tag, 0, tag.length, info.size - tagLength)).bytesRead === tag.length, "Missing authentication tag.");
    const decipher = createDecipheriv("aes-256-gcm", key, header.subarray(magic.length));
    decipher.setAAD(header);
    decipher.setAuthTag(tag);
    target = await open(partial, "wx", 0o600);
    // No plaintext archive is published before the entire GCM tag verifies.
    await pipeline(source.createReadStream({start: headerLength, end: info.size - tagLength - 1}), decipher, target.createWriteStream());
    const complete=await open(partial,"r+");
    try { await complete.sync(); } finally { await complete.close(); }
    await link(partial, output);
  } finally {
    await target?.close().catch(() => undefined);
    await source.close().catch(() => undefined);
    if (target) await unlink(partial).catch(() => undefined);
  }
}
