import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import Busboy from "busboy";
import {
  confirmUploadRequestSchema,
  signedUploadRequestSchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { mediaSigningService } from "./media-signing.service";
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
      if (fileField) {
        reject(new MediaServiceError(400, "Exactly one file is required"));
        return;
      }
      fileField = fieldname;
      filename = info.filename;
      file.on("data", (data: Buffer) => {
        total += data.length;
        if (total > maxBytes) {
          reject(
            new MediaServiceError(
              413,
              `File exceeds ${Math.floor(maxBytes / 1024 / 1024)}MB limit`,
            ),
          );
          return;
        }
        chunks.push(data);
      });
      file.on("limit", () => {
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
      const { filename, buffer } = await parseSingleFile(req, 5 * 1024 * 1024);

      const asset = await mediaService.upload(filename || undefined, buffer);

      return res.status(201).json({ data: toMediaAssetDto(asset) });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);

mediaRouter.post(
  "/signature",
  requirePermissions("products.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = signedUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }

      const signed = mediaSigningService.createSignedUpload(parsed.data);
      return res.status(200).json({ data: signed });
    } catch (err) {
      return next(err);
    }
  },
);

mediaRouter.post(
  "/confirm",
  requirePermissions("products.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = confirmUploadRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Validation failed", issues: parsed.error.issues });
      }

      const verified = mediaSigningService.verifyUploadResponse({
        publicId: parsed.data.publicId,
        version: parsed.data.version,
        signature: parsed.data.signature,
      });
      if (!verified) {
        return res
          .status(400)
          .json({ error: "Upload signature verification failed" });
      }

      const asset = await mediaService.confirmUpload(verified.publicId);
      return res.status(201).json({ data: asset });
    } catch (err) {
      return handleMediaError(err, res, next);
    }
  },
);
