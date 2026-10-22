import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  postsApi,
  type PostListQuery,
  type PostInput,
} from "@repo/shared-schema";
import { HcpSpacesApiClient } from "../hcp-spaces";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

export const PostsApiClient = createAuthenticatedZodiosClient(postsApi);
export function usePosts(query: PostListQuery) {
  return useQuery({
    queryKey: ["posts", "list", query],
    queryFn: () => PostsApiClient.listPosts({ queries: query }),
    keepPreviousData: true,
  });
}
export function usePostSpaceOptions(search: string) {
  return useInfiniteQuery({
    queryKey: ["posts", "spaces", search],
    meta: { showGlobalLoading: false },
    queryFn: ({ pageParam = 1 }) =>
      PostsApiClient.listPostSpaces({
        queries: { q: search || undefined, page: pageParam, pageSize: 100 },
      }),
    getNextPageParam: (last) =>
      last.meta.page * last.meta.pageSize < last.meta.total
        ? last.meta.page + 1
        : undefined,
  });
}
export function usePostComments(
  id: string,
  enabled: boolean,
  spaceId?: string,
) {
  return useInfiniteQuery({
    queryKey: ["posts", "comments", id, spaceId ?? "admin"],
    queryFn: ({ pageParam = 1 }) =>
      spaceId
        ? HcpSpacesApiClient.listHcpSpacePostComments({
            params: { id: spaceId, postId: id },
            queries: { page: pageParam, pageSize: 20 },
          })
        : PostsApiClient.listPostComments({
            params: { id },
            queries: { page: pageParam, pageSize: 20 },
          }),
    enabled,
    getNextPageParam: (last) =>
      last.meta.page * last.meta.pageSize < last.meta.total
        ? last.meta.page + 1
        : undefined,
  });
}
export function usePostActions(spaceId?: string) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (
      action:
        | { type: "create"; input: PostInput }
        | { type: "delete" | "like" | "unlike"; id: string }
        | { type: "comment"; id: string; body: string }
        | { type: "delete-comment"; id: string; commentId: string },
    ) => {
      if (spaceId) {
        if (
          action.type === "create" ||
          action.type === "delete" ||
          action.type === "delete-comment"
        )
          throw new Error("This action is only available in Post Management");
        const params = { id: spaceId, postId: action.id };
        if (action.type === "like")
          return HcpSpacesApiClient.likeHcpSpacePost(undefined, { params });
        if (action.type === "unlike")
          return HcpSpacesApiClient.unlikeHcpSpacePost(undefined, { params });
        if (action.type === "comment")
          return HcpSpacesApiClient.createHcpSpacePostComment(
            { body: action.body },
            { params },
          );
        throw new Error("Unsupported HCP post action");
      }
      switch (action.type) {
        case "create":
          return PostsApiClient.createPost(action.input);
        case "delete":
          return PostsApiClient.deletePost(undefined, {
            params: { id: action.id },
          });
        case "like":
          return PostsApiClient.likePost(undefined, {
            params: { id: action.id },
          });
        case "unlike":
          return PostsApiClient.unlikePost(undefined, {
            params: { id: action.id },
          });
        case "comment":
          return PostsApiClient.createPostComment(
            { body: action.body },
            { params: { id: action.id } },
          );
        case "delete-comment":
          return PostsApiClient.deletePostComment(undefined, {
            params: { id: action.id, commentId: action.commentId },
          });
      }
    },
    onSuccess: async () => {
      await Promise.all([
        cache.invalidateQueries({ queryKey: ["posts"] }),
        cache.invalidateQueries({ queryKey: ["hcp-space-posts"] }),
      ]);
    },
  });
}
