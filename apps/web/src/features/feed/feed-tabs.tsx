import Link from "next/link";

export function FeedTabs({ active }: { active: "following" | "explore" }) {
  return (
    <nav
      aria-label="Feed views"
      className="grid grid-cols-2 border-b border-border bg-surface text-center"
    >
      <Link
        href="/home"
        aria-current={active === "following" ? "page" : undefined}
        className={`flex min-h-11 items-center justify-center border-b-2 text-[15px] leading-5 font-semibold transition duration-150 ${
          active === "following"
            ? "border-primary text-primary"
            : "border-transparent text-text-muted hover:text-text"
        }`}
      >
        Following
      </Link>
      <Link
        href="/explore"
        aria-current={active === "explore" ? "page" : undefined}
        className={`flex min-h-11 items-center justify-center border-b-2 text-[15px] leading-5 font-semibold transition duration-150 ${
          active === "explore"
            ? "border-primary text-primary"
            : "border-transparent text-text-muted hover:text-text"
        }`}
      >
        Explore
      </Link>
    </nav>
  );
}
