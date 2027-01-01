import { Router, type Request, type Response, type NextFunction } from "express";
import { createNewsAuthorSchema, newsAuthorListQuerySchema, newsAuthorIdSchema, updateNewsAuthorSchema } from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { readCookie, SESSION_COOKIE, verifySession } from "../auth/session";
import { NewsAuthorError, newsAuthorsService } from "./news-authors.service";
import { PUBLIC_CACHE_TAGS, revalidatePublicOnWrite } from "../../../lib/public-site-revalidation";

export const newsAuthorsRouter = Router();
const refresh = revalidatePublicOnWrite(PUBLIC_CACHE_TAGS.news);
function session(req: Request) {
  const raw = readCookie(req,SESSION_COOKIE);
  const claims = raw ? verifySession(raw) : null;
  return claims?.interactive && claims.userId === req.authContext?.user.id ? claims : null;
}
function handle(error: unknown,res: Response,next: NextFunction) {
  if (error instanceof NewsAuthorError) return res.status(error.status).json({error:error.message});
  return next(error);
}

newsAuthorsRouter.get("/",requirePermissions("news.view"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const parsed=newsAuthorListQuerySchema.safeParse(req.query);
  if(!parsed.success) return res.status(400).json({error:"Validation failed",issues:parsed.error.issues});
  if(parsed.data.status==="all" && !req.authContext?.permissions.includes("news.publish"))
    return res.status(403).json({error:"Publisher permission required for all author profiles"});
  try { return res.json(await newsAuthorsService.list(parsed.data)); }
  catch(error){return handle(error,res,next);}
});
newsAuthorsRouter.post("/",requirePermissions("news.publish"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const claims=session(req);
  if(!claims)return res.status(403).json({error:"Interactive publishing session required"});
  const parsed=createNewsAuthorSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Validation failed",issues:parsed.error.issues});
  try {
    const data=await newsAuthorsService.create(parsed.data,claims);
    refresh(req,res,()=>{});
    return res.status(201).json({data});
  }catch(error){return handle(error,res,next);}
});
newsAuthorsRouter.put("/:id",requirePermissions("news.publish"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const claims=session(req);
  if(!claims)return res.status(403).json({error:"Interactive publishing session required"});
  const id=newsAuthorIdSchema.safeParse(req.params.id), parsed=updateNewsAuthorSchema.safeParse(req.body);
  if(!id.success||!parsed.success)return res.status(400).json({error:"Validation failed"});
  try {
    const data=await newsAuthorsService.update(id.data,parsed.data,claims);
    refresh(req,res,()=>{});
    return res.json({data});
  }catch(error){return handle(error,res,next);}
});
