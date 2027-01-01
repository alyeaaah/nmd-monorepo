import { useQuery } from "@tanstack/react-query";
import { newsTopicsApi, type NewsTopicListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";

export const NewsTopicsClient=createAuthenticatedZodiosClient(newsTopicsApi);
export const topicKeys={
  all:["news-topics"] as const,
  list:(userId:string,query:NewsTopicListQuery)=>[...topicKeys.all,userId,query] as const,
};
export function useNewsTopics(userId:string,query:NewsTopicListQuery){
  return useQuery(topicKeys.list(userId,query),()=>NewsTopicsClient.listNewsTopics({queries:query,timeout:15000}),
    {enabled:Boolean(userId),retry:false,keepPreviousData:false,refetchOnWindowFocus:true});
}
