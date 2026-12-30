import Link from "next/link";

export default function PrivacyPage() {
  return (
    <main id="main-content" className="mx-auto max-w-2xl px-4 py-10">
      <div className="rounded-2xl border border-border bg-surface p-6 sm:p-8">
        <h1 className="font-heading text-[28px] leading-[34px] font-bold text-text">
          Privacy Policy
        </h1>
        <p className="mt-2 text-[14px] leading-5 text-text-muted">Last updated 2026-12-28</p>
        <div className="mt-6 flex flex-col gap-4 text-[17px] leading-[26px] text-text">
          <p>
            Circle collects only your email address (managed by Supabase Auth for sign-in and
            recovery) and the profile fields, posts, comments, likes, follows, blocks, and reports
            you create. Your email address is never shown on your public profile.
          </p>
          <p>
            Uploaded images are re-encoded to WebP with EXIF metadata removed. In v1, anyone with a
            published image URL can open it; deleting a post or avatar removes the stored image file
            (cached copies may persist until cache expiry).
          </p>
          <p>
            Infrastructure processors used to operate Circle: Vercel (web hosting), Render (API
            hosting), Supabase (authentication, PostgreSQL database, and object storage), and our
            configured email provider.
          </p>
          <p>
            Soft-deleted content is purged after 30 days, server logs are retained for 30 days, and
            encrypted backups are retained for 7 days.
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
