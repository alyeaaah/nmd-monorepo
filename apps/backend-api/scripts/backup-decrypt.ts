// Operator-only: decrypt to private scratch; never automatically restore a DB.
import { isAbsolute } from "node:path";
import { decryptCheckpoint, readBackupKey } from "./backup-format";
async function main() {
  const [input, output] = process.argv.slice(2);
  if (!input || !output || !isAbsolute(input) || !isAbsolute(output) || !process.env.BACKUP_KEY_FILE) {
    throw new Error("Absolute input/output paths and BACKUP_KEY_FILE required.");
  }
  const key = await readBackupKey(process.env.BACKUP_KEY_FILE);
  try {
    await decryptCheckpoint(input, output, key);
    console.log("Checkpoint authenticated; private restore file ready for isolated verification.");
  } finally { key.fill(0); }
}
main().catch(() => { console.error("Checkpoint authentication or private output failed; no unauthenticated output published."); process.exitCode = 1; });
