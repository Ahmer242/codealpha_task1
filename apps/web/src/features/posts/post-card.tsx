"use client";

import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle, MoreHorizontal } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LIMITS, type PostDto } from "@circle/shared";
import { useToast } from "@/components/providers";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ActionMenu, ActionMenuItem, ModalDialog } from "@/components/ui/dialog";
import { TextArea, TextField } from "@/components/ui/field";
import { ReportDialog } from "@/features/safety/report-dialog";
import { ApiClientError, apiRequest } from "@/lib/api-client";
import { formatRelativeTime } from "@/lib/format-time";
import { LikeButton } from "./like-button";

export interface PostCardProps {
  post: PostDto;
  viewerId: string | undefined;
  showThreadLine?: boolean;
  onUpdated?: (updated: PostDto) => void;
  onDeleted?: (postId: string) => void;
}

export function PostCard({
  post,
  viewerId,
  showThreadLine = false,
  onUpdated,
  onDeleted,
}: PostCardProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const isAuthor = viewerId === post.author.id;
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [editContent, setEditContent] = useState(post.content);
  const [editAlt, setEditAlt] = useState(post.imageAlt ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  function openEditDialog() {
    setEditContent(post.content);
    setEditAlt(post.imageAlt ?? "");
    setEditError(null);
    setEditOpen(true);
  }

  async function handleEditSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = editContent.trim();
    if (trimmed.length === 0 && !post.imageUrl) {
      setEditError("Post text cannot be empty without an image.");
      return;
    }

    setSaving(true);
    setEditError(null);
    try {
      const updated = await apiRequest<PostDto>(`/posts/${post.id}`, {
        method: "PATCH",
        body: {
          content: trimmed,
          ...(post.imageUrl ? { imageAlt: editAlt.trim() || null } : {}),
        },
      });
      await queryClient.invalidateQueries({ queryKey: ["post", post.id] });
      await queryClient.invalidateQueries({ queryKey: ["user-posts", post.author.username] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
      onUpdated?.(updated);
      setEditOpen(false);
      showToast({ message: "Post updated.", variant: "success" });
    } catch (err) {
      setEditError(err instanceof ApiClientError ? err.message : "Couldn't save changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    setDeleting(true);
    try {
      await apiRequest(`/posts/${post.id}`, { method: "DELETE" });
      setDeleteOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["user-posts", post.author.username] });
      await queryClient.invalidateQueries({ queryKey: ["feed"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      onDeleted?.(post.id);
      showToast({ message: "Post deleted.", variant: "info" });
    } catch (err) {
      showToast({
        message: err instanceof ApiClientError ? err.message : "Couldn't delete post.",
        variant: "danger",
      });
    } finally {
      setDeleting(false);
    }
  }

  const imageAlt = post.imageAlt || `Image posted by ${post.author.displayName}`;

  return (
    <article className="border-b border-border px-3 py-4 sm:px-4">
      <div className="flex gap-2.5 sm:gap-3">
        <div className="flex shrink-0 flex-col items-center">
          <Link href={`/u/${post.author.username}`} className="shrink-0 rounded-full">
            <Avatar src={post.author.avatarUrl} name={post.author.displayName} size={40} />
          </Link>
          {showThreadLine ? (
            <div aria-hidden="true" className="mt-2 w-0.5 flex-1 bg-border" />
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[15px] leading-5">
              <Link
                href={`/u/${post.author.username}`}
                className="truncate font-semibold text-text hover:underline"
              >
                {post.author.displayName}
              </Link>
              <Link
                href={`/u/${post.author.username}`}
                className="truncate text-[14px] text-text-muted hover:underline"
              >
                @{post.author.username}
              </Link>
              <span aria-hidden="true" className="text-[14px] text-text-muted">
                ·
              </span>
              <Link href={`/p/${post.id}`} className="text-[14px] text-text-muted hover:underline">
                <time dateTime={post.createdAt}>{formatRelativeTime(post.createdAt)}</time>
              </Link>
              {post.editedAt ? <span className="text-[14px] text-text-muted">· Edited</span> : null}
            </div>

            {isAuthor ? (
              <ActionMenu
                trigger={
                  <button
                    type="button"
                    aria-label="Post options"
                    className="-mt-1.5 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg hover:text-text"
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </button>
                }
              >
                <ActionMenuItem onSelect={openEditDialog}>Edit post</ActionMenuItem>
                <ActionMenuItem
                  danger
                  onSelect={() => {
                    setDeleteOpen(true);
                  }}
                >
                  Delete post
                </ActionMenuItem>
              </ActionMenu>
            ) : viewerId ? (
              <ActionMenu
                trigger={
                  <button
                    type="button"
                    aria-label="Post options"
                    className="-mt-1.5 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full text-text-muted hover:bg-bg hover:text-text"
                  >
                    <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
                  </button>
                }
              >
                <ActionMenuItem
                  danger
                  onSelect={() => {
                    setReportOpen(true);
                  }}
                >
                  Report post
                </ActionMenuItem>
              </ActionMenu>
            ) : null}
          </div>

          {post.content ? (
            <p className="mt-1.5 break-words [overflow-wrap:anywhere] whitespace-pre-wrap text-[17px] leading-[26px] text-text">
              {post.content}
            </p>
          ) : null}

          {post.imageUrl ? (
            <div className="mt-3 overflow-hidden rounded-xl border border-border bg-bg">
              <Image
                src={post.imageUrl}
                alt={imageAlt}
                width={640}
                height={480}
                unoptimized
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-4 text-[14px] leading-5 text-text-muted sm:gap-6">
            <LikeButton
              postId={post.id}
              liked={post.viewerLiked}
              likesCount={post.likesCount}
              onSynced={(result) => {
                onUpdated?.({
                  ...post,
                  viewerLiked: result.liked,
                  likesCount: result.likesCount,
                });
              }}
            />
            <Link
              href={`/p/${post.id}`}
              aria-label={`${String(post.commentsCount)} comments`}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 hover:bg-bg hover:text-text"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" />
              <span>{post.commentsCount}</span>
            </Link>
          </div>
        </div>
      </div>

      <ModalDialog open={editOpen} onOpenChange={setEditOpen} title="Edit post">
        <form
          onSubmit={(e) => {
            void handleEditSubmit(e);
          }}
          className="flex flex-col gap-4"
        >
          <TextArea
            label="Post text"
            rows={4}
            maxLength={LIMITS.POST_CONTENT_MAX}
            currentLength={editContent.length}
            value={editContent}
            onChange={(e) => {
              setEditContent(e.target.value);
            }}
          />
          {post.imageUrl ? (
            <TextField
              label="Image alt text"
              maxLength={LIMITS.IMAGE_ALT_MAX}
              currentLength={editAlt.length}
              value={editAlt}
              onChange={(e) => {
                setEditAlt(e.target.value);
              }}
            />
          ) : null}
          {editError ? (
            <p role="alert" className="text-[14px] leading-5 text-danger">
              {editError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setEditOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete post"
        description="Delete this post? This can't be undone."
      >
        <div className="flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              setDeleteOpen(false);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleting}
            onClick={() => {
              void handleConfirmDelete();
            }}
          >
            Delete
          </Button>
        </div>
      </ModalDialog>

      <ReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        targetType="POST"
        targetId={post.id}
        targetLabel={`@${post.author.username}'s post`}
      />
    </article>
  );
}
