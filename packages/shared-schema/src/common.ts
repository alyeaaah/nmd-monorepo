import { z } from "zod";

export const apiErrorDtoSchema = z.object({
  error: z.string(),
  issues: z.unknown().optional()
});

export function dataResponseSchema<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return z.object({
    data: schema
  });
}

export const isoDateStringSchema = z.string().datetime();
