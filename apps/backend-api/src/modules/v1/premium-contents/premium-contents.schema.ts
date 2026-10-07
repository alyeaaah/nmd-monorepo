export {
  createPremiumContentRequestSchema as createPremiumContentSchema,
  premiumContentIdParamSchema,
  premiumContentListQuerySchema,
  publishPremiumContentRequestSchema as publishPremiumContentSchema,
  updatePremiumContentRequestSchema as updatePremiumContentSchema,
} from "@repo/shared-schema";
export type {
  CreatePremiumContentRequest as CreatePremiumContentDto,
  PremiumContentListQuery,
  PublishPremiumContentRequest as PublishPremiumContentDto,
  UpdatePremiumContentRequest as UpdatePremiumContentDto,
} from "@repo/shared-schema";
