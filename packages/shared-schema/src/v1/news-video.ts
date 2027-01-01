import { z } from "zod";

/** Never accept an iframe URL or caller-provided embed HTML. The renderer
 * constructs a fixed provider-origin URL from a vetted identifier. */
export const newsVideoIdSchema = z.string().regex(/^[A-Za-z0-9_-]{11}$/, "Enter a YouTube video identifier");
const httpsImage = z.string().max(2048).url().refine(value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash &&
      !/[\\\u0000-\u0020\u007f]/.test(value);
  } catch { return false; }
}, "Use an HTTPS poster without credentials, port or fragment");
const meaningful = (value: string) => /[\p{L}\p{N}]/u.test(value.trim());
const language = z.string().min(2).max(35).regex(/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/, "Use a caption language tag");
const text = (max: number) => z.string().trim().max(max).refine(value => meaningful(value) && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), "Provide readable plain text");

const posterSchema = z.object({ url: httpsImage, altText: text(300) }).strict();
const captionTrackSchema = z.object({
  language,
  // A human editor verifies the captions on the provider, no network lookup
  // or claim that a syntactically valid identifier guarantees playback.
  verified: z.boolean(),
}).strict();

export const newsVideoDraftSchema = z.object({
  contractVersion: z.literal(1),
  provider: z.literal("youtube"),
  videoId: newsVideoIdSchema.optional(),
  poster: posterSchema.optional(),
  captionTrack: captionTrackSchema.optional(),
  transcript: text(20000).optional(),
}).strict();
export type NewsVideoDraft = z.infer<typeof newsVideoDraftSchema>;

export const newsVideoPublishedSchema = newsVideoDraftSchema.extend({
  videoId: newsVideoIdSchema,
  poster: posterSchema,
  captionTrack: captionTrackSchema.extend({ verified: z.literal(true) }),
  transcript: text(20000),
});
export type NewsVideoPublished = z.infer<typeof newsVideoPublishedSchema>;

/** Construct the only reviewed embed endpoint. Do not load it without an
 * explicit reader/editor action; no autoplay or caller-provided URL. */
export function newsVideoEmbedUrl(raw: unknown): string | null {
  const parsed = newsVideoDraftSchema.safeParse(raw);
  if (!parsed.success || !parsed.data.videoId) return null;
  const url = new URL("https://www.youtube-nocookie.com/embed/" + parsed.data.videoId);
  url.searchParams.set("autoplay", "0");
  if (parsed.data.captionTrack?.language) {
    url.searchParams.set("cc_load_policy", "1");
    url.searchParams.set("cc_lang_pref", parsed.data.captionTrack.language);
  }
  return url.toString();
}
