import "dotenv/config";
import { runDueNewsReleases } from "../modules/v1/news/news-scheduled-worker";
import { prisma } from "../config/prisma";

async function main() {
  // This command has no public route. Operators must run it using the
  // configured restricted backend database login; no owner connection.
  const [role] = await prisma.$queryRaw<{ safe: boolean }[]>`
    SELECT NOT rolsuper AND NOT rolbypassrls AND NOT EXISTS(
      SELECT 1 FROM pg_class c WHERE c.relnamespace='public'::regnamespace
      AND c.relkind IN ('r','p') AND pg_has_role(r.oid,c.relowner,'MEMBER')
    ) AS safe FROM pg_roles r WHERE rolname=current_user`;
  if (!role?.safe) throw new Error("Restricted runtime role required");
  const result = await runDueNewsReleases();
  console.info(JSON.stringify({ event: "news_schedule_run", ...result }));
  if (result.failed > 0 || result.cache === "failed") process.exitCode = 1;
}
main().catch(() => { console.error(JSON.stringify({ event: "news_schedule_run_failed" })); process.exitCode=1; })
  .finally(() => prisma.$disconnect());
