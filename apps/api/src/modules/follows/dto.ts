import type { UserSummaryDto } from "@circle/shared";
import { buildPublicMediaUrl } from "../../lib/supabase.js";

export interface UserSummaryRecord {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  avatarPath: string | null;
  followersCount: number;
  followers?: Array<{ followerId: string }>;
}

export function buildUserSummarySelect(viewerId: string) {
  return {
    id: true,
    username: true,
    displayName: true,
    bio: true,
    avatarPath: true,
    followersCount: true,
    followers: {
      where: { followerId: viewerId },
      select: { followerId: true },
    },
  } as const;
}

export function toUserSummaryDto(
  record: UserSummaryRecord,
  viewerId: string,
  supabaseUrl: string,
): UserSummaryDto {
  return {
    id: record.id,
    username: record.username,
    displayName: record.displayName,
    bio: record.bio,
    avatarUrl: buildPublicMediaUrl(supabaseUrl, record.avatarPath),
    followersCount: record.followersCount,
    isFollowing: (record.followers?.length ?? 0) > 0,
    isSelf: record.id === viewerId,
  };
}
