import { useState } from "react";
import { Button } from "@repo/ui/button";
import { newsVideoIdSchema, newsVideoDraftSchema, type NewsVideoDraft } from "@repo/shared-schema";

/** Private evidence preview. No network request or player before a staff
 * member explicitly chooses to load it. The reviewed saved transcript is
 * always available, even when iframe playback or the provider is blocked. */
export function previewVideoUrl(video: unknown): string|null {
  const parsed=newsVideoDraftSchema.safeParse(video);
  if(!parsed.success||!parsed.data.videoId||!newsVideoIdSchema.safeParse(parsed.data.videoId).success)return null;
  const url=new URL("https://www.youtube-nocookie.com/embed/"+parsed.data.videoId);
  url.searchParams.set("autoplay","0");
  if(parsed.data.captionTrack?.language) {
    url.searchParams.set("cc_load_policy","1");
    url.searchParams.set("cc_lang_pref",parsed.data.captionTrack.language);
  }
  return url.toString();
}
export function NewsVideoPreview({video}:{video:NewsVideoDraft}) {
  const [playing,setPlaying]=useState(false);
  const url=previewVideoUrl(video);
  return <section aria-label="Saved video preview" className="grid min-w-0 gap-3 rounded border border-slate-200 p-3">
    <h2 className="m-0 text-heading-6">Video preview</h2>
    <p className="m-0 text-body-sm">YouTube · saved video ID: {video.videoId??"Not set"}</p>
    {video.poster?<p className="m-0 text-body-sm">Poster: {video.poster.altText}</p>:<p className="m-0 text-body-sm">Poster not set.</p>}
    <p className="m-0 text-body-sm">Captions: {video.captionTrack?.language??"Not set"} · {video.captionTrack?.verified?"Manually verified":"Not verified"}</p>
    {url&&playing?<div className="grid gap-2">
      <iframe title="Saved video player" src={url} className="w-full aspect-video min-h-[200px] rounded border border-slate-200"
        sandbox="allow-scripts allow-same-origin allow-presentation" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin"/>
      <Button type="button" variant="outline" onClick={()=>setPlaying(false)}>Close video player</Button>
    </div>:<Button type="button" variant="outline" disabled={!url} onClick={()=>setPlaying(true)}>Load YouTube video preview</Button>}
    <p role="note" className="m-0 text-body-sm">Video playback contacts YouTube only when loaded. Playback may be blocked or unavailable. The transcript and article below remain readable.</p>
    <h3 className="m-0 text-heading-6">Transcript</h3>
    <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-sm">{video.transcript??"No transcript saved in this revision."}</p>
  </section>;
}
