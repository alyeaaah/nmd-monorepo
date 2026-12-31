import type { Prisma } from "../../../generated/prisma/client";

// Shared by public lists, latest, detail and category membership. Neither
// historical publication nor active status implies general-catalog review.
export const publicCatalogScope = {
  deletedAt: null,
  isActive: true,
  publicationStatus: "PUBLISHED",
  catalogEligible: true,
} satisfies Prisma.ProductWhereInput;
