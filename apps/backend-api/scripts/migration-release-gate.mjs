import {pathToFileURL} from "node:url";

/** Pure fail-closed release request validation. No database/network access. */
export function validateMigrationRequest(env) {
  if (env.GITHUB_EVENT_NAME !== "workflow_dispatch") throw new Error("Database migration is manual only.");
  const ref = {staging:"refs/heads/staging",production:"refs/heads/main"}[env.TARGET_ENVIRONMENT];
  if (!ref || env.GITHUB_REF !== ref) throw new Error("Selected environment does not match the approved branch.");
  if (!["bootstrap","upgrade"].includes(env.TARGET_MODE)) throw new Error("Expected explicit bootstrap or upgrade mode.");
  if (!/^[a-f0-9]{40}$/.test(env.EXPECTED_COMMIT??"") || env.EXPECTED_COMMIT!==env.GITHUB_SHA)
    throw new Error("Reviewed SHA does not match the selected commit.");
  // This is an operator attestation, not independent proof of a backup.
  // Restrict to opaque labels: never echo paths, URLs, keys or connection strings.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{7,127}$/.test(env.PRIVATE_CHECKPOINT??""))
    throw new Error("Private verified checkpoint receipt must be an opaque identifier.");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {validateMigrationRequest(process.env);console.log("Release request guard passed; environment approval and preflight still required.");}
  catch (error) {console.error(error.message);process.exitCode=1;}
}
