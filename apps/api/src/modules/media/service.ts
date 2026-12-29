import { randomUUID } from "node:crypto";
import sharp from "sharp";
import {
  AppError,
  LIMITS,
  payloadTooLargeError,
  unavailableError,
  validationError,
  type CreateUploadUrlInput,
  type SignedUploadDto,
} from "@circle/shared";
import type { MediaRepository, MediaStorage } from "./repository.js";

sharp.concurrency(2);

const ALLOWED_SHARP_FORMATS = new Set(["jpeg", "png", "webp"]);

export interface PublishedImage {
  publishedPath: string;
  width: number;
  height: number;
}

export interface MediaService {
  createSignedUpload: (userId: string, input: CreateUploadUrlInput) => Promise<SignedUploadDto>;
  processAndPublishImage: (
    userId: string,
    uploadPath: string,
    purpose: "avatar" | "post",
  ) => Promise<PublishedImage>;
  removePublicMediaBestEffort: (mediaPath: string | null) => Promise<void>;
  removeTmpBestEffort: (uploadPath: string | null) => Promise<void>;
}

export function createMediaService(
  repository: MediaRepository,
  storage: MediaStorage,
): MediaService {
  return {
    async createSignedUpload(userId: string, _input: CreateUploadUrlInput) {
      const uploadPath = `tmp/${userId}/${randomUUID()}`;
      let signed: { signedUrl: string; token: string };
      try {
        signed = await storage.createSignedUploadUrl(uploadPath);
      } catch {
        throw unavailableError("Upload storage is temporarily unavailable");
      }

      await repository.createUploadRecord(userId, uploadPath);
      return {
        uploadPath,
        signedUrl: signed.signedUrl,
        token: signed.token,
      };
    },

    async processAndPublishImage(userId: string, uploadPath: string, purpose: "avatar" | "post") {
      if (!uploadPath.startsWith(`tmp/${userId}/`)) {
        throw validationError("Invalid upload path for user");
      }

      const uploadRecord = await repository.findUnusedUpload(userId, uploadPath);
      if (!uploadRecord) {
        throw validationError("Upload not found or already used");
      }

      let rawBuffer: Buffer;
      try {
        rawBuffer = await storage.downloadTmpObject(uploadPath);
      } catch {
        throw validationError("Uploaded file could not be retrieved; please upload again");
      }

      if (rawBuffer.byteLength === 0) {
        throw validationError("Uploaded file is empty");
      }
      if (rawBuffer.byteLength > LIMITS.UPLOAD_MAX_BYTES) {
        throw payloadTooLargeError("Image exceeds the 5 MB limit");
      }

      let outputBuffer: Buffer;
      let width: number;
      let height: number;

      try {
        const instance = sharp(rawBuffer, {
          limitInputPixels: LIMITS.UPLOAD_MAX_MEGAPIXELS * 1_000_000,
        });
        const meta = await instance.metadata();
        if (!ALLOWED_SHARP_FORMATS.has(meta.format) || !meta.width || !meta.height) {
          throw validationError("Only valid JPEG, PNG, or WebP images are allowed");
        }

        const pipeline =
          purpose === "avatar"
            ? instance.rotate().resize(256, 256, { fit: "cover" })
            : instance.rotate().resize(1080, 1080, { fit: "inside", withoutEnlargement: true });

        const result = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
        outputBuffer = result.data;
        width = result.info.width;
        height = result.info.height;
      } catch (err) {
        if (err instanceof AppError) {
          throw err;
        }
        throw validationError("Invalid or oversized image file");
      }

      const folder = purpose === "avatar" ? "avatars" : "posts";
      const publishedPath = `${folder}/${userId}/${randomUUID()}.webp`;

      try {
        await storage.uploadPublicMedia(publishedPath, outputBuffer, "image/webp");
      } catch {
        throw unavailableError("Unable to publish image to media storage");
      }

      return { publishedPath, width, height };
    },

    async removePublicMediaBestEffort(mediaPath: string | null) {
      if (!mediaPath) {
        return;
      }
      try {
        await storage.removePublicMedia(mediaPath);
      } catch {
        // Best-effort cleanup; orphan cleanup job handles any leftover objects.
      }
    },

    async removeTmpBestEffort(uploadPath: string | null) {
      if (!uploadPath) {
        return;
      }
      try {
        await storage.removeTmpObject(uploadPath);
      } catch {
        // Best-effort cleanup; maintenance job purges tmp uploads after 24 h.
      }
    },
  };
}
