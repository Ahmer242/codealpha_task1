import type { Logger } from "pino";
import type { PrismaClient } from "../generated/prisma/client.js";
import type { AccountService } from "../modules/account/service.js";
import type { MediaStorage } from "../modules/media/repository.js";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
const MAX_DELETION_ATTEMPTS = 10;

export interface MaintenanceSummary {
  purgedComments: number;
  purgedPosts: number;
  purgedIdempotencyKeys: number;
  removedOrphanUploads: number;
  resumedDeletions: number;
  failedDeletions: number;
}

export async function runMaintenanceJobs(deps: {
  prisma: PrismaClient;
  mediaStorage: MediaStorage;
  accountService: AccountService;
  logger: Logger;
  now?: Date;
}): Promise<MaintenanceSummary> {
  const now = deps.now ?? new Date();
  const softDeleteCutoff = new Date(now.getTime() - THIRTY_DAYS_MS);
  const shortCutoff = new Date(now.getTime() - TWENTY_FOUR_HOURS_MS);

  // 1. Purge expired soft-deleted comments & posts (>30 days) + remove expired post media
  const expiredPosts = await deps.prisma.post.findMany({
    where: { deletedAt: { lt: softDeleteCutoff }, imagePath: { not: null } },
    select: { imagePath: true },
  });
  const expiredPostMedia = expiredPosts
    .map((p) => p.imagePath)
    .filter((p): p is string => Boolean(p));
  await deps.mediaStorage.removePublicMediaBatch(expiredPostMedia);

  const [purgedComments, purgedPosts] = await Promise.all([
    deps.prisma.comment.deleteMany({ where: { deletedAt: { lt: softDeleteCutoff } } }),
    deps.prisma.post.deleteMany({ where: { deletedAt: { lt: softDeleteCutoff } } }),
  ]);

  // 2. Purge expired idempotency keys (>24 h)
  const purgedIdempotencyKeys = await deps.prisma.idempotencyKey.deleteMany({
    where: { createdAt: { lt: shortCutoff } },
  });

  // 3. Remove orphan temporary uploads (>24 h and unused)
  const orphanUploads = await deps.prisma.upload.findMany({
    where: { usedAt: null, createdAt: { lt: shortCutoff } },
    select: { path: true },
  });
  const orphanPaths = orphanUploads.map((u) => u.path);
  await deps.mediaStorage.removeTmpObjectsBatch(orphanPaths);
  const removedOrphanUploads =
    orphanPaths.length > 0
      ? await deps.prisma.upload.deleteMany({ where: { path: { in: orphanPaths } } })
      : { count: 0 };

  // 4. Resume pending account deletions
  const pendingDeletions = await deps.prisma.accountDeletion.findMany({
    where: {
      step: { not: "DONE" },
      attempts: { lt: MAX_DELETION_ATTEMPTS },
    },
    select: { userId: true },
  });
  let resumedDeletions = 0;
  let failedDeletions = 0;
  for (const row of pendingDeletions) {
    try {
      await deps.accountService.resumeAccountDeletion(row.userId);
      resumedDeletions += 1;
    } catch (err) {
      failedDeletions += 1;
      deps.logger.error({ err, userId: row.userId }, "Failed to resume pending account deletion");
    }
  }

  // 5. Reconcile denormalized counters on Profile and Post
  await deps.prisma.$executeRaw`
    UPDATE app."Profile" p
    SET
      "followersCount" = (SELECT COUNT(*)::int FROM app."Follow" f WHERE f."followeeId" = p.id),
      "followingCount" = (SELECT COUNT(*)::int FROM app."Follow" f WHERE f."followerId" = p.id),
      "postsCount" = (SELECT COUNT(*)::int FROM app."Post" po WHERE po."authorId" = p.id AND po."deletedAt" IS NULL)
  `;
  await deps.prisma.$executeRaw`
    UPDATE app."Post" po
    SET
      "likesCount" = (SELECT COUNT(*)::int FROM app."PostLike" pl WHERE pl."postId" = po.id),
      "commentsCount" = (SELECT COUNT(*)::int FROM app."Comment" c WHERE c."postId" = po.id AND c."deletedAt" IS NULL)
  `;

  const summary: MaintenanceSummary = {
    purgedComments: purgedComments.count,
    purgedPosts: purgedPosts.count,
    purgedIdempotencyKeys: purgedIdempotencyKeys.count,
    removedOrphanUploads: removedOrphanUploads.count,
    resumedDeletions,
    failedDeletions,
  };

  deps.logger.info(summary, "Completed daily maintenance jobs");
  return summary;
}
