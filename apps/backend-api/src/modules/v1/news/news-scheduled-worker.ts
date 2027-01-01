import { prisma } from "../../../config/prisma";
import { PUBLIC_CACHE_TAGS, revalidatePublicSite } from "../../../lib/public-site-revalidation";
import { newsService } from "./news.service";

export async function runDueNewsReleases() {
  // Bounded candidate enumeration without locking jobs before the story.
  // Only DB clock controls eligibility; each transaction rechecks it.
  const jobs = await prisma.$queryRaw<{ id: string; newsId: bigint }[]>`
    SELECT id,news_id AS "newsId" FROM public.news_scheduled_releases
    WHERE state='PENDING' AND scheduled_for<=clock_timestamp() AND attempts<3
    ORDER BY scheduled_for,id LIMIT 20`;
  let released = 0, failed = 0, skipped = 0;
  for (const job of jobs) {
    try {
      const result = await newsService.runDueSchedule(job.id, job.newsId);
      if (result.outcome === "released") {
        released++;
        console.info(JSON.stringify({ event: "news_schedule_released", lateMs: result.lateMs }));
      } else if (result.outcome === "failed") {
        failed++;
        console.warn(JSON.stringify({ event: "news_schedule_failed", code: result.code }));
      } else skipped++;
    } catch {
      failed++;
      console.error(JSON.stringify({ event: "news_schedule_worker_error" }));
      try { await newsService.recordScheduleFailure(job.id, job.newsId); }
      catch { console.error(JSON.stringify({ event: "news_schedule_retry_record_failed" })); }
    }
  }
  // The release transaction is committed. Cache invalidation never replays
  // approval, publication, or a worker job after an upstream failure.
  const cache = released > 0 ? await revalidatePublicSite([PUBLIC_CACHE_TAGS.news]) : null;
  return { released, failed, skipped, cache };
}
