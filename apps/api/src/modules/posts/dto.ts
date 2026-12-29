import type { PostDto } from "@circle/shared";
import { buildPublicMediaUrl } from "../../lib/supabase.js";

export interface PostAuthorRecord {
  id: string;
  username: string;
  displayName: string;
  avatarPath: string | null;
}

export interface PostWithRelations {
  id: string;
  authorId: string;
  content: string;
  imagePath: string | null;
  imageAlt: string | null;
  likesCount: number;
  commentsCount: number;
  editedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  author: PostAuthorRecord;
  likes?: Array<{ userId: string }>;
}

export function toPostDto(post: PostWithRelations, supabaseUrl: string): PostDto {
  return {
    id: post.id,
    author: {
      id: post.author.id,
      username: post.author.username,
      displayName: post.author.displayName,
      avatarUrl: buildPublicMediaUrl(supabaseUrl, post.author.avatarPath),
    },
    content: post.content,
    imageUrl: buildPublicMediaUrl(supabaseUrl, post.imagePath),
    imageAlt: post.imageAlt,
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    viewerLiked: (post.likes?.length ?? 0) > 0,
    editedAt: post.editedAt ? post.editedAt.toISOString() : null,
    createdAt: post.createdAt.toISOString(),
  };
}
