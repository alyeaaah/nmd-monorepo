import { Router, type Request, type Response, type NextFunction } from "express";
import { createNewsTopicSchema, newsTopicListQuerySchema, newsTopicIdSchema, updateNewsTopicSchema } from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { readCookie, SESSION_COOKIE, verifySession } from "../auth/session";
import { NewsTopicError, newsTopicsService } from "./news-topics.service";

export const newsTopicsRouter = Router();
function session(req: Request) {
  const raw = readCookie(req,SESSION_COOKIE);
  const claims = raw ? verifySession(raw) : null;
  return claims?.interactive && claims.userId === req.authContext?.user.id ? claims : null;
}
function handle(error: unknown,res: Response,next: NextFunction) {
  if (error instanceof NewsTopicError) return res.status(error.status).json({error:error.message});
  return next(error);
}

newsTopicsRouter.get("/",requirePermissions("news.view"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const parsed=newsTopicListQuerySchema.safeParse(req.query);
  if(!parsed.success) return res.status(400).json({error:"Validation failed",issues:parsed.error.issues});
  if(parsed.data.status==="all" && !req.authContext?.permissions.includes("news.publish"))
    return res.status(403).json({error:"Publisher permission required for all topics"});
  try { return res.json(await newsTopicsService.list(parsed.data)); }
  catch(error){return handle(error,res,next);}
});
newsTopicsRouter.post("/",requirePermissions("news.publish"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const claims=session(req);
  if(!claims)return res.status(403).json({error:"Interactive publishing session required"});
  const parsed=createNewsTopicSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:"Validation failed",issues:parsed.error.issues});
  try {
    const data=await newsTopicsService.create(parsed.data,claims);
    return res.status(201).json({data});
  }catch(error){return handle(error,res,next);}
});
newsTopicsRouter.put("/:id",requirePermissions("news.publish"),async(req,res,next)=>{
  res.setHeader("Cache-Control","private, no-store");
  const claims=session(req);
  if(!claims)return res.status(403).json({error:"Interactive publishing session required"});
  const id=newsTopicIdSchema.safeParse(req.params.id), parsed=updateNewsTopicSchema.safeParse(req.body);
  if(!id.success||!parsed.success)return res.status(400).json({error:"Validation failed"});
  try {
    const data=await newsTopicsService.update(id.data,parsed.data,claims);
    return res.json({data});
  }catch(error){return handle(error,res,next);}
});
