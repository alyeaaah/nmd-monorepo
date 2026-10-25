import { timingSafeEqual } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

// Called by apps/backend-api after admin writes, or manually:
//   curl -X POST https://<site>/api/revalidate -H "x-revalidate-secret: $REVALIDATE_SECRET" \
//        -H "Content-Type: application/json" -d '{"tags":["news"]}'
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  tags: z.array(z.string().min(1).max(100)).max(50).default([]),
  paths: z.array(z.string().startsWith("/").max(300)).max(50).default([]),
});

function authorized(request: Request) {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected || expected.length < 32) return false;
  const got = Buffer.from(request.headers.get("x-revalidate-secret") ?? "");
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}

export async function POST(request: Request) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return Response.json({ error: "Invalid body", issues: parsed.error.issues }, { status: 400 });
  }

  const { tags, paths } = parsed.data;
  tags.forEach((tag) => revalidateTag(tag));
  paths.forEach((path) => revalidatePath(path));
  return Response.json({ revalidated: { tags, paths }, at: Date.now() });
}
