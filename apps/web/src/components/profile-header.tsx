"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { PublicProfileDto } from "@circle/shared";
import { useToast } from "@/components/providers";
import { FollowButton } from "@/features/follows/follow-button";
import { ReportDialog } from "@/features/safety/report-dialog";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { Avatar } from "./ui/avatar";
import { Button } from "./ui/button";
import { ActionMenu, ActionMenuItem, ModalDialog } from "./ui/dialog";

export function ProfileHeader({ profile }: { profile: PublicProfileDto }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [blockOpen, setBlockOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  async function handleConfirmBlock() {
    setBlocking(true);
    try {
      await apiRequest(`/users/${encodeURIComponent(profile.id)}/block`, { method: "PUT" });
      setBlockOpen(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blocks"] }),
        queryClient.invalidateQueries({ queryKey: ["feed"] }),
        queryClient.invalidateQueries({ queryKey: ["suggestions"] }),
        queryClient.invalidateQueries({ queryKey: ["me"] }),
        queryClient.invalidateQueries({ queryKey: ["profile", profile.username] }),
      ]);
      showToast({ message: `Blocked @${profile.username}.`, variant: "info" });
      router.push("/home");
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't block user.",
        variant: "danger",
      });
    } finally {
      setBlocking(false);
    }
  }

  return (
    <section
      aria-label="Profile header"
      className="border-b border-border px-3 py-5 sm:px-4 sm:py-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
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
            <>
              <FollowButton
                userId={profile.id}
                username={profile.username}
                isFollowing={profile.isFollowing}
              />
              <ActionMenu
                trigger={
                  <button
                    type="button"
                    aria-label="User options"
                    className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full border border-control-border bg-surface text-text hover:bg-bg"
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </button>
                }
              >
                <ActionMenuItem
                  onSelect={() => {
                    setReportOpen(true);
                  }}
                >
                  Report user
                </ActionMenuItem>
                <ActionMenuItem
                  danger
                  onSelect={() => {
                    setBlockOpen(true);
                  }}
                >
                  Block @{profile.username}
                </ActionMenuItem>
              </ActionMenu>
            </>
          )}
        </div>
      </div>

      <div className="mt-4">
        <h1 className="font-heading text-[26px] leading-[32px] font-bold break-words [overflow-wrap:anywhere] text-text sm:text-[28px] sm:leading-[34px]">
          {profile.displayName}
        </h1>
        <p className="truncate text-[15px] leading-5 text-text-muted">@{profile.username}</p>
        {profile.bio ? (
          <p className="mt-3 break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-[17px] leading-[26px] text-text">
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

      <ModalDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={`Block @${profile.username}?`}
        description="They won't be able to view your profile, posts, or comments, and any follows between you will be removed."
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setBlockOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={blocking}
            onClick={() => {
              void handleConfirmBlock();
            }}
          >
            Block
          </Button>
        </div>
      </ModalDialog>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="USER"
        targetId={profile.id}
        targetLabel={`@${profile.username}`}
      />
    </section>
  );
}
