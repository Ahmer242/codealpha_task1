# PRD.md: Product Requirement Document
Product: **Circle** (working name), a mini social media app
Related: TRD.md (how it is built), UIUX.md (how it looks), BACKEND_SCHEMA.md (data and API)

## 1. Overview
Circle is a responsive web app where people create a profile, publish short posts (text, optionally one image), comment, like, and follow each other. It must be small enough to finish and built to production standards: secure, tested, observable and safely deployable.

## 2. Goals
1. A new user can sign up, set up a profile and publish a first post in under 3 minutes.
2. Core actions feel instant (optimistic UI with rollback on failure).
3. No user can read or change data they are not allowed to.
4. Every change reaches production only through automated checks, and can be rolled back.

### Non-goals (v1)
Direct messages, stories, video, notifications, private accounts and follow requests, hashtags, reposts, ranked or ML feeds, ads, payments, native apps, social login, admin dashboard (reports are reviewed in the database).

## 3. Target users
| Persona | Need |
|---|---|
| Creator (18–30, mostly on a phone) | Post quickly, see reactions, grow followers |
| Reader | Follow interesting people, browse a clean feed, comment |
| Maintainer (the developer) | Readable code, easy deploys, clear logs |
Minimum age: 13, confirmed by a checkbox at onboarding (along with terms acceptance).

## 4. Key features and acceptance criteria
P0 = required for launch, P1 = required, built after P0.

| ID | Feature | Acceptance criteria | Priority |
|---|---|---|---|
| F1 | Sign up, verify email, sign in, sign out, reset password | Unverified users cannot create content. Auth errors do not reveal whether an email is registered. | P0 |
| F2 | Onboarding | Unique username (`a-z 0-9 _`, 3–30, case-insensitive, reserved words blocked), display name 1–50, age 13+ and terms acceptance recorded with server timestamps. | P0 |
| F3 | Profiles | View avatar, name, bio (≤160), counts and posts. Owner can edit. Email is never shown. | P0 |
| F4 | Posts | Create (text 1–500 and/or one image), edit own text and/or image alt text (not the image; marked "Edited"), delete own with confirmation. | P0 |
| F5 | Comments | Add (1–300) and delete own. A post author can delete any comment on their post. Flat list, oldest first. | P0 |
| F6 | Likes | Like and unlike posts. Repeated requests never double count. | P0 |
| F7 | Follow | Follow and unfollow. Cannot follow yourself. Follower and following lists. | P0 |
| F8 | Feeds | "Following" (own and followed posts) and "Explore" (all posts), newest first, cursor pagination. | P0 |
| F9 | Search | Find people by username or display name prefix (min 2 characters). | P1 |
| F10 | Block and report | Blocking removes follows both ways and hides each from the other. Report posts, comments or users (self-reports rejected; repeat reports return 200). | P1 |
| F11 | Privacy controls | Download own data as JSON. Delete account permanently after re-authentication. | P1 |

## 5. Visibility rules
- All app content requires a signed-in user. Only landing, auth, terms and privacy pages are public.
- Soft-deleted content is invisible to everyone through the app.
- A block hides profiles, posts and comments in both directions; hidden items return "not found".

## 6. Success metrics
Targets are starting assumptions; revise them after the first 4 weeks of real use.

| Metric | Target | Source |
|---|---|---|
| Activation: sign-ups who publish or follow within 24 h | ≥ 60% | Database query |
| Week-1 retention | ≥ 25% | Sign-in and activity data |
| API read latency p95 | < 300 ms | API logs |
| API write latency p95 (excluding image upload) | < 600 ms | API logs |
| Server error rate (5xx) | < 0.5% | API logs |
| Availability | ≥ 99.5% monthly | Uptime monitor |
| Core Web Vitals (p75, mobile) | LCP < 2.5 s, INP < 200 ms, CLS < 0.1 | Lighthouse in CI and field data |
| Open critical/high dependency vulnerabilities | 0 at release | CI audit |

## 7. Release definition of done
All P0 and P1 acceptance criteria pass in staging; CI is green; the security checklist in TRD §8 is complete; a rollback has been rehearsed once; privacy policy and terms pages exist.

## 8. Risks
| Risk | Mitigation |
|---|---|
| Spam and abuse | Email verification, rate limits, report and block |
| Scope creep | Non-goals list; changes require editing this file first |
| Free hosting tiers sleeping or capped | Check current limits before launch; upgrade if latency targets fail |
