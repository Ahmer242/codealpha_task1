"use client";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { LIMITS, type CommentDto, type PostDto } from "@circle/shared";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useMeQuery } from "@/features/auth/use-me";
import { CommentItem } from "@/features/posts/comment-item";
import { PostCard } from "@/features/posts/post-card";
import { ApiClientError, apiRequest, apiRequestPaginated } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";

export default function PostDetailPage() {
  const params = useParams<{ postId: string }>();
  const postId = params.postId;
  const router = useRouter();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const meQuery = useMeQuery();

  const [commentText, setCommentText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const postQuery = useQuery({
    queryKey: ["post", postId],
    queryFn: () => apiRequest<PostDto>(`/posts/${encodeURIComponent(postId)}`),
    enabled: Boolean(postId),
    retry: (count, err) => !(err instanceof ApiClientError && err.status === 404) && count < 1,
  });

  const commentsQuery = useInfiniteQuery({
    queryKey: ["post-comments", postId],
    queryFn: ({ pageParam }) => {
      const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : "";
      return apiRequestPaginated<CommentDto>(`/posts/${encodeURIComponent(postId)}/comments${qs}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled: Boolean(postQuery.data),
  });

  const comments = dedupeById(commentsQuery.data?.pages.flatMap((page) => page.data) ?? []);

  async function submitComment() {
    const trimmed = commentText.trim();
    if (!trimmed) {
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest<CommentDto>(`/posts/${encodeURIComponent(postId)}/comments`, {
        method: "POST",
        headers: { "Idempotency-Key": idempotencyKeyRef.current },
        body: { content: trimmed },
      });
      setCommentText("");
      idempotencyKeyRef.current = crypto.randomUUID();
      await queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
      await queryClient.invalidateQueries({ queryKey: ["post", postId] });
    } catch (err) {
      showToast({
        message:
          err instanceof ApiClientError ? err.message : "Couldn't post comment. Please try again.",
        variant: "danger",
        onRetry: () => {
          void submitComment();
        },
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteComment(commentId: string) {
    setDeletingCommentId(commentId);
    try {
      await apiRequest(`/comments/${encodeURIComponent(commentId)}`, { method: "DELETE" });
      await queryClient.invalidateQueries({ queryKey: ["post-comments", postId] });
      await queryClient.invalidateQueries({ queryKey: ["post", postId] });
    } catch (err) {
      showToast({
        message:
          err instanceof ApiClientError
            ? err.message
            : "Couldn't delete comment. Please try again.",
        variant: "danger",
      });
    } finally {
      setDeletingCommentId(null);
    }
  }

  function handleFormSubmit(event: FormEvent) {
    event.preventDefault();
    void submitComment();
  }

  return (
    <AppShell profile={meQuery.data ?? null}>
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <Link
          href="/home"
          aria-label="Back to home"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full text-text hover:bg-bg"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </Link>
        <h1 className="font-heading text-[22px] leading-7 font-semibold text-text">Post</h1>
      </div>

      {postQuery.isLoading ? (
        <div className="flex flex-col gap-4 p-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : postQuery.isError ? (
        postQuery.error instanceof ApiClientError && postQuery.error.status === 404 ? (
          <EmptyState
            title="This page isn't available."
            description="The post may have been deleted or isn't visible to you."
          />
        ) : (
          <div className="p-4">
            <ErrorState
              message={
                postQuery.error instanceof Error ? postQuery.error.message : "Couldn't load post."
              }
              offline={
                postQuery.error instanceof ApiClientError && postQuery.error.code === "OFFLINE"
              }
              onRetry={() => {
                void postQuery.refetch();
              }}
            />
          </div>
        )
      ) : postQuery.data ? (
        <>
          <PostCard
            post={postQuery.data}
            viewerId={meQuery.data?.id}
            showThreadLine={comments.length > 0}
            onDeleted={() => {
              router.replace("/home");
            }}
          />

          <section aria-label="Comments">
            {commentsQuery.isLoading ? (
              <div className="flex flex-col gap-3 p-4">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : commentsQuery.isError ? (
              <div className="p-4">
                <ErrorState
                  message="Couldn't load comments."
                  onRetry={() => {
                    void commentsQuery.refetch();
                  }}
                />
              </div>
            ) : comments.length === 0 ? (
              <EmptyState title="No comments yet. Start the conversation." />
            ) : (
              <div>
                {comments.map((comment, idx) => (
                  <CommentItem
                    key={comment.id}
                    comment={comment}
                    isLast={idx === comments.length - 1}
                    viewerId={meQuery.data?.id}
                    deleting={deletingCommentId === comment.id}
                    onDelete={(id) => {
                      void handleDeleteComment(id);
                    }}
                  />
                ))}
                {commentsQuery.hasNextPage ? (
                  <div className="flex justify-center border-t border-border py-4">
                    <Button
                      variant="secondary"
                      loading={commentsQuery.isFetchingNextPage}
                      onClick={() => {
                        void commentsQuery.fetchNextPage();
                      }}
                    >
                      Load more
                    </Button>
                  </div>
                ) : null}
              </div>
            )}
          </section>

          <form
            onSubmit={handleFormSubmit}
            className="sticky bottom-[60px] border-t border-border bg-surface px-3 py-3 sm:px-4 md:bottom-0"
          >
            <div className="flex items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <label htmlFor="reply-input" className="sr-only">
                  Write a comment
                </label>
                <input
                  id="reply-input"
                  type="text"
                  maxLength={LIMITS.COMMENT_CONTENT_MAX}
                  placeholder="Write a comment"
                  value={commentText}
                  onChange={(e) => {
                    setCommentText(e.target.value);
                    idempotencyKeyRef.current = crypto.randomUUID();
                  }}
                  className="min-h-11 w-full rounded-full border border-control-border bg-surface px-4 text-base text-text placeholder:text-text-muted"
                />
              </div>
              <Button type="submit" loading={submitting} disabled={!commentText.trim()}>
                Reply
              </Button>
            </div>
            <div className="mt-1 text-right text-[14px] leading-5 text-text-muted">
              {commentText.length}/{LIMITS.COMMENT_CONTENT_MAX}
            </div>
          </form>
        </>
      ) : null}
    </AppShell>
  );
}
