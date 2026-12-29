import { notFoundError, type LikeResultDto } from "@circle/shared";
import type { LikeRepository } from "./repository.js";

export interface LikeService {
  likePost: (userId: string, postId: string) => Promise<LikeResultDto>;
  unlikePost: (userId: string, postId: string) => Promise<LikeResultDto>;
}

export function createLikeService(repository: LikeRepository): LikeService {
  return {
    async likePost(userId: string, postId: string) {
      const result = await repository.likePost(userId, postId);
      if (!result) {
        throw notFoundError("Post not found");
      }
      return result;
    },

    async unlikePost(userId: string, postId: string) {
      const result = await repository.unlikePost(userId, postId);
      if (!result) {
        throw notFoundError("Post not found");
      }
      return result;
    },
  };
}
