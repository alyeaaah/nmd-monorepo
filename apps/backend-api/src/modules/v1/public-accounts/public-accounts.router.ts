import { Router, type Request, type Response, type NextFunction } from "express";
import { z } from "zod";
import { publicAccountDecisionSchema, publicAccountListQuerySchema } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { requireAdmin } from "../../../middlewares/require-admin";
import { resolveAuthContext, resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import { ADMIN_ROLE_NAME, SUPER_ADMIN_ROLE_NAME } from "../roles/roles.service";
import { readSessionToken, verifySession } from "../auth/session";
import type { Prisma } from "../../../generated/prisma/client";

export const adminPublicAccountsRouter = Router();
export const publicAccountRouter = Router();
const selectAccount = {
  id: true, name: true, email: true, emailVerifiedAt: true,
  publicAccountStatus: true, createdAt: true,
} satisfies Prisma.UserSelect;
type Account = Prisma.UserGetPayload<{ select: typeof selectAccount }>;
type Decision = { actorId: string; status: "PENDING" | "APPROVED" | "REJECTED"; decidedAt: Date } | null;
function serialize(account: Account, decision: Decision) {
  return { id: account.id, name: account.name, email: account.email,
    emailVerifiedAt: account.emailVerifiedAt?.toISOString() ?? null,
    status: account.publicAccountStatus, createdAt: account.createdAt.toISOString(),
    decision: decision && { actorId: decision.actorId, status: decision.status, decidedAt: decision.decidedAt.toISOString() },
  };
}
function noStore(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  return next();
}
function interactiveAdmin(req: Request, res: Response, next: NextFunction) {
  const token = readSessionToken(req);
  const claims = token && verifySession(token);
  if (!req.authContext?.staffEligible || !claims || !claims.interactive ||
    claims.userId !== req.authContext.user.id) {
    return res.status(403).json({error: "An interactive administrator session is required"});
  }
  return next();
}

adminPublicAccountsRouter.use(noStore, requireAdmin, interactiveAdmin);
adminPublicAccountsRouter.get("/", async (req, res, next) => {
  try {
    const query = publicAccountListQuerySchema.safeParse(req.query);
    if (!query.success) return res.status(400).json({error:"Invalid review filters"});
    const {status, page} = query.data;
    const pageSize = 25;
    const where = { publicAccountStatus: status };
    const data = await prisma.$transaction(async tx => {
      const [accounts, total] = await Promise.all([
        tx.user.findMany({ where, select: selectAccount, orderBy:[{createdAt:"asc"},{id:"asc"}], skip:(page-1)*pageSize, take:pageSize }),
        tx.user.count({where}),
      ]);
      const decisions = await tx.publicAccountDecision.findMany({where:{userId:{in:accounts.map(a=>a.id)}}});
      const byUser = new Map(decisions.map(d=>[d.userId,d]));
      return {data:accounts.map(a=>serialize(a,byUser.get(a.id)??null)),total,page,pageSize};
    }, {isolationLevel:"RepeatableRead"});
    return res.json({data});
  } catch (error) { return next(error); }
});

adminPublicAccountsRouter.post("/:id/decision", async (req, res, next) => {
  try {
    const id = z.string().uuid().safeParse(req.params.id);
    const decision = publicAccountDecisionSchema.safeParse(req.body);
    if (!id.success || !decision.success) return res.status(400).json({error:"Invalid account decision"});
    const actorId = req.authContext!.user.id;
    const tokenVersion = req.authContext!.user.tokenVersion;
    if (id.data === actorId) return res.status(403).json({error:"An administrator cannot review their own account"});
    const result = await runInTransaction(async tx => {
      // Recheck the human administrator inside the transaction as well. A stale
      // permission cached before a staff disable cannot grant review authority.
      const actor = await resolveAuthContextForUserId(actorId, tx);
      if (!actor?.staffEligible || actor.user.tokenVersion !== tokenVersion ||
        !actor.roleNames.some(role => role === ADMIN_ROLE_NAME || role === SUPER_ADMIN_ROLE_NAME)) {
        return {code:403,error:"Administrator access is no longer available"} as const;
      }
      const existing = await tx.user.findUnique({where:{id:id.data}, select:selectAccount});
      if (!existing?.publicAccountStatus) return {code:404,error:"Public account not found"} as const;
      if (existing.publicAccountStatus === decision.data.status) {
        const prior = await tx.publicAccountDecision.findUnique({where:{userId:id.data}});
        if (!prior) return {code:409,error:"Review history is missing; contact an administrator"} as const;
        return {code:200,data:serialize(existing,prior)} as const;
      }
      if (existing.publicAccountStatus !== "PENDING") return {code:409,error:"Account already reviewed; refresh the queue"} as const;
      if (decision.data.status === "APPROVED" && !existing.emailVerifiedAt) return {code:409,error:"Email must be verified before approval"} as const;
      const changed = await tx.user.updateMany({where:{
        id:id.data, publicAccountStatus:"PENDING",
        ...(decision.data.status === "APPROVED" ? { emailVerifiedAt: { not: null } } : {}),
      },data:{publicAccountStatus:decision.data.status}});
      if (changed.count !== 1) return {code:409,error:"Account changed; refresh the queue"} as const;
      const entry = await tx.publicAccountDecision.create({data:{userId:id.data,actorId,status:decision.data.status}});
      const user = await tx.user.findUniqueOrThrow({where:{id:id.data},select:selectAccount});
      return {code:200,data:serialize(user,entry)} as const;
    }, {isolationLevel:"Serializable"});
    return "error" in result ? res.status(result.code).json({error:result.error}) : res.json({data:result.data});
  } catch (error) { return next(error); }
});

// Explicit public-account boundary: never treat "authenticated" alone as an
// approval. Keep /auth/me available for status and independent staff sessions.
export async function requireApprovedPublicAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const context = await resolveAuthContext(req);
    if (!context) return res.status(401).json({error:"Sign in to continue"});
    if (context.user.publicAccountStatus !== "APPROVED" || !context.user.emailVerifiedAt) {
      return res.status(403).json({error:"Your public account is not approved"});
    }
    return next();
  } catch (error) { return next(error); }
}
publicAccountRouter.get("/", noStore, requireApprovedPublicAccount, (req,res) => {
  const {id,name,email} = req.authContext!.user;
  return res.json({data:{id,name,email}});
});
