// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { OwnProfileDto } from "@circle/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "@/lib/api-client";
import { AccountSafetySection } from "./account-safety-section";
import { ReportDialog } from "./report-dialog";

const mockShowToast = vi.fn();
const mockReplace = vi.fn();
const mockRefresh = vi.fn();
const mockSignOut = vi.fn(() => Promise.resolve({ error: null }));
const mockGetUser = vi.fn(() =>
  Promise.resolve({ data: { user: { email: "sara@test.dev" } }, error: null }),
);
const mockSignInWithPassword = vi.fn(() => Promise.resolve({ data: {}, error: null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace, push: vi.fn(), refresh: mockRefresh }),
}));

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

vi.mock("@/lib/supabase/client", () => ({
  getBrowserSupabaseClient: () => ({
    auth: {
      signOut: mockSignOut,
      getUser: mockGetUser,
      signInWithPassword: mockSignInWithPassword,
    },
  }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const SAMPLE_PROFILE: OwnProfileDto = {
  id: "00000000-0000-4000-8000-000000000001",
  username: "sara",
  displayName: "Sara Khan",
  bio: "",
  avatarUrl: null,
  followersCount: 0,
  followingCount: 0,
  postsCount: 0,
  ageConfirmedAt: "2026-12-28T00:00:00.000Z",
  termsAcceptedAt: "2026-12-28T00:00:00.000Z",
  termsVersion: "2026-12-28",
  createdAt: "2026-12-28T00:00:00.000Z",
};

describe("Phase 6 safety & account UI", () => {
  it("validates and submits ReportDialog against POST /reports", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({
      id: "90000000-0000-4000-8000-000000000001",
      targetType: "POST",
      targetId: "10000000-0000-4000-8000-000000000001",
      createdAt: "2026-12-29T10:00:00.000Z",
    });

    const onOpenChange = vi.fn();
    render(
      <ReportDialog
        open
        onOpenChange={onOpenChange}
        targetType="POST"
        targetId="10000000-0000-4000-8000-000000000001"
        targetLabel="@ali's post"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));
    expect(screen.getByRole("alert").textContent).toContain("describe why");

    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Spam post" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit report" }));

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith("/reports", {
        method: "POST",
        body: {
          targetType: "POST",
          targetId: "10000000-0000-4000-8000-000000000001",
          reason: "Spam post",
        },
      });
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockShowToast).toHaveBeenCalledWith({
      message: "Thanks for your report.",
      variant: "success",
    });
  });

  it("re-authenticates password, deletes account, and signs out to landing page", async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce({ status: "DELETING", step: "DONE" });
    const qc = new QueryClient();

    render(
      <QueryClientProvider client={qc}>
        <AccountSafetySection profile={SAMPLE_PROFILE} />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Delete account" }));
    fireEvent.change(screen.getByLabelText("Current password"), {
      target: { value: "my-strong-password" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => {
      expect(mockSignInWithPassword).toHaveBeenCalledWith({
        email: "sara@test.dev",
        password: "my-strong-password",
        options: undefined,
      });
    });

    const usernameInput = await screen.findByLabelText("Username");
    fireEvent.change(usernameInput, { target: { value: "sara" } });
    fireEvent.click(screen.getByRole("button", { name: "Permanently delete" }));

    await waitFor(() => {
      expect(apiRequest).toHaveBeenCalledWith("/me", {
        method: "DELETE",
        body: { confirmUsername: "sara" },
      });
    });
    expect(mockSignOut).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith("/");
  });
});
