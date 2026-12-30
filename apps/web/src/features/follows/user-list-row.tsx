"use client";

import Link from "next/link";
import type { UserSummaryDto } from "@circle/shared";
import { Avatar } from "@/components/ui/avatar";
import { FollowButton } from "./follow-button";

export interface UserListRowProps {
  user: UserSummaryDto;
  showBio?: boolean;
}

export function UserListRow({ user, showBio = true }: UserListRowProps) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border px-3 py-3.5 sm:px-4">
      <Link
        href={`/u/${user.username}`}
        className="flex min-w-0 flex-1 items-start gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:gap-3"
      >
        <div className="shrink-0">
          <Avatar src={user.avatarUrl} name={user.displayName} size={40} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] leading-5 font-semibold text-text">
            {user.displayName}
          </p>
          <p className="truncate text-[14px] leading-5 text-text-muted">@{user.username}</p>
          {showBio && user.bio ? (
            <p className="mt-1 line-clamp-2 break-words [overflow-wrap:anywhere] text-[14px] leading-5 text-text">
              {user.bio}
            </p>
          ) : null}
        </div>
      </Link>
      {!user.isSelf ? (
        <FollowButton
          userId={user.id}
          username={user.username}
          isFollowing={user.isFollowing}
          compact
        />
      ) : null}
    </div>
  );
}
