import type { Prisma } from "../../../generated/prisma/client";

// Shared by public lists, latest, detail and category membership. Neither
// historical publication nor active status implies general-catalog review.
export const publicCatalogScope = {
  deletedAt: null,
  isActive: true,
  publicationStatus: "PUBLISHED",
  catalogEligible: true,
  category: { is: { status: true, deletedAt: null } },
} satisfies Prisma.ProductWhereInput;
