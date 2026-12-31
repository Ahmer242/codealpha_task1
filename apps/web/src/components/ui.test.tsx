// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileHeader } from "./profile-header";
import { AppProviders } from "./providers";
import { ThemeToggle } from "./theme-toggle";
import { Avatar } from "./ui/avatar";
import { TextField } from "./ui/field";
import { TurnstileField } from "./ui/turnstile";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));

describe("Phase 3 UI components", () => {
  it("renders TextField with accessible label, error, and character counter", () => {
    render(
      <TextField
        label="Username"
        value="ab"
        onChange={() => {}}
        maxLength={30}
        currentLength={2}
        error="Too short"
      />,
    );

    const input = screen.getByLabelText("Username");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Too short");
    expect(screen.getByText("2/30")).toBeDefined();
  });

  it("renders Avatar initials fallback and ProfileHeader without email", () => {
    render(<Avatar src={null} name="Sara Khan" size={96} />);
    expect(screen.getByText("SK")).toBeDefined();

    render(
      <AppProviders>
        <ProfileHeader
          profile={{
            id: "00000000-0000-4000-8000-000000000001",
            username: "sara_khan",
            displayName: "Sara Khan",
            bio: "Hello",
            avatarUrl: null,
            followersCount: 12,
            followingCount: 5,
            postsCount: 3,
            createdAt: "2026-12-28T00:00:00.000Z",
            isFollowing: false,
            isSelf: true,
          }}
        />
      </AppProviders>,
    );
    expect(screen.getByText("@sara_khan")).toBeDefined();
    expect(screen.getByText("Edit profile")).toBeDefined();
  });

  it("toggles between light and dark mode with a single mode icon button", () => {
    window.localStorage.clear();
    render(
      <AppProviders>
        <ThemeToggle />
      </AppProviders>,
    );

    const toggleToDark = screen.getByRole("button", { name: "Switch to dark mode" });
    fireEvent.click(toggleToDark);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    const toggleToLight = screen.getByRole("button", { name: "Switch to light mode" });
    fireEvent.click(toggleToLight);
    expect(document.documentElement.classList.contains("light")).toBe(true);
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
  });

  it("renders TurnstileField explicitly when site key is configured and resets cleanly", () => {
    const prevKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    const prevTurnstile = window.turnstile;
    const renderMock = vi
      .fn()
      .mockImplementation((_el, opts: { callback: (t: string) => void }) => {
        opts.callback("test-turnstile-token");
        return "widget-1";
      });
    const resetMock = vi.fn();
    const removeMock = vi.fn();
    const onTokenChange = vi.fn();

    try {
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "0x4AAAAAAHLXGXilgXH1RzK2";
      window.turnstile = { render: renderMock, reset: resetMock, remove: removeMock };

      const { rerender, unmount } = render(
        <TurnstileField action="login" onTokenChange={onTokenChange} resetCounter={0} />,
      );

      expect(renderMock).toHaveBeenCalledTimes(1);
      expect(renderMock.mock.calls[0]?.[1]).toMatchObject({
        sitekey: "0x4AAAAAAHLXGXilgXH1RzK2",
        action: "login",
      });
      expect(onTokenChange).toHaveBeenCalledWith("test-turnstile-token");

      rerender(<TurnstileField action="login" onTokenChange={onTokenChange} resetCounter={1} />);
      expect(resetMock).toHaveBeenCalledWith("widget-1");
      expect(onTokenChange).toHaveBeenLastCalledWith(undefined);

      unmount();
      expect(removeMock).toHaveBeenCalledWith("widget-1");
    } finally {
      process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = prevKey;
      window.turnstile = prevTurnstile;
    }
  });
});
