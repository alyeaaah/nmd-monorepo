import type {Request,Response,NextFunction} from "express";
import {Router} from "express";
import {generateNewsSuggestionSchema,applyNewsSuggestionSchema,newsPreviewIdParamSchema} from "@repo/shared-schema";
import {z} from "zod";
import {readCookie,SESSION_COOKIE,verifySession} from "../auth/session";
import {requirePermissions} from "../../../middlewares/require-auth";
import {NewsAiProvenanceError} from "./news-ai-provenance";
import {NewsServiceError} from "./news.service";
import {MediaRegistryError} from "../media/media-registry.service";
import {newsSuggestionService,NewsSuggestionError,type NewsSuggestionService} from "./news-suggestions.service";

export function privateSuggestionHeaders(_req:Request,res:Response,next:NextFunction){
  res.setHeader("Cache-Control","private, no-store, max-age=0");
  res.setHeader("Pragma","no-cache");
  res.setHeader("X-Robots-Tag","noindex, nofollow, noarchive");
  res.vary("Cookie");res.vary("Authorization");next();
}
const authorization=requirePermissions("news.generate","news.update");
const idSchema=z.string().uuid();
function context(req:Request,res:Response,includeSuggestionId=false){
  const id=newsPreviewIdParamSchema.safeParse(req.params.id);
  const suggestionId=idSchema.safeParse(req.params.suggestionId);
  if(!id.success || (includeSuggestionId&&!suggestionId.success)){
    res.status(400).json({error:"Invalid story or suggestion ID"});return;
  }
  const token=readCookie(req,SESSION_COOKIE);
  const session=token?verifySession(token):null;
  if(!session?.interactive || session.userId!==req.authContext?.user.id){
    res.status(403).json({error:"An interactive staff session is required"});return;
  }
  return {id:BigInt(id.data),session,suggestionId:suggestionId.success?suggestionId.data:""};
}
function error(err:unknown,res:Response,next:NextFunction){
  if(err instanceof NewsSuggestionError || err instanceof NewsAiProvenanceError ||
      err instanceof NewsServiceError || err instanceof MediaRegistryError){
    if(err.status===429)res.setHeader("Retry-After","60");
    return res.status(err.status).json({error:err.message});
  }
  return next(err);
}
/** Same route factory is mounted by production and by the isolated fake-provider fixture. */
export function createNewsSuggestionsRouter(service:NewsSuggestionService=newsSuggestionService){
  const router=Router();
  router.use("/:id/suggestions",privateSuggestionHeaders);
  router.post("/:id/suggestions",authorization,async(req,res,next)=>{
    try{
      const ctx=context(req,res);if(!ctx)return;
      const payload=generateNewsSuggestionSchema.safeParse(req.body);
      if(!payload.success)return res.status(400).json({error:"Invalid suggestion request"});
      const result=await service.generate(ctx.id,ctx.session,payload.data);
      return res.status(result.replayed?200:201).json({data:result.data});
    }catch(err){return error(err,res,next);}
  });
  router.get("/:id/suggestions/:suggestionId",authorization,async(req,res,next)=>{
    try{
      const ctx=context(req,res,true);if(!ctx)return;
      return res.json({data:await service.preview(ctx.id,ctx.session,ctx.suggestionId)});
    }catch(err){return error(err,res,next);}
  });
  router.post("/:id/suggestions/:suggestionId/apply",authorization,async(req,res,next)=>{
    try{
      const ctx=context(req,res,true);if(!ctx)return;
      const payload=applyNewsSuggestionSchema.safeParse(req.body);
      if(!payload.success)return res.status(400).json({error:"Invalid suggestion selection"});
      return res.json({data:await service.apply(ctx.id,ctx.session,ctx.suggestionId,payload.data)});
    }catch(err){return error(err,res,next);}
  });
  router.delete("/:id/suggestions/:suggestionId",authorization,async(req,res,next)=>{
    try{
      const ctx=context(req,res,true);if(!ctx)return;
      if(Object.keys(req.body??{}).length)return res.status(400).json({error:"Discard accepts no body"});
      return res.json({data:await service.discard(ctx.id,ctx.session,ctx.suggestionId)});
    }catch(err){return error(err,res,next);}
  });
  return router;
}
