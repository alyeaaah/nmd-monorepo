import { z } from "zod";

/** Allowlisted, aggregate-only discovery events. There is deliberately no
 * search term, URL, referrer, article/account ID, session ID or timestamp. */
export const discoveryReferralSourceSchema = z.enum([
  "search",
  "section",
  "homepage_lead",
]);
export const discoveryEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("search_completed") }).strict(),
  z.object({ type: z.literal("search_empty") }).strict(),
  z
    .object({
      type: z.literal("article_open"),
      source: discoveryReferralSourceSchema,
    })
    .strict(),
]);
export type DiscoveryEvent = z.infer<typeof discoveryEventSchema>;
export type DiscoveryReferralSource = z.infer<
  typeof discoveryReferralSourceSchema
>;
