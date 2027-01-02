"use client";

import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@repo/ui/button";
import { newsVideoEmbedUrl, type NewsVideoPublished } from "@repo/shared-schema";

type PlayerState = "idle" | "loading" | "opened" | "unavailable";

/** A click is per-player consent to contact the external provider. No
 * persistent consent, automatic player loads, preconnect, analytics, or
 * inference of successful video playback from a cross-origin load event. */
export function ArticleVideo({video,credit}:{video:NewsVideoPublished;credit?:string|null}) {
  const [state,setState]=useState<PlayerState>("idle");
  const [posterFailed,setPosterFailed]=useState(false);
  const [attempt,setAttempt]=useState(0);
  const playerUrl=newsVideoEmbedUrl(video);
  const active=state==="loading"||state==="opened";

  useEffect(()=>{
    if(state!=="loading")return;
    const timeout=window.setTimeout(()=>setState("unavailable"),10000);
    return()=>window.clearTimeout(timeout);
  },[state,attempt]);

  const load=()=>{
    if(!playerUrl||active)return;
    setAttempt(value=>value+1);
    setState("loading");
  };
  const close=()=>setState("idle");
  return <section aria-labelledby="article-video-heading" className="mt-8 scroll-mt-24 grid min-w-0 gap-3">
    <h2 id="article-video-heading" className="m-0 text-heading-3 text-reader-text">Video report</h2>
    <figure className="m-0 grid min-w-0 gap-2">
      <div aria-busy={state==="loading"} className="relative aspect-video min-h-[200px] w-full overflow-hidden rounded-xl border border-reader-border bg-reader-surface">
        {active&&playerUrl?<iframe key={attempt} title="YouTube video player" src={playerUrl}
          className="absolute inset-0 h-full w-full" sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin"
          onLoad={()=>setState(current=>current==="loading"?"opened":current)}
          onError={()=>setState("unavailable")}/>:
          posterFailed?<div className="absolute inset-0" role="img" aria-label={video.poster.altText}><ReaderEmptyState compact icon="video" kind="unavailable" title="Poster video tidak tersedia"/></div>:
          <img src={video.poster.url} alt={video.poster.altText} className="absolute inset-0 h-full w-full object-contain" onError={()=>setPosterFailed(true)}/>}
      </div>
      {credit?.trim()?<figcaption className="break-words text-body-sm text-reader-muted">Credit: {credit.trim()}</figcaption>:null}
    </figure>
    <div role="status" aria-live="polite" className="min-h-12 text-body-sm text-reader-text">
      {state==="loading"?"Loading player…":state==="unavailable"?"Video player could not be opened. You can retry or read the transcript.":state==="opened"?"Player opened. If playback is blocked or unavailable, read the transcript below.":"Video is not loaded."}
    </div>
    <p className="m-0 text-body-sm text-reader-muted">Loading the video contacts YouTube in privacy-enhanced mode. This is optional and may involve third-party processing. See our <Link href="/cookie-notice" className="font-semibold underline underline-offset-4 focus-visible:outline focus-visible:outline-2">Cookie Notice</Link>.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" type="button" className="min-h-11" disabled={!playerUrl} onClick={active?close:load}>{active?"Close video player":state==="unavailable"?"Retry YouTube player":"Load video player (YouTube)"}</Button>
      <a href="#article-video-transcript" className="inline-flex min-h-11 items-center rounded font-semibold text-body-sm text-reader-text underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">Read transcript instead</a>
    </div>
    <p className="m-0 text-body-sm text-reader-muted">Captions requested in {video.captionTrack.language}; use the player's caption control if needed. The editor verified the caption track before publication.</p>
    <section id="article-video-transcript" aria-labelledby="article-video-transcript-heading" className="scroll-mt-24 grid min-w-0 gap-2 rounded-lg border border-reader-border p-4">
      <h3 id="article-video-transcript-heading" className="m-0 text-heading-5 text-reader-text">Transcript</h3>
      <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-md text-reader-text">{video.transcript}</p>
    </section>
  </section>;
}
