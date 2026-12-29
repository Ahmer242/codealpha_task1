import {
  forbiddenError,
  notFoundError,
  validationError,
  type AccountExportDto,
  type DeleteAccountResponseDto,
} from "@circle/shared";
import { buildPublicMediaUrl } from "../../lib/supabase.js";
import type { MediaStorage } from "../media/repository.js";
import type { AccountAuthAdmin } from "./auth-admin.js";
import type { AccountRepository } from "./repository.js";

const REAUTH_WINDOW_MS = 10 * 60 * 1000;

export function hasRecentPasswordAuth(amrAuthTime: number | null, nowMs = Date.now()): boolean {
  if (amrAuthTime === null) {
    return false;
  }
  const authMs = amrAuthTime > 1e12 ? amrAuthTime : amrAuthTime * 1000;
  return authMs <= nowMs && nowMs - authMs <= REAUTH_WINDOW_MS;
}

export interface AccountService {
  exportMyData: (userId: string) => Promise<{ filename: string; data: AccountExportDto }>;
  requestAccountDeletion: (params: {
    userId: string;
    amrAuthTime: number | null;
    confirmUsername: string;
  }) => Promise<DeleteAccountResponseDto>;
  resumeAccountDeletion: (userId: string) => Promise<DeleteAccountResponseDto>;
}

export function createAccountService(
  repository: AccountRepository,
  mediaStorage: MediaStorage,
  authAdmin: AccountAuthAdmin,
  supabaseUrl: string,
): AccountService {
  async function resumeAccountDeletion(userId: string): Promise<DeleteAccountResponseDto> {
    const { deletion } = await repository.findDeletionState(userId);
    if (!deletion) {
      throw notFoundError("No pending deletion found");
    }

    let currentStep = deletion.step;
    try {
      if (currentStep === "REQUESTED") {
        const files = await repository.collectUserFiles(userId);
        await mediaStorage.removePublicMediaBatch(files.publicMediaPaths);
        await mediaStorage.removeTmpObjectsBatch(files.tmpUploadPaths);
        const updated = await repository.advanceDeletionStep(userId, "FILES_REMOVED");
        currentStep = updated.step;
      }

      if (currentStep === "FILES_REMOVED") {
        const updated = await repository.purgeUserDatabaseRows(userId);
        currentStep = updated.step;
      }

      if (currentStep === "DATA_REMOVED") {
        await authAdmin.deleteUser(userId);
        const updated = await repository.advanceDeletionStep(userId, "DONE");
        currentStep = updated.step;
      }

      return { status: "DELETING", step: currentStep };
    } catch (err) {
      await repository.recordDeletionFailure(userId);
      throw err;
    }
  }

  return {
    async exportMyData(userId: string) {
      const data = await repository.getExportData(userId);
      if (!data) {
        throw notFoundError("Profile not found");
      }

      const dto: AccountExportDto = {
        exportedAt: new Date().toISOString(),
        profile: {
          id: data.profile.id,
          username: data.profile.username,
          displayName: data.profile.displayName,
          bio: data.profile.bio,
          avatarUrl: buildPublicMediaUrl(supabaseUrl, data.profile.avatarPath),
          followersCount: data.profile.followersCount,
          followingCount: data.profile.followingCount,
          postsCount: data.profile.postsCount,
          ageConfirmedAt: data.profile.ageConfirmedAt.toISOString(),
          termsAcceptedAt: data.profile.termsAcceptedAt.toISOString(),
          termsVersion: data.profile.termsVersion,
          createdAt: data.profile.createdAt.toISOString(),
        },
        posts: data.posts.map((post) => ({
          id: post.id,
          content: post.content,
          imageUrl: buildPublicMediaUrl(supabaseUrl, post.imagePath),
          imageAlt: post.imageAlt,
          likesCount: post.likesCount,
          commentsCount: post.commentsCount,
          editedAt: post.editedAt ? post.editedAt.toISOString() : null,
          createdAt: post.createdAt.toISOString(),
        })),
        comments: data.comments.map((c) => ({
          id: c.id,
          postId: c.postId,
          content: c.content,
          createdAt: c.createdAt.toISOString(),
        })),
        likes: data.likes.map((l) => ({
          postId: l.postId,
          createdAt: l.createdAt.toISOString(),
        })),
        following: data.following.map((f) => ({
          userId: f.followee.id,
          username: f.followee.username,
          displayName: f.followee.displayName,
          createdAt: f.createdAt.toISOString(),
        })),
        followers: data.followers.map((f) => ({
          userId: f.follower.id,
          username: f.follower.username,
          displayName: f.follower.displayName,
          createdAt: f.createdAt.toISOString(),
        })),
        blocks: data.blocks.map((b) => ({
          userId: b.blocked.id,
          username: b.blocked.username,
          displayName: b.blocked.displayName,
          blockedAt: b.createdAt.toISOString(),
        })),
        reports: data.reports.map((r) => ({
          id: r.id,
          targetType: r.targetType,
          targetId: r.targetId,
          reason: r.reason,
          createdAt: r.createdAt.toISOString(),
        })),
      };

      return {
        filename: `circle-export-${data.profile.username}.json`,
        data: dto,
      };
    },

    async requestAccountDeletion({ userId, amrAuthTime, confirmUsername }) {
      const { deletion, profile } = await repository.findDeletionState(userId);

      if (deletion) {
        if (deletion.step === "DONE") {
          return { status: "DELETING", step: "DONE" };
        }
        try {
          return await resumeAccountDeletion(userId);
        } catch {
          return { status: "DELETING", step: deletion.step };
        }
      }

      if (!profile) {
        throw forbiddenError("Complete onboarding before managing account deletion");
      }

      if (confirmUsername.trim().toLowerCase() !== profile.username) {
        throw validationError("Username confirmation does not match your username", [
          { field: "confirmUsername", message: "Entered username does not match" },
        ]);
      }

      if (!hasRecentPasswordAuth(amrAuthTime)) {
        throw forbiddenError("Please re-enter your password within the last 10 minutes");
      }

      const requested = await repository.requestDeletion(userId);
      try {
        return await resumeAccountDeletion(userId);
      } catch {
        // AccountDeletion is already persisted; maintenance jobs will retry incomplete steps.
        return { status: "DELETING", step: requested.step };
      }
    },

    resumeAccountDeletion,
  };
}
