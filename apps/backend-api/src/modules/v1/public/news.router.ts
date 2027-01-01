import { readPublicBreakingPlacement, setBreakingNoStore } from "../news/news-breaking.service";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { newsSlugLookupSchema, newsAuthorSlugSchema, publicNewsAuthorListQuerySchema, newsTopicSlugSchema, publicNewsTopicListQuerySchema, publicTopicEligibilityQuerySchema, publicNewsListQuerySchema } from "@repo/shared-schema";
import { newsIdParamSchema } from "../news/news.schema";
import {
  newsService,
  toNewsDto,
  toNewsListItemDto,
} from "../news/news.service";

export const publicNewsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

publicNewsRouter.get("/breaking", async (_req, res, next) => {
  setBreakingNoStore(res);
  try { return res.json({ data: await readPublicBreakingPlacement() }); }
  catch (err) { return next(err); }
});

publicNewsRouter.get(
  "/lead",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const news = await newsService.getHomepageLead();
      return res.json({ data: news ? toNewsDto(news) : null });
    } catch (err) {
      return next(err);
    }
  },
);

publicNewsRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = publicNewsListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      if(parsed.data.q){
        setBreakingNoStore(res);
      }

      // Return the approved list projection only. Never log full records or reader queries.
      const { news, total } = await newsService.findPublicPage(parsed.data);
      return res.json({
        data: news.map(toNewsListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });

    } catch (err) {
      return next(err);
    }
  },
);

// No-store: previously public identities or withdrawn articles must not
// reappear via an upstream/shared cache after an editorial visibility change.
publicNewsRouter.get("/authors", async (req,res,next)=>{
  setBreakingNoStore(res);
  const query=publicNewsAuthorListQuerySchema.safeParse(req.query);
  if(!query.success)return validationError(res,query.error.issues);
  try{return res.json(await newsService.findPublicAuthorProfiles(query.data));}
  catch(error){return next(error);}
});
publicNewsRouter.get("/authors/:slug/profile", async (req,res,next)=>{
  setBreakingNoStore(res);
  const slug=newsAuthorSlugSchema.safeParse(req.params.slug);
  if(!slug.success)return res.status(404).json({error:"Author not found"});
  try{
    const data=await newsService.findPublicAuthorProfile(slug.data);
    return data?res.json({data}):res.status(404).json({error:"Author not found"});
  }catch(error){return next(error);}
});
publicNewsRouter.get("/authors/:slug", async (req,res,next)=>{
  setBreakingNoStore(res);
  const slug=newsAuthorSlugSchema.safeParse(req.params.slug),query=publicNewsAuthorListQuerySchema.safeParse(req.query);
  if(!slug.success)return res.status(404).json({error:"Author not found"});
  if(!query.success)return validationError(res,query.error.issues);
  try {
    const archive=await newsService.findPublicAuthorArchive(slug.data,query.data);
    return archive?res.json(archive):res.status(404).json({error:"Author not found"});
  } catch(error){return next(error);}
});

// Fresh visibility checks keep withdrawn stories and retired topic links
// out of archives and discovery even with an older public article cache.
publicNewsRouter.get("/topics",async(req,res,next)=>{
  setBreakingNoStore(res);
  const query=publicNewsTopicListQuerySchema.safeParse(req.query);
  if(!query.success)return validationError(res,query.error.issues);
  try{return res.json(await newsService.findPublicTopics(query.data));}
  catch(error){return next(error);}
});
publicNewsRouter.get("/topics/eligibility/check",async(req,res,next)=>{
  setBreakingNoStore(res);
  const query=publicTopicEligibilityQuerySchema.safeParse(req.query);
  if(!query.success)return validationError(res,query.error.issues);
  try{return res.json({data:await newsService.findActiveTopicSlugs(query.data.slugs)});}
  catch(error){return next(error);}
});
publicNewsRouter.get("/topics/:slug",async(req,res,next)=>{
  setBreakingNoStore(res);
  const slug=newsTopicSlugSchema.safeParse(req.params.slug),query=publicNewsTopicListQuerySchema.safeParse(req.query);
  if(!slug.success)return res.status(404).json({error:"Topic not found"});
  if(!query.success)return validationError(res,query.error.issues);
  try{const archive=await newsService.findPublicTopicArchive(slug.data,query.data);
    return archive?res.json(archive):res.status(404).json({error:"Topic not found"});}
  catch(error){return next(error);}
});

publicNewsRouter.get(
  "/slug/:slug",
  async (req: Request, res: Response, next: NextFunction) => {
    // Never allow a stale detail response to survive withdrawal or correction.
    setBreakingNoStore(res);
    try {
      const slug = req.params.slug;
      if (!newsSlugLookupSchema.safeParse(slug).success) return res.status(404).json({ error: "News not found" });

      const news = await newsService.findPublicBySlug(slug);
      if (!news) return res.status(404).json({ error: "News not found" });

      return res.json({ data: toNewsDto(news) });
    } catch (err) {
      return next(err);
    }
  },
);

publicNewsRouter.get(
  "/:id",
  async (req: Request, res: Response, next: NextFunction) => {
    // Never allow a stale detail response to survive withdrawal or correction.
    setBreakingNoStore(res);
    try {
      const parsedId = newsIdParamSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const news = await newsService.findPublicById(parsedId.data);
      if (!news) return res.status(404).json({ error: "News not found" });

      return res.json({ data: toNewsDto(news) });
    } catch (err) {
      return next(err);
    }
  },
);
