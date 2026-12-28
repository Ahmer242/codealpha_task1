import { faker } from "@faker-js/faker";
import { isReservedUsername, LIMITS } from "@circle/shared";

export interface SeedProfile {
  id: string;
  username: string;
  displayName: string;
  bio: string;
  ageConfirmedAt: Date;
  termsAcceptedAt: Date;
  termsVersion: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export interface SeedPost {
  id: string;
  authorId: string;
  content: string;
  likesCount: number;
  commentsCount: number;
  createdAt: Date;
}

export interface SeedComment {
  id: string;
  postId: string;
  authorId: string;
  content: string;
  createdAt: Date;
}

export interface SeedLike {
  userId: string;
  postId: string;
}

export interface SeedFollow {
  followerId: string;
  followeeId: string;
}

export interface SeedBlock {
  blockerId: string;
  blockedId: string;
}

export interface SeedDataset {
  profiles: SeedProfile[];
  posts: SeedPost[];
  comments: SeedComment[];
  likes: SeedLike[];
  follows: SeedFollow[];
  blocks: SeedBlock[];
}

function atOrThrow<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) {
    throw new Error(`Missing item at index ${String(index)}`);
  }
  return item;
}

function deterministicUuid(prefix: string, index: number): string {
  const hex = index.toString(16).padStart(12, "0");
  return `00000000-0000-4000-${prefix}-${hex}`;
}

function makeFakeUsername(index: number): string {
  const raw = faker.internet
    .username()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  const base =
    raw.length >= LIMITS.USERNAME_MIN ? raw.slice(0, 22) : `circle_user_${String(index)}`;
  const candidate = `${base}_${String(index)}`.slice(0, LIMITS.USERNAME_MAX);
  return isReservedUsername(candidate) ? `member_${String(index)}` : candidate;
}

export function buildSeedData(): SeedDataset {
  faker.seed(20261228);

  const now = new Date("2026-12-28T12:00:00.000Z");
  const profiles: SeedProfile[] = [];
  const usedUsernames = new Set<string>();

  for (let i = 1; i <= 10; i++) {
    let username = makeFakeUsername(i);
    while (usedUsernames.has(username) || isReservedUsername(username)) {
      username = `member_${String(i)}_${String(usedUsernames.size)}`;
    }
    usedUsernames.add(username);

    profiles.push({
      id: deterministicUuid("8001", i),
      username,
      displayName: faker.person.fullName().slice(0, LIMITS.DISPLAY_NAME_MAX),
      bio: faker.lorem.sentence().slice(0, LIMITS.BIO_MAX),
      ageConfirmedAt: now,
      termsAcceptedAt: now,
      termsVersion: LIMITS.TERMS_VERSION,
      followersCount: 0,
      followingCount: 0,
      postsCount: 0,
    });
  }

  const blocks: SeedBlock[] = [
    { blockerId: atOrThrow(profiles, 8).id, blockedId: atOrThrow(profiles, 9).id },
  ];

  const isBlockedPair = (a: string, b: string): boolean =>
    blocks.some(
      (blk) =>
        (blk.blockerId === a && blk.blockedId === b) ||
        (blk.blockerId === b && blk.blockedId === a),
    );

  const follows: SeedFollow[] = [];
  for (let i = 0; i < profiles.length; i++) {
    const follower = atOrThrow(profiles, i);
    for (let offset = 1; offset <= 3; offset++) {
      const followee = atOrThrow(profiles, (i + offset) % profiles.length);
      if (follower.id !== followee.id && !isBlockedPair(follower.id, followee.id)) {
        follows.push({ followerId: follower.id, followeeId: followee.id });
        follower.followingCount += 1;
        followee.followersCount += 1;
      }
    }
  }

  const posts: SeedPost[] = [];
  for (let i = 1; i <= 25; i++) {
    const author = atOrThrow(profiles, (i - 1) % profiles.length);
    const createdAt = new Date(now.getTime() - (26 - i) * 3_600_000);
    posts.push({
      id: deterministicUuid("8002", i),
      authorId: author.id,
      content: faker.lorem.paragraph().slice(0, LIMITS.POST_CONTENT_MAX),
      likesCount: 0,
      commentsCount: 0,
      createdAt,
    });
    author.postsCount += 1;
  }

  const comments: SeedComment[] = [];
  for (let i = 1; i <= 30; i++) {
    const post = atOrThrow(posts, (i - 1) % posts.length);
    const author = atOrThrow(profiles, (i + 2) % profiles.length);
    if (isBlockedPair(post.authorId, author.id)) {
      continue;
    }
    comments.push({
      id: deterministicUuid("8003", i),
      postId: post.id,
      authorId: author.id,
      content: faker.lorem.sentence().slice(0, LIMITS.COMMENT_CONTENT_MAX),
      createdAt: new Date(post.createdAt.getTime() + i * 60_000),
    });
    post.commentsCount += 1;
  }

  const likes: SeedLike[] = [];
  for (let pIdx = 0; pIdx < posts.length; pIdx++) {
    const post = atOrThrow(posts, pIdx);
    for (let uOffset = 1; uOffset <= 3; uOffset++) {
      const liker = atOrThrow(profiles, (pIdx + uOffset) % profiles.length);
      if (!isBlockedPair(post.authorId, liker.id)) {
        likes.push({ userId: liker.id, postId: post.id });
        post.likesCount += 1;
      }
    }
  }

  return { profiles, posts, comments, likes, follows, blocks };
}
