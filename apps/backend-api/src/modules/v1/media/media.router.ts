import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import Busboy from "busboy";
import {
  requireAnyPermissions,
  requirePermissions,
} from "../../../middlewares/require-auth";
import { env } from "../../../config/env";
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
  if (err instanceof MediaServiceError) {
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
  requirePermissions("products.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { filename, buffer } = await parseSingleFile(
        req,
        env.MEDIA_MAX_BYTES,
      );

      const asset = await mediaService.upload(filename || undefined, buffer);

      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

mediaRouter.post(
  "/space-thumbnails",
  requireAnyPermissions("space_management.create", "space_management.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { filename, buffer } = await parseSingleFile(
        req,
        env.MEDIA_MAX_BYTES,
      );
      const asset = await mediaService.uploadImage(
        filename || undefined,
        buffer,
      );
      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

mediaRouter.post(
  "/medical-attachments",
  requireAnyPermissions("safety_medical_information.update", "post_management.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { filename, buffer } = await parseSingleFile(
        req,
        env.MEDIA_MAX_BYTES,
      );

      const asset = await mediaService.uploadMedicalAttachment(
        filename || undefined,
        buffer,
      );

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
  "dosage-form-icon": requireAnyPermissions(
    "products.create",
    "products.update",
  ),
  "space-thumbnail": requireAnyPermissions(
    "space_management.create",
    "space_management.update",
  ),
  "medical-attachment": requireAnyPermissions(
    "safety_medical_information.update",
    "post_management.create",
  ),
};

function authorizeDirectUploadKind(req: Request, res: Response, next: NextFunction) {
  const kind = (req.body as { kind?: unknown } | undefined)?.kind;
  const guard =
    typeof kind === "string" && kind in directUploadPermissions
      ? directUploadPermissions[kind as DirectUploadKind]
      : null;
  if (!guard) {
    return res.status(400).json({ error: "Validation failed", issues: ["Unknown upload kind"] });
  }
  return guard(req, res, next);
}

mediaRouter.post(
  "/direct-uploads",
  authorizeDirectUploadKind,
  (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDirectUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      return res.status(201).json({ data: mediaService.createDirectUpload(parsed.data) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

mediaRouter.post(
  "/direct-uploads/finalize",
  authorizeDirectUploadKind,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = finalizeDirectUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }
      const asset = await mediaService.finalizeDirectUpload(parsed.data);
      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);
