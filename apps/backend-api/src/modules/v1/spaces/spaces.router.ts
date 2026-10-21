import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  decideSpaceMemberSchema,
  inviteSpaceMembersSchema,
  removeSpaceMemberSchema,
  spaceCandidateQuerySchema,
  spaceIdSchema,
  spaceInputSchema,
  spaceListQuerySchema,
  spaceMemberListQuerySchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  SpaceServiceError,
  spacesService,
  toSpaceDto,
  toSpaceMemberDto,
} from "./spaces.service";

export const spacesRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof SpaceServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  return next(err);
}

function parseId(value: string | undefined, res: Response) {
  const parsed = spaceIdSchema.safeParse(value);
  if (!parsed.success) validationError(res, parsed.error.issues);
  return parsed.success ? parsed.data : null;
}

spacesRouter.get(
  "/",
  requirePermissions("space_management.view"),
  async (req, res, next) => {
    try {
      const query = spaceListQuerySchema.safeParse(req.query);
      if (!query.success) return validationError(res, query.error.issues);
      const result = await spacesService.list(query.data);
      return res.json({
        data: result.spaces,
        meta: {
          page: query.data.page,
          pageSize: query.data.pageSize,
          total: result.total,
        },
      });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.post(
  "/",
  requirePermissions("space_management.create"),
  async (req, res, next) => {
    try {
      const input = spaceInputSchema.safeParse(req.body);
      if (!input.success) return validationError(res, input.error.issues);
      const space = await spacesService.create(
        input.data,
        req.authContext!.user.id,
      );
      return res.status(201).json({ data: toSpaceDto(space) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.get(
  "/:id/members",
  requirePermissions("space_members.view"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      const query = spaceMemberListQuerySchema.safeParse(req.query);
      if (!query.success) return validationError(res, query.error.issues);
      const result = await spacesService.listMembers(id, query.data);
      return res.json({
        data: result.members,
        meta: {
          page: query.data.page,
          pageSize: query.data.pageSize,
          total: result.total,
        },
      });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.get(
  "/:id/candidates",
  requirePermissions("space_members.view"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      const query = spaceCandidateQuerySchema.safeParse(req.query);
      if (!query.success) return validationError(res, query.error.issues);
      const result = await spacesService.candidates(id, query.data);
      return res.json({
        data: result.candidates,
        meta: { total: result.total },
      });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.get(
  "/:id/members/:membershipId",
  requirePermissions("space_members.view"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      const membershipId = parseId(req.params.membershipId, res);
      if (!id || !membershipId) return;
      const member = await spacesService.getMember(id, membershipId);
      return res.json({ data: toSpaceMemberDto(member) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.post(
  "/:id/invitations",
  requirePermissions("space_members.update"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      const input = inviteSpaceMembersSchema.safeParse(req.body);
      if (!input.success) return validationError(res, input.error.issues);
      const result = await spacesService.invite(
        id,
        input.data,
        req.authContext!.user.id,
      );
      return res.status(201).json({ data: result });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.patch(
  "/:id/members/:membershipId/decision",
  requirePermissions("space_members.update"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      const membershipId = parseId(req.params.membershipId, res);
      if (!id || !membershipId) return;
      const input = decideSpaceMemberSchema.safeParse(req.body);
      if (!input.success) return validationError(res, input.error.issues);
      const member = await spacesService.decide(
        id,
        membershipId,
        input.data,
        req.authContext!.user.id,
      );
      return res.json({ data: toSpaceMemberDto(member) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.delete(
  "/:id/members/:membershipId",
  requirePermissions("space_members.update"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      const membershipId = parseId(req.params.membershipId, res);
      if (!id || !membershipId) return;
      const input = removeSpaceMemberSchema.safeParse(req.body ?? {});
      if (!input.success) return validationError(res, input.error.issues);
      await spacesService.removeMember(
        id,
        membershipId,
        input.data,
        req.authContext!.user.id,
      );
      return res.json({ data: { id: membershipId, removed: true } });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.get(
  "/:id",
  requirePermissions("space_management.view"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      return res.json({ data: toSpaceDto(await spacesService.get(id)) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.patch(
  "/:id",
  requirePermissions("space_management.update"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      const input = spaceInputSchema.safeParse(req.body);
      if (!input.success) return validationError(res, input.error.issues);
      const space = await spacesService.update(
        id,
        input.data,
        req.authContext!.user.id,
      );
      return res.json({ data: toSpaceDto(space) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

spacesRouter.delete(
  "/:id",
  requirePermissions("space_management.delete"),
  async (req, res, next) => {
    try {
      const id = parseId(req.params.id, res);
      if (!id) return;
      await spacesService.remove(id, req.authContext!.user.id);
      return res.json({ data: { id, deleted: true } });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);
