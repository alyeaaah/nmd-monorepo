export {
  createNewsRequestSchema as createNewsSchema,
  newsIdParamSchema,
  newsListQuerySchema,
  publishNewsRequestSchema as publishNewsSchema,
  updateNewsRequestSchema as updateNewsSchema,
} from "@repo/shared-schema";
export type {
  CreateNewsRequest as CreateNewsDto,
  NewsListQuery,
  PublishNewsRequest as PublishNewsDto,
  UpdateNewsRequest as UpdateNewsDto,
} from "@repo/shared-schema";
