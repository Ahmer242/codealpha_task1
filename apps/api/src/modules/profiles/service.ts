import {
  accountDeletingError,
  conflictError,
  isReservedUsername,
  LIMITS,
  notFoundError,
  validationError,
  type OnboardingInput,
  type OwnProfileDto,
  type PublicProfileDto,
  type UpdateProfileInput,
  type UsernameAvailabilityDto,
} from "@circle/shared";
import type { Profile } from "../../generated/prisma/client.js";
import { buildPublicMediaUrl } from "../../lib/supabase.js";
import type { MediaService } from "../media/service.js";
import type { ProfileRepository } from "./repository.js";

function toOwnProfileDto(profile: Profile, supabaseUrl: string): OwnProfileDto {
  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarUrl: buildPublicMediaUrl(supabaseUrl, profile.avatarPath),
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
    postsCount: profile.postsCount,
    ageConfirmedAt: profile.ageConfirmedAt.toISOString(),
    termsAcceptedAt: profile.termsAcceptedAt.toISOString(),
    termsVersion: profile.termsVersion,
    createdAt: profile.createdAt.toISOString(),
  };
}

function toPublicProfileDto(
  profile: Profile,
  supabaseUrl: string,
  options: { isFollowing: boolean; isSelf: boolean },
): PublicProfileDto {
  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    bio: profile.bio,
    avatarUrl: buildPublicMediaUrl(supabaseUrl, profile.avatarPath),
    followersCount: profile.followersCount,
    followingCount: profile.followingCount,
    postsCount: profile.postsCount,
    createdAt: profile.createdAt.toISOString(),
    isFollowing: options.isFollowing,
    isSelf: options.isSelf,
  };
}

export interface ProfileService {
  getMe: (userId: string) => Promise<OwnProfileDto | null>;
  checkUsernameAvailability: (username: string) => Promise<UsernameAvailabilityDto>;
  completeOnboarding: (userId: string, input: OnboardingInput) => Promise<OwnProfileDto>;
  updateMe: (userId: string, input: UpdateProfileInput) => Promise<OwnProfileDto>;
  getPublicProfile: (viewerId: string, username: string) => Promise<PublicProfileDto>;
}

export function createProfileService(
  repository: ProfileRepository,
  mediaService: MediaService,
  supabaseUrl: string,
): ProfileService {
  return {
    async getMe(userId: string) {
      const profile = await repository.findById(userId);
      if (!profile) {
        return null;
      }
      if (profile.status === "DELETING") {
        throw accountDeletingError();
      }
      return toOwnProfileDto(profile, supabaseUrl);
    },

    async checkUsernameAvailability(username: string) {
      const normalized = username.trim().toLowerCase();
      if (isReservedUsername(normalized)) {
        return { available: false, reason: "reserved" };
      }
      const existing = await repository.findByUsername(normalized);
      if (existing) {
        return { available: false, reason: "taken" };
      }
      return { available: true, reason: null };
    },

    async completeOnboarding(userId: string, input: OnboardingInput) {
      if (isReservedUsername(input.username)) {
        throw validationError("This username is reserved", [
          { field: "username", message: "This username is reserved" },
        ]);
      }

      const now = new Date();
      const result = await repository.createWithOnboarding({
        userId,
        username: input.username,
        displayName: input.displayName,
        bio: input.bio,
        ageConfirmedAt: now,
        termsAcceptedAt: now,
        termsVersion: LIMITS.TERMS_VERSION,
      });

      if (result.status === "deleting") {
        throw accountDeletingError();
      }
      if (result.status !== "created") {
        throw conflictError("Onboarding has already been completed");
      }

      return toOwnProfileDto(result.profile, supabaseUrl);
    },

    async updateMe(userId: string, input: UpdateProfileInput) {
      let publishedPath: string | undefined;
      let nextAvatarPath: string | null | undefined;
      let usedUploadPath: string | undefined;

      if (input.avatarUploadPath === null) {
        nextAvatarPath = null;
      } else if (typeof input.avatarUploadPath === "string") {
        const published = await mediaService.processAndPublishImage(
          userId,
          input.avatarUploadPath,
          "avatar",
        );
        publishedPath = published.publishedPath;
        nextAvatarPath = published.publishedPath;
        usedUploadPath = input.avatarUploadPath;
      }

      let updated: { profile: Profile; previousAvatarPath: string | null };
      try {
        updated = await repository.updateProfile(userId, {
          ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
          ...(input.bio !== undefined ? { bio: input.bio } : {}),
          ...(nextAvatarPath !== undefined ? { avatarPath: nextAvatarPath } : {}),
          ...(usedUploadPath !== undefined ? { usedUploadPath } : {}),
        });
      } catch (err) {
        // Compensating action: remove newly published file if the DB write failed.
        if (publishedPath) {
          await mediaService.removePublicMediaBestEffort(publishedPath);
        }
        if (err instanceof Error && err.message === "UPLOAD_ALREADY_USED") {
          throw validationError("Upload not found or already used");
        }
        throw err;
      }

      if (nextAvatarPath !== undefined && updated.previousAvatarPath) {
        await mediaService.removePublicMediaBestEffort(updated.previousAvatarPath);
      }
      if (usedUploadPath) {
        await mediaService.removeTmpBestEffort(usedUploadPath);
      }

      return toOwnProfileDto(updated.profile, supabaseUrl);
    },

    async getPublicProfile(viewerId: string, username: string) {
      const lookup = await repository.findPublicProfile(viewerId, username.trim().toLowerCase());
      if (!lookup || lookup.isBlockedEitherWay) {
        throw notFoundError("Profile not found");
      }

      return toPublicProfileDto(lookup.profile, supabaseUrl, {
        isFollowing: lookup.isFollowing,
        isSelf: lookup.profile.id === viewerId,
      });
    },
  };
}
