import Link from "next/link";

export default function NotFound() {
  return (
    <main
      id="main-content"
      className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4"
    >
      <div className="flex w-full flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 text-center sm:p-8">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold">
          This page isn&apos;t available.
        </h1>
        <p className="text-[17px] leading-[26px] text-text-muted">
          The link may be broken or the account may no longer exist.
        </p>
        <Link
          href="/home"
          className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 py-2.5 text-[15px] leading-5 font-semibold text-on-primary hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    </main>
  );
}
