import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, catalogEnabled, requireCatalogEnabled, CatalogUnavailableError } from "../catalog-settings/catalog-availability";
import Busboy from "busboy";
import { requireAnyPermissions, requirePermissions } from "../../../middlewares/require-auth";
import { env } from "../../../config/env";
import { editorialMediaRegistry, MediaRegistryError } from "./media-registry.service";
import { editorialMediaIdSchema, editorialMediaMetadataSchema, editorialMediaPageSchema, editorialMediaSearchSchema } from "@repo/shared-schema";
import {
  createDirectUploadRequestSchema,
  finalizeDirectUploadRequestSchema,
  type DirectUploadKind,
} from "@repo/shared-schema";
import {
  MediaServiceError,
  mediaService,
  toMediaAssetDto,
} from "./media.service";

export const mediaRouter = Router();

function handleMediaError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof MediaServiceError || err instanceof MediaRegistryError) {
    return res.status(err.status).json({ error: err.message });
  }
  return next(err);
}

/**
 * Parse a single-file multipart upload into memory using busboy. Enforces a
 * hard byte cap so a client cannot exhaust memory before content validation.
 */
function parseSingleFile(
  req: Request,
  maxBytes: number,
): Promise<{ filename: string; buffer: Buffer }> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let fileField = "";
    let filename = "";
    const chunks: Buffer[] = [];
    let total = 0;

    const busboy = Busboy({
      headers: req.headers,
      limits: { files: 1, fileSize: maxBytes },
    });

    busboy.on("file", (fieldname, file, info) => {
      if (fieldname !== "file") {
        settled = true;
        reject(
          new MediaServiceError(400, "A file field named `file` is required"),
        );
        file.resume();
        return;
      }
      if (fileField) {
        settled = true;
        reject(new MediaServiceError(400, "Exactly one file is required"));
        file.resume();
        return;
      }
      fileField = fieldname;
      filename = info.filename;
      file.on("data", (data: Buffer) => {
        total += data.length;
        if (total > maxBytes) {
          settled = true;
          reject(
            new MediaServiceError(
              413,
              `File exceeds ${Math.floor(maxBytes / 1024 / 1024)}MB limit`,
            ),
          );
          file.resume();
          return;
        }
        chunks.push(data);
      });
      file.on("limit", () => {
        settled = true;
        reject(
          new MediaServiceError(
            413,
            `File exceeds ${Math.floor(maxBytes / 1024 / 1024)}MB limit`,
          ),
        );
      });
    });

    busboy.on("field", () => {
      // Ignore any non-file fields (e.g. generated form metadata).
    });

    busboy.on("filesLimit", () => {
      settled = true;
      reject(new MediaServiceError(400, "Exactly one file is required"));
    });

    busboy.on("finish", () => {
      if (settled) return;
      settled = true;
      if (!fileField) {
        reject(
          new MediaServiceError(400, "A file field named `file` is required"),
        );
        return;
      }
      resolve({ filename, buffer: Buffer.concat(chunks) });
    });

    busboy.on("error", (err: Error) => {
      if (settled) return;
      settled = true;
      if (
        err.message.includes("limit") ||
        err.message.includes("maxFileSize")
      ) {
        reject(
          new MediaServiceError(
            413,
            `File exceeds ${Math.floor(maxBytes / 1024 / 1024)}MB limit`,
          ),
        );
        return;
      }
      reject(err);
    });

    req.pipe(busboy);
  });
}

