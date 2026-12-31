// Dry-run counts only by default. Explicit --apply is the only write mode.
async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && !["--apply", "--check"].includes(args[0]))) {
    console.error("Usage: pnpm --filter backend-api news:backfill-excerpts [--apply|--check]");
    process.exitCode = 2;
    return;
  }
  const { prisma } = await import("../src/config/prisma");
  try {
    const { backfillNewsExcerpts } = await import("../src/lib/news-excerpt-backfill");
    const report = await backfillNewsExcerpts(args[0] === "--apply");
    console.log(JSON.stringify({ mode: args[0] ?? "dry-run", ...report }));
    if ((args[0] === "--check" || args[0] === "--apply") && report.remaining !== 0) process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
void main().catch(() => {
  // Keep DB URLs, raw bodies and provider/driver details out of logs.
  console.error("Excerpt backfill failed; verify the authorized database, migration and writer quiescence.");
  process.exitCode = 1;
});
