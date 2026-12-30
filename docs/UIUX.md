# UIUX.md: Design Document
Product: Circle. Mobile-first. Follow this file exactly; do not invent colors, sizes or components.

## 1. Design principles
1. Content first: quiet chrome, the posts carry the color.
2. One memorable element: the **thread line**, a 2 px vertical line joining a post's avatar to its comments, so a conversation reads as one thing.
3. Every action gives feedback; every failure says how to recover.
4. Accessible by default (WCAG 2.2 AA).

## 2. Color tokens
60-30-10 palette:
- **60% Dominant:** Warm Ivory `#F8F7F4` (light) / `#171717` (dark) canvas, paired with elevated `#FFFFFF` / `#242424` surfaces
- **30% Structural & Ink:** Near Black `#202020` (light) / `#EAE8E3` (dark) typography, secondary `#77736F` / `#A5A19B`, borders `#E7E4DF` / `#353535`
- **10% Accent:** Terracotta Red `#C84B31` (light) / `#E16A50` (dark) for primary CTAs, active tabs/nav, links, likes, and focus rings

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` (`--background`) | #F8F7F4 | #171717 | Page canvas (60%) |
| `surface` (`--surface`) | #FFFFFF | #242424 | Posts, cards, dialogs |
| `text` (`--foreground`) | #202020 | #EAE8E3 | Primary body & headings (30%) |
| `text-muted` (`--secondary`) | #77736F | #A5A19B | Meta, muted labels |
| `border` (`--border`) | #E7E4DF | #353535 | Dividers |
| `control-border` | #77736F | #A5A19B | Inputs, secondary buttons |
| `primary` (`--accent`) | #C84B31 | #E16A50 | Primary actions, links, focus (10%) |
| `on-primary` | #FFFFFF | #171717 | Text on primary |
| `like` | #C84B31 | #E16A50 | Liked state |
| `success` | #1F6F43 | #66D196 | Confirmations |
| `danger` | #B42318 | #FF8A80 | Destructive, errors |

Define as CSS variables in Tailwind 4 `@theme`. Theme follows the system, with a manual toggle. Never signal state by color alone (liked = filled heart and `aria-pressed`). Verify contrast with automated checks.

## 3. Typography
Load with `next/font`. Headings: **Bricolage Grotesque** (600, 700). Body and UI: **Source Sans 3** (400, 600). Fallback `system-ui, sans-serif`.

| Style | Size / line height | Weight |
|---|---|---|
| Display (landing) | 40/44 (mobile 32/36) | 700 |
| H1 | 28/34 | 700 |
| H2 | 22/28 | 600 |
| Body | 17/26 | 400 |
| UI label | 15/20 | 600 |
| Meta | 14/20 | 400 |

Sentence case everywhere. Inputs are at least 16 px.

## 4. Layout and visual style
- Spacing scale: 4, 8, 12, 16, 24, 32, 48.
- Radius: inputs 8, dialogs 16, buttons and avatars fully round.
- Feed is a single column, max 640 px, posts separated by dividers (not floating cards). Shadows only on overlays.
- Breakpoints: < 768 bottom tab bar; 768–1199 icon rail; ≥ 1200 labeled sidebar plus suggestions column.
- Icons: Lucide, 20 px. Motion 150–200 ms, only in response to actions; respect `prefers-reduced-motion`.

## 5. Components
Every interactive component defines: default, hover, focus-visible (2 px primary ring), active, disabled, loading.

| Component | Notes |
|---|---|
| Button | primary, secondary, ghost, danger; min target 44×44 |
| TextField / TextArea | Visible label, helper, error linked with `aria-describedby`, character counter |
| Avatar | 32, 40, 96; initials fallback |
| PostCard | Author, username, relative time, "Edited", text, image (reserved aspect ratio), like, comment, menu |
| CommentItem | On the thread line; delete when permitted |
| Composer | Text, one image with preview and alt text field, counter, Publish |
| LikeButton | Optimistic, `aria-pressed`, count |
| FollowButton | Follow / Following; on hover or focus shows Unfollow |
| ProfileHeader | Avatar, name, bio, counts, Follow or Edit profile |
| Tabs | Following, Explore |
| Dialog / Menu | Focus trapped, Esc closes, focus returns (use Radix primitives) |
| Toast | `aria-live=polite`; errors offer Retry |
| Skeleton, EmptyState, ErrorState | Required on every data view |

## 6. Screens and wireframes
Routes: `/`, `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/auth/confirm`, `/onboarding`, `/home`, `/explore`, `/search`, `/u/[username]`, `/u/[username]/followers`, `/u/[username]/following`, `/p/[postId]`, `/settings`, `/terms`, `/privacy`.

### Home (mobile)
```
┌──────────────────────────┐
│ Circle              (av) │
│ [Following]    Explore   │
├──────────────────────────┤
│ (av) What's on your mind?│
├──────────────────────────┤
│ (av) Sara @sara · 2h  ⋯  │
│      Post text here      │
│      [     image      ]  │
│      ♡ 12      💬 3      │
├──────────────────────────┤
│ Home  Explore  +  Search  Me │
└──────────────────────────┘
```
### Home (desktop)
```
┌──────────┬────────────────────┬──────────────┐
│ Circle   │ Following | Explore│ Search       │
│ Home     │ [ Composer       ] │ Who to follow│
│ Explore  │ ─ PostCard ─────── │ (av) name [+]│
│ Search   │ ─ PostCard ─────── │              │
│ Profile  │                    │              │
│ Settings │                    │              │
└──────────┴────────────────────┴──────────────┘
```
### Post with comments
```
┌──────────────────────────┐
│ ←  Post                  │
│ (av) Sara @sara          │
│  │   Post text           │
│  │   ♡ 12   💬 2         │
│ (av) Ali: comment        │
│  │                       │
│ (av) Mina: comment       │
├──────────────────────────┤
│ [ Write a comment ] Reply│
└──────────────────────────┘
```
### Profile
```
┌──────────────────────────┐
│ (  96px  )  [Follow]  ⋯  │
│ Sara Khan                │
│ @sara                    │
│ Bio text                 │
│ 24 posts  80 followers  51 following │
├──────────────────────────┤
│ posts…                   │
└──────────────────────────┘
```
### Sign up / onboarding / settings
Centered single column, max 400 px. Sign up: email, password (min 10, show/hide). Onboarding: username with live availability, display name, avatar (skippable; creates profile first, then uploads avatar and calls `PATCH /me`—if upload fails, keep profile and offer retry), bio, age (13+) and terms checkbox. Settings: profile, appearance, blocked users, download data, sign out, delete account (separate danger area with Turnstile-protected password re-authentication).

"Who to follow" = up to 3 most-followed accounts you do not follow or block.

## 7. User flows
```mermaid
flowchart TD
  L[Landing] --> S[Sign up] --> V[Verify email] --> O[Onboarding] --> H[Home]
  H -->|empty feed| E[Explore] --> P[Profile] --> F[Follow] --> H
  H --> C[Compose] --> Pub{Saved?}
  Pub -->|yes| H
  Pub -->|no| R[Keep draft, show error and Retry] --> C
  H --> D[Post] --> M[Comment]
  Set[Settings] --> Del[Delete account] --> Re[Re-enter password] --> Cf[Type username] --> L
```

## 8. Interface copy
| Situation | Copy |
|---|---|
| Empty Following feed | "Your feed is empty. Find people to follow." [Explore] |
| No comments | "No comments yet. Start the conversation." |
| Publish success | "Published." |
| Publish failure | "Couldn't publish. Your draft is saved. Try again." |
| Rate limited | "Too many actions. Try again in {n} seconds." |
| Offline | "You're offline. Reconnect to continue." |
| Not found | "This page isn't available." |
| Delete post | "Delete this post? This can't be undone." [Delete] [Cancel] |

## 9. Accessibility checklist
Semantic landmarks and one H1 per page; full keyboard use; skip link; image alt text (author-provided, ≤ 200, fallback "Image posted by {name}"); "Load more" button in addition to infinite scroll; text scales to 200%; works at 320 px width.