mediaRouter.post(
  "/",
  catalogNoStore,
  requirePermissions("products.update"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { filename, buffer } = await parseSingleFile(
        req,
        env.MEDIA_MAX_BYTES,
      );

      // Multipart upload may have been admitted before a slow request body.
      if (!await catalogEnabled()) throw new CatalogUnavailableError();
      const asset = await mediaService.upload(filename || undefined, buffer);

      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

/**
 * Same permission model as the multipart endpoints above, selected by `kind`.
 * Prefer these: bytes go browser -> Cloudinary directly, so files above the
 * 4.5MB serverless request limit work and no upload occupies a function.
 */
const directUploadPermissions: Record<
  DirectUploadKind,
  ReturnType<typeof requireAnyPermissions>
> = {
  "product-image": requirePermissions("products.update"),
  "news-image": requirePermissions("news.upload"),
  "dosage-form-icon": requireAnyPermissions(
    "products.create",
    "products.update",
  ),
};

function authorizeDirectUploadKind(req: Request, res: Response, next: NextFunction) {
  const kind = (req.body as { kind?: unknown } | undefined)?.kind;
  const guard =
    typeof kind === "string" && Object.prototype.hasOwnProperty.call(directUploadPermissions, kind)
      ? directUploadPermissions[kind as DirectUploadKind]
      : null;
  if (!guard) {
    return res.status(400).json({ error: "Validation failed", issues: ["Unknown upload kind"] });
  }
  return guard(req, res, next);
}

function gateDirectUploadKind(req: Request, res: Response, next: NextFunction) {
  // authorizeDirectUploadKind rejects unknown kinds and establishes permission
  // before this guard. Signed claims are checked independently in the service.
  if (req.body?.kind === "news-image") return next();
  return requireCatalogEnabled(req, res, next);
}

mediaRouter.post(
  "/direct-uploads",
  catalogNoStore,
  authorizeDirectUploadKind,
  gateDirectUploadKind,
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDirectUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      return res.status(201).json({ data: mediaService.createDirectUpload(parsed.data, req.authContext!.user.id) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

mediaRouter.post(
  "/direct-uploads/finalize",
  catalogNoStore,
  authorizeDirectUploadKind,
  gateDirectUploadKind,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = finalizeDirectUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      const asset = await mediaService.finalizeDirectUpload(parsed.data, req.authContext!.user.id);
      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

// Reading usage grants access only to staff already permitted to view news.
// Metadata administration and deletion have distinct asset grants.
const viewMedia = requirePermissions("news.view","media_assets.view");
mediaRouter.get("/assets",viewMedia,async(req,res,next)=>{
  try {
    const q=editorialMediaSearchSchema.safeParse(req.query);
    if(!q.success)return res.status(400).json({error:"Validation failed",issues:q.error.issues});
    return res.json(await editorialMediaRegistry.list(q.data));
  } catch(err){return handleMediaError(err,res,next)}
});
mediaRouter.get("/assets/:id",viewMedia,async(req,res,next)=>{
  try {
    const id=editorialMediaIdSchema.safeParse(req.params.id);
    if(!id.success)return res.status(400).json({error:"Invalid media ID"});
    return res.json({data:await editorialMediaRegistry.get(id.data)});
  } catch(err){return handleMediaError(err,res,next)}
});
mediaRouter.get("/assets/:id/usage",viewMedia,async(req,res,next)=>{
  try {
    const id=editorialMediaIdSchema.safeParse(req.params.id),q=editorialMediaPageSchema.safeParse(req.query);
    if(!id.success||!q.success)return res.status(400).json({error:"Validation failed"});
    return res.json(await editorialMediaRegistry.usage(id.data,q.data));
  } catch(err){return handleMediaError(err,res,next)}
});
mediaRouter.patch("/assets/:id",requirePermissions("news.view","media_assets.update"),async(req,res,next)=>{
  try {
    const id=editorialMediaIdSchema.safeParse(req.params.id),body=editorialMediaMetadataSchema.safeParse(req.body);
    if(!id.success||!body.success)return res.status(400).json({error:"Validation failed"});
    return res.json({data:await editorialMediaRegistry.update(id.data,body.data)});
  } catch(err){return handleMediaError(err,res,next)}
});
mediaRouter.delete("/assets/:id",requirePermissions("news.view","media_assets.delete"),async(req,res,next)=>{
  try {
    const id=editorialMediaIdSchema.safeParse(req.params.id);
    if(!id.success)return res.status(400).json({error:"Invalid media ID"});
    return res.json({data:await editorialMediaRegistry.delete(id.data)});
  } catch(err){return handleMediaError(err,res,next)}
});
