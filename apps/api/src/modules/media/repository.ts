import type { PrismaClient } from "../../generated/prisma/client.js";
import type { SupabaseAdminClient } from "../../lib/supabase.js";

export interface MediaStorage {
  createSignedUploadUrl: (uploadPath: string) => Promise<{ signedUrl: string; token: string }>;
  downloadTmpObject: (uploadPath: string) => Promise<Buffer>;
  uploadPublicMedia: (mediaPath: string, buffer: Buffer, contentType: string) => Promise<void>;
  removePublicMedia: (mediaPath: string) => Promise<void>;
  removePublicMediaBatch: (mediaPaths: string[]) => Promise<void>;
  removeTmpObject: (uploadPath: string) => Promise<void>;
  removeTmpObjectsBatch: (uploadPaths: string[]) => Promise<void>;
}

export function createSupabaseMediaStorage(supabase: SupabaseAdminClient): MediaStorage {
  return {
    async createSignedUploadUrl(uploadPath: string) {
      const { data, error } = await supabase.storage
        .from("uploads-tmp")
        .createSignedUploadUrl(uploadPath);
      if (error) {
        throw new Error(`Failed to create signed upload URL: ${error.message}`);
      }
      return { signedUrl: data.signedUrl, token: data.token };
    },
    async downloadTmpObject(uploadPath: string) {
      const { data, error } = await supabase.storage.from("uploads-tmp").download(uploadPath);
      if (error) {
        throw new Error(`Failed to download temporary upload: ${error.message}`);
      }
      const arrayBuf = await data.arrayBuffer();
      return Buffer.from(arrayBuf);
    },
    async uploadPublicMedia(mediaPath: string, buffer: Buffer, contentType: string) {
      const { error } = await supabase.storage.from("media").upload(mediaPath, buffer, {
        contentType,
        cacheControl: "31536000",
        upsert: false,
      });
      if (error) {
        throw new Error(`Failed to publish media object: ${error.message}`);
      }
    },
    async removePublicMedia(mediaPath: string) {
      await supabase.storage.from("media").remove([mediaPath]);
    },
    async removePublicMediaBatch(mediaPaths: string[]) {
      if (mediaPaths.length === 0) {
        return;
      }
      await supabase.storage.from("media").remove(mediaPaths);
    },
    async removeTmpObject(uploadPath: string) {
      await supabase.storage.from("uploads-tmp").remove([uploadPath]);
    },
    async removeTmpObjectsBatch(uploadPaths: string[]) {
      if (uploadPaths.length === 0) {
        return;
      }
      await supabase.storage.from("uploads-tmp").remove(uploadPaths);
    },
  };
}

export interface MediaRepository {
  createUploadRecord: (userId: string, uploadPath: string) => Promise<void>;
  findUnusedUpload: (userId: string, uploadPath: string) => Promise<{ path: string } | null>;
}

export function createMediaRepository(prisma: PrismaClient): MediaRepository {
  return {
    async createUploadRecord(userId: string, uploadPath: string) {
      await prisma.upload.create({
        data: { path: uploadPath, userId },
      });
    },
    async findUnusedUpload(userId: string, uploadPath: string) {
      return prisma.upload.findFirst({
        where: { path: uploadPath, userId, usedAt: null },
        select: { path: true },
      });
    },
  };
}
