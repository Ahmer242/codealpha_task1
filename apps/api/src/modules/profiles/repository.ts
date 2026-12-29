import type { PrismaClient, Profile } from "../../generated/prisma/client.js";

export interface CreateOnboardingRecordInput {
  userId: string;
  username: string;
  displayName: string;
  bio: string;
  ageConfirmedAt: Date;
  termsAcceptedAt: Date;
  termsVersion: string;
}

export interface UpdateProfileRecordInput {
  displayName?: string;
  bio?: string;
  avatarPath?: string | null;
  usedUploadPath?: string;
}

export interface PublicProfileLookup {
  profile: Profile;
  isBlockedEitherWay: boolean;
  isFollowing: boolean;
}

export interface ProfileRepository {
  findById: (userId: string) => Promise<Profile | null>;
  findByUsername: (username: string) => Promise<Profile | null>;
  hasPendingDeletion: (userId: string) => Promise<boolean>;
  createWithOnboarding: (
    data: CreateOnboardingRecordInput,
  ) => Promise<{ status: "created"; profile: Profile } | { status: "deleting" | "already_exists" }>;
  updateProfile: (
    userId: string,
    data: UpdateProfileRecordInput,
  ) => Promise<{ profile: Profile; previousAvatarPath: string | null }>;
  findPublicProfile: (viewerId: string, username: string) => Promise<PublicProfileLookup | null>;
}

export function createProfileRepository(prisma: PrismaClient): ProfileRepository {
  return {
    async findById(userId: string) {
      return prisma.profile.findUnique({ where: { id: userId } });
    },

    async findByUsername(username: string) {
      return prisma.profile.findUnique({ where: { username } });
    },

    async hasPendingDeletion(userId: string) {
      const [deletion, profile] = await Promise.all([
        prisma.accountDeletion.findUnique({ where: { userId }, select: { userId: true } }),
        prisma.profile.findUnique({ where: { id: userId }, select: { status: true } }),
      ]);
      return Boolean(deletion) || profile?.status === "DELETING";
    },

    async createWithOnboarding(data: CreateOnboardingRecordInput) {
      return prisma.$transaction(async (tx) => {
        const [deletion, existing] = await Promise.all([
          tx.accountDeletion.findUnique({
            where: { userId: data.userId },
            select: { userId: true },
          }),
          tx.profile.findUnique({ where: { id: data.userId }, select: { id: true, status: true } }),
        ]);

        if (deletion || existing?.status === "DELETING") {
          return { status: "deleting" as const };
        }
        if (existing) {
          return { status: "already_exists" as const };
        }

        const profile = await tx.profile.create({
          data: {
            id: data.userId,
            username: data.username,
            displayName: data.displayName,
            bio: data.bio,
            ageConfirmedAt: data.ageConfirmedAt,
            termsAcceptedAt: data.termsAcceptedAt,
            termsVersion: data.termsVersion,
          },
        });
        return { status: "created" as const, profile };
      });
    },

    async updateProfile(userId: string, data: UpdateProfileRecordInput) {
      return prisma.$transaction(async (tx) => {
        const current = await tx.profile.findUniqueOrThrow({
          where: { id: userId },
          select: { avatarPath: true },
        });

        if (data.usedUploadPath) {
          const marked = await tx.upload.updateMany({
            where: { path: data.usedUploadPath, userId, usedAt: null },
            data: { usedAt: new Date() },
          });
          if (marked.count !== 1) {
            throw new Error("UPLOAD_ALREADY_USED");
          }
        }

        const profile = await tx.profile.update({
          where: { id: userId },
          data: {
            ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
            ...(data.bio !== undefined ? { bio: data.bio } : {}),
            ...(data.avatarPath !== undefined ? { avatarPath: data.avatarPath } : {}),
          },
        });

        return { profile, previousAvatarPath: current.avatarPath };
      });
    },

    async findPublicProfile(viewerId: string, username: string) {
      const profile = await prisma.profile.findUnique({ where: { username } });
      if (!profile || profile.status === "DELETING") {
        return null;
      }

      if (profile.id === viewerId) {
        return { profile, isBlockedEitherWay: false, isFollowing: false };
      }

      const [block, follow] = await Promise.all([
        prisma.block.findFirst({
          where: {
            OR: [
              { blockerId: viewerId, blockedId: profile.id },
              { blockerId: profile.id, blockedId: viewerId },
            ],
          },
          select: { blockerId: true },
        }),
        prisma.follow.findUnique({
          where: { followerId_followeeId: { followerId: viewerId, followeeId: profile.id } },
          select: { followerId: true },
        }),
      ]);

      return {
        profile,
        isBlockedEitherWay: Boolean(block),
        isFollowing: Boolean(follow),
      };
    },
  };
}
