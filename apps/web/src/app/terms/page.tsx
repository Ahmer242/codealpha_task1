import Link from "next/link";

export default function TermsPage() {
  return (
    <main id="main-content" className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Terms of Service
        </h1>
        <p className="mt-2 text-[14px] leading-5 text-text-muted">Version 2026-12-28</p>
        <div className="mt-6 flex flex-col gap-4 text-[17px] leading-[26px] text-text">
          <p>
            You must be at least 13 years old to use Circle. You are responsible for the content you
            post and agree not to spam, harass, impersonate others, or upload unlawful material.
          </p>
          <p>
            We may remove content or suspend accounts that violate these rules. You can export your
            data or permanently delete your account at any time from Settings.
          </p>
        </div>
        <div className="mt-8">
          <Link href="/" className="text-[15px] font-semibold text-primary hover:underline">
            Back to Circle
          </Link>
        </div>
      </div>
    </main>
  );
}
