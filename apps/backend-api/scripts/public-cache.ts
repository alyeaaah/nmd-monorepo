import {
  checkPublicSiteRevalidation,
  PUBLIC_CACHE_TAGS,
  revalidatePublicSite,
} from "../src/lib/public-site-revalidation";

async function main() {
  const [command, tag, ...extra] = process.argv.slice(2);
  if (
    extra.length ||
    (command === "check"
      ? tag !== undefined
      : command !== "refresh" || (tag !== "news" && tag !== "products"))
  ) {
    console.error("Usage: cache:check | cache:refresh news|products");
    process.exitCode = 2;
    return;
  }
  const outcome =
    command === "check"
      ? await checkPublicSiteRevalidation()
      : await revalidatePublicSite([
          PUBLIC_CACHE_TAGS[tag as "news" | "products"],
        ]);
  console.log(JSON.stringify({ operation: command, outcome }));
  process.exitCode = outcome === "revalidated" ? 0 : 1;
}
void main().catch(() => {
  console.error("Public cache command failed");
  process.exitCode = 1;
});
