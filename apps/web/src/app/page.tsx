import Link from "next/link";

export default function LandingPage() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-xl flex-col justify-between px-4 py-10"
    >
      <header className="flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-heading text-[22px] leading-7 font-bold text-text">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
          <span>Circle</span>
        </span>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-control-border bg-surface px-4 py-2 text-[15px] leading-5 font-semibold text-text hover:bg-bg"
        >
          Sign in
        </Link>
      </header>

      <section className="my-8 flex flex-col gap-5 rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 className="font-heading text-[32px] leading-9 font-bold text-text sm:text-[40px] sm:leading-[44px]">
          Quiet conversations with people you care about.
        </h1>
        <p className="text-[17px] leading-[26px] text-text-muted">
          Share short posts and photos, follow friends, and read a clean chronological feed with no
          noise.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/signup"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
          >
            Create account
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-full border border-control-border bg-surface px-6 py-2.5 text-[15px] leading-5 font-semibold text-text hover:bg-bg"
          >
            Sign in
          </Link>
        </div>
      </section>

      <footer className="flex flex-wrap gap-4 border-t border-border pt-4 text-[14px] leading-5 text-text">
        <Link href="/terms" className="hover:underline">
          Terms of Service
        </Link>
        <Link href="/privacy" className="hover:underline">
          Privacy Policy
        </Link>
      </footer>
    </main>
  );
}
