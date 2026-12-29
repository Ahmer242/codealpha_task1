import Link from "next/link";
import type { PublicProfileDto } from "@circle/shared";
import { Avatar } from "./ui/avatar";

export function ProfileHeader({ profile }: { profile: PublicProfileDto }) {
  return (
    <section aria-label="Profile header" className="border-b border-border px-4 py-6">
      <div className="flex items-start justify-between gap-4">
        <Avatar src={profile.avatarUrl} name={profile.displayName} size={96} />
        <div className="flex items-center gap-2">
          {profile.isSelf ? (
            <Link
              href="/settings"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-control-border bg-surface px-4 py-2 text-[15px] leading-5 font-semibold text-text hover:bg-bg"
            >
              Edit profile
            </Link>
          ) : (
            <span className="inline-flex min-h-11 items-center rounded-full border border-border px-4 py-2 text-[15px] leading-5 font-semibold text-text-muted">
              {profile.isFollowing ? "Following" : "Follow (Phase 5)"}
            </span>
          )}
        </div>
      </div>

      <div className="mt-4">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          {profile.displayName}
        </h1>
        <p className="text-[15px] leading-5 text-text-muted">@{profile.username}</p>
        {profile.bio ? (
          <p className="mt-3 whitespace-pre-wrap text-[17px] leading-[26px] text-text">
            {profile.bio}
          </p>
        ) : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[14px] leading-5 text-text-muted">
        <span>
          <strong className="font-semibold text-text">{profile.postsCount}</strong> posts
        </span>
        <Link href={`/u/${profile.username}/followers`} className="hover:underline">
          <strong className="font-semibold text-text">{profile.followersCount}</strong> followers
        </Link>
        <Link href={`/u/${profile.username}/following`} className="hover:underline">
          <strong className="font-semibold text-text">{profile.followingCount}</strong> following
        </Link>
      </div>
    </section>
  );
}
