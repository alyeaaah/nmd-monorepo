import { z } from "zod";

export const productTypeSchema = z.enum(["internal", "external"]);

// Accepts `?type=internal,external` or repeated `?type=a&type=b`.
export const productTypeFilterSchema = z.preprocess(
  (value) => {
    if (value === undefined || value === "") return undefined;
    const values = (Array.isArray(value) ? value : [value]).flatMap((item) =>
      typeof item === "string" ? item.split(",") : [item],
    );
    return [
      ...new Set(
        values.map((item) => (typeof item === "string" ? item.trim() : item)),
      ),
    ];
  },
  z.array(productTypeSchema).min(1).optional(),
);

// Product lists default to internal-only when no type is sent.
export const productTypeListQuerySchema = productTypeFilterSchema.transform(
  (value) => value ?? ["internal" as const],
);

export type ProductType = z.infer<typeof productTypeSchema>;
