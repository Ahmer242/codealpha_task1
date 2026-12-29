// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppProviders } from "@/components/providers";
import { formatRelativeTime } from "@/lib/format-time";
import { CommentItem } from "./comment-item";
import { PostCard } from "./post-card";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient();
  return (
    <QueryClientProvider client={client}>
      <AppProviders>{children}</AppProviders>
    </QueryClientProvider>
  );
}

describe("Phase 4 PostCard, CommentItem, and relative time", () => {
  it("formats relative timestamps cleanly", () => {
    const now = Date.parse("2026-12-29T12:00:00.000Z");
    expect(formatRelativeTime("2026-12-29T11:59:45.000Z", now)).toBe("just now");
    expect(formatRelativeTime("2026-12-29T11:50:00.000Z", now)).toBe("10m");
    expect(formatRelativeTime("2026-12-29T10:00:00.000Z", now)).toBe("2h");
  });

  it("renders PostCard with Edited label, fallback image alt text, and plain text", () => {
    render(
      <Wrapper>
        <PostCard
          viewerId="00000000-0000-4000-8000-000000000001"
          post={{
            id: "00000000-0000-4000-8000-000000000010",
            author: {
              id: "00000000-0000-4000-8000-000000000001",
              username: "sara",
              displayName: "Sara Khan",
              avatarUrl: null,
            },
            content: "<script>alert(1)</script> Hello Circle",
            imageUrl: "https://example.supabase.co/storage/v1/object/public/media/posts/1.webp",
            imageAlt: null,
            likesCount: 4,
            commentsCount: 2,
            viewerLiked: false,
            editedAt: "2026-12-29T11:00:00.000Z",
            createdAt: "2026-12-29T10:00:00.000Z",
          }}
        />
      </Wrapper>,
    );

    expect(screen.getByText("<script>alert(1)</script> Hello Circle")).toBeDefined();
    expect(screen.getByText("· Edited")).toBeDefined();
    expect(screen.getByAltText("Image posted by Sara Khan")).toBeDefined();
  });

  it("renders CommentItem with delete control only when permitted", () => {
    const { rerender } = render(
      <Wrapper>
        <CommentItem
          isLast={false}
          onDelete={() => {}}
          comment={{
            id: "00000000-0000-4000-8000-000000000020",
            postId: "00000000-0000-4000-8000-000000000010",
            author: {
              id: "00000000-0000-4000-8000-000000000002",
              username: "ali",
              displayName: "Ali",
              avatarUrl: null,
            },
            content: "Great post",
            canDelete: true,
            createdAt: "2026-12-29T11:00:00.000Z",
          }}
        />
      </Wrapper>,
    );
    expect(screen.getByLabelText("Delete comment")).toBeDefined();

    rerender(
      <Wrapper>
        <CommentItem
          isLast
          onDelete={() => {}}
          comment={{
            id: "00000000-0000-4000-8000-000000000020",
            postId: "00000000-0000-4000-8000-000000000010",
            author: {
              id: "00000000-0000-4000-8000-000000000002",
              username: "ali",
              displayName: "Ali",
              avatarUrl: null,
            },
            content: "Great post",
            canDelete: false,
            createdAt: "2026-12-29T11:00:00.000Z",
          }}
        />
      </Wrapper>,
    );
    expect(screen.queryByLabelText("Delete comment")).toBeNull();
  });
});
