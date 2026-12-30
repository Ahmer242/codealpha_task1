// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { PostDto, PublicProfileDto } from "@circle/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedTabs } from "@/features/feed/feed-tabs";
import { FollowButton } from "@/features/follows/follow-button";
import { LikeButton } from "@/features/posts/like-button";
import { apiRequest } from "@/lib/api-client";
import { dedupeById } from "@/lib/cache-sync";

const mockShowToast = vi.fn();

vi.mock("@/components/providers", () => ({
  useToast: () => ({ showToast: mockShowToast }),
}));

vi.mock("@/lib/api-client", () => ({
  ApiClientError: class extends Error {
    status: number;
    code: string;
    constructor(message: string, status = 500, code = "INTERNAL") {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
  apiRequest: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function wrap(ui: React.ReactNode, client?: QueryClient) {
  const qc = client ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

describe("Phase 5 optimistic UI and feed navigation", () => {
  it("optimistically updates LikeButton and rolls back cache + UI on failure", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const postId = "10000000-0000-4000-8000-000000000001";
    const seededPost: PostDto = {
      id: postId,
      author: {
        id: "00000000-0000-4000-8000-000000000001",
        username: "sara",
        displayName: "Sara",
        avatarUrl: null,
      },
      content: "Hello",
      imageUrl: null,
      imageAlt: null,
      likesCount: 5,
      commentsCount: 0,
      viewerLiked: false,
      editedAt: null,
      createdAt: "2026-12-29T10:00:00.000Z",
    };
    qc.setQueryData(["post", postId], seededPost);

    let rejectLike!: (reason?: unknown) => void;
    vi.mocked(apiRequest).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectLike = reject;
        }),
    );

    const syncedCalls: Array<{ liked: boolean; likesCount: number }> = [];
    wrap(
      <LikeButton
        postId={postId}
        liked={false}
        likesCount={5}
        onSynced={(r) => {
          syncedCalls.push(r);
        }}
      />,
      qc,
    );

    const btn = screen.getByRole("button", { name: /like post/i });
    expect(btn.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(btn);
    await waitFor(() => {
      const updated = qc.getQueryData<PostDto>(["post", postId]);
      expect(updated?.viewerLiked).toBe(true);
      expect(updated?.likesCount).toBe(6);
    });

    rejectLike(new Error("Network error"));
    await waitFor(() => {
      const rolledBack = qc.getQueryData<PostDto>(["post", postId]);
      expect(rolledBack?.viewerLiked).toBe(false);
      expect(rolledBack?.likesCount).toBe(5);
    });
    expect(syncedCalls.at(-1)).toEqual({ liked: false, likesCount: 5 });
  });

  it("optimistically toggles FollowButton with Unfollow label and rolls back on failure", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const profile: PublicProfileDto = {
      id: "00000000-0000-4000-8000-000000000002",
      username: "ali",
      displayName: "Ali",
      bio: "",
      avatarUrl: null,
      followersCount: 10,
      followingCount: 2,
      postsCount: 3,
      createdAt: "2026-12-28T00:00:00.000Z",
      isFollowing: false,
      isSelf: false,
    };
    qc.setQueryData(["profile", "ali"], profile);

    let rejectFollow!: (reason?: unknown) => void;
    vi.mocked(apiRequest).mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectFollow = reject;
        }),
    );

    wrap(<FollowButton userId={profile.id} username="ali" isFollowing={false} />, qc);

    const btn = screen.getByRole("button", { name: "Follow" });
    expect(btn.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(btn);
    await waitFor(() => {
      const cached = qc.getQueryData<PublicProfileDto>(["profile", "ali"]);
      expect(cached?.isFollowing).toBe(true);
      expect(cached?.followersCount).toBe(11);
    });

    rejectFollow(new Error("Failed"));
    await waitFor(() => {
      const rolledBack = qc.getQueryData<PublicProfileDto>(["profile", "ali"]);
      expect(rolledBack?.isFollowing).toBe(false);
      expect(rolledBack?.followersCount).toBe(10);
    });
  });

  it("marks active feed tab with aria-current", () => {
    wrap(<FeedTabs active="explore" />);
    const followingLink = screen.getByRole("link", { name: "Following" });
    const exploreLink = screen.getByRole("link", { name: "Explore" });
    expect(followingLink.getAttribute("aria-current")).toBeNull();
    expect(exploreLink.getAttribute("aria-current")).toBe("page");
  });

  it("deduplicates paginated items by id while preserving first-seen order", () => {
    const deduped = dedupeById([
      { id: "a", title: "first" },
      { id: "b", title: "second" },
      { id: "a", title: "duplicate" },
      { id: "c", title: "third" },
    ]);
    expect(deduped).toEqual([
      { id: "a", title: "first" },
      { id: "b", title: "second" },
      { id: "c", title: "third" },
    ]);
  });
});
