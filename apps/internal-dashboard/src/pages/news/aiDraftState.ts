import type { ApplyNewsSuggestion, NewsSuggestionData } from "@repo/shared-schema";
import type { NewsFormValues } from "./newsFormSchema";

export type AiDraftField=ApplyNewsSuggestion["fields"][number];
export const aiDraftFields=["title","summary","body"] as const;
export const aiDraftFieldLabels:Record<AiDraftField,string>={title:"Headline",summary:"Summary",body:"Body"};
const formKey:Record<AiDraftField,keyof NewsFormValues>={title:"title",summary:"metaDescription",body:"content"};

/** Actual editor text is displayed as text, never injected into HTML. */
export function currentDraftText(values:NewsFormValues,field:AiDraftField) {
  const value=String(values[formKey[field]]??"");
  if(field!=="body")return value;
  return value.replace(/<\/?(?:p|div|li|br)\b[^>]*>/gi,"\n").replace(/<[^>]*>/g,"")
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g,token=>({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&#39;":"'","&nbsp;":" "}[token]??token)).trim();
}

/** Only the fields explicitly selected for apply may replace local unsaved text. */
export function unrelatedLocalEdits(saved:NewsFormValues,local:NewsFormValues,applied:AiDraftField[]) {
  const replaced=new Set(applied.map(f=>formKey[f]));
  return (Object.keys(local) as Array<keyof NewsFormValues>)
    .filter(key=>!replaced.has(key)&&JSON.stringify(local[key])!==JSON.stringify(saved[key]))
    .map(key=>({key,value:local[key]}));
}

export function isCurrentSuggestion(suggestion:NewsSuggestionData,id:string,version:number) {
  return suggestion.newsId===id && suggestion.baseVersion===version && Date.parse(suggestion.expiresAt)>Date.now();
}
