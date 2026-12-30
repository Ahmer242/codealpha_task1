"use client";

import { Compass, Home, LogOut, PlusSquare, Search, Settings, User } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import type { OwnProfileDto } from "@circle/shared";
import { WhoToFollow } from "@/features/follows/who-to-follow";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { ThemeToggle } from "./theme-toggle";
import { Avatar } from "./ui/avatar";

export interface AppShellProps {
  profile: OwnProfileDto | null;
  children: ReactNode;
}

export function AppShell({ profile, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();

  const profileHref = profile ? `/u/${profile.username}` : "/onboarding";

  const navItems = [
    { href: "/home", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/search", label: "Search", icon: Search },
    { href: profileHref, label: "Profile", icon: User },
    { href: "/settings", label: "Settings", icon: Settings },
  ];

  async function handleSignOut() {
    const supabase = getBrowserSupabaseClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-bg text-text">
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-surface px-3 py-2 sm:px-4 md:hidden">
        <Link
          href="/home"
          className="inline-flex items-center gap-2 font-heading text-[22px] leading-7 font-bold text-text"
        >
          <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
          <span>Circle</span>
        </Link>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Link
            href={profileHref}
            aria-label="Your profile"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full"
          >
            <Avatar src={profile?.avatarUrl} name={profile?.displayName ?? "Circle"} size={32} />
          </Link>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-[1200px] justify-center">
        {/* Tablet icon rail (768–1199) & Desktop labeled sidebar (>=1200) */}
        <aside className="hidden md:sticky md:top-0 md:flex md:h-screen md:w-20 md:shrink-0 md:flex-col md:justify-between md:border-r md:border-border md:bg-surface md:px-3 md:py-6 xl:w-60 xl:px-4">
          <div className="flex flex-col gap-6">
            <Link
              href="/home"
              className="flex min-h-11 items-center justify-center gap-2 rounded-full px-2 font-heading text-[22px] leading-7 font-bold text-text xl:justify-start"
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              <span className="xl:hidden">C</span>
              <span className="hidden xl:inline">Circle</span>
            </Link>
            <nav aria-label="Primary navigation" className="flex flex-col gap-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href !== "/home" && pathname.startsWith(item.href));
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center justify-center gap-3 rounded-full px-3 text-[15px] leading-5 font-semibold transition duration-150 xl:justify-start ${
                      active ? "bg-primary text-on-primary" : "text-text hover:bg-bg"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="hidden xl:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex flex-col items-center gap-2 xl:flex-row-reverse xl:items-center xl:justify-between">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => {
                void handleSignOut();
              }}
              aria-label="Sign out"
              className="flex min-h-11 cursor-pointer items-center justify-center gap-3 rounded-full px-3 text-[15px] leading-5 font-semibold text-text-muted hover:bg-bg hover:text-text xl:justify-start"
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">Sign out</span>
            </button>
          </div>
        </aside>

        {/* Main single column (max 640 px) */}
        <main
          id="main-content"
          className="min-h-screen w-full max-w-[640px] min-w-0 flex-1 border-border bg-surface pb-[76px] md:border-r md:pb-8"
        >
          {children}
        </main>

        {/* Desktop right suggestions column (>=1200) */}
        <aside className="hidden xl:block xl:w-80 xl:shrink-0 xl:px-6 xl:py-6">
          <WhoToFollow profile={profile} />
        </aside>
      </div>

      {/* Mobile bottom tab bar (<768) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-border bg-surface px-1 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden"
      >
        <Link
          href="/home"
          aria-label="Home"
          className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold sm:text-[12px] ${
            pathname === "/home" ? "text-primary" : "text-text-muted"
          }`}
        >
          <Home className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Home</span>
        </Link>
        <Link
          href="/explore"
          aria-label="Explore"
          className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold sm:text-[12px] ${
            pathname === "/explore" ? "text-primary" : "text-text-muted"
          }`}
        >
          <Compass className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Explore</span>
        </Link>
        <Link
          href="/home"
          aria-label="New post"
          className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-primary sm:text-[12px]"
        >
          <PlusSquare className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Post</span>
        </Link>
        <Link
          href="/search"
          aria-label="Search"
          className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold sm:text-[12px] ${
            pathname === "/search" ? "text-primary" : "text-text-muted"
          }`}
        >
          <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Search</span>
        </Link>
        <Link
          href={profileHref}
          aria-label="Me"
          className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold sm:text-[12px] ${
            pathname.startsWith("/u/") ? "text-primary" : "text-text-muted"
          }`}
        >
          <User className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="truncate">Me</span>
        </Link>
      </nav>
    </div>
  );
}
