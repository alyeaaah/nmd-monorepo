import { Alert } from "antd";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@repo/ui/button";
import { NewsApiClient } from "../../hooks/news";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import type { NewsRevisionPreview } from "@repo/shared-schema";
import { currentDraftText,aiDraftFieldLabels } from "./aiDraftState";
import { valuesFromNews } from "./newsFormSchema";
import type { NewsDto } from "@repo/shared-schema";
import { compareReviewSnapshots, reviewSnapshotFields, snapshotFromNews } from "./newsReviewSnapshot";

function FieldValue({ value }: { value: string | null }) {
  return <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{value ?? "Not set"}</p>;
}

/** Snapshot text is intentionally rendered as text, never as untrusted HTML. */
export function NewsReviewSnapshotPanel({news,evidenceKey,acknowledged,onAcknowledge}:{news:NewsDto;evidenceKey:string;acknowledged:boolean;onAcknowledge:(key:string|null)=>void}) {
  const [result,setResult]=useState<{key:string;data?:NewsRevisionPreview;error?:string}|null>(null);
  const [retry,setRetry]=useState(0);
  const exact=result?.key===evidenceKey?result:null;
  useEffect(()=>{
    let active=true;
    let controller:AbortController|null=null;
    const clear=()=>{controller?.abort();setResult(null);onAcknowledge(null);};
    const load=()=>{
      clear(); if(document.hidden||!news.revisionVersion)return;
      const request=new AbortController();controller=request;
      void NewsApiClient.previewNewsRevision({params:{id:news.id,version:String(news.revisionVersion)},signal:request.signal,timeout:15000})
       .then(({data})=>{
         if(!active||request.signal.aborted)return;
         if(data.newsId!==news.id||data.version!==news.revisionVersion||data.reviewState!=="SUBMITTED"){
           setResult({key:evidenceKey,error:"Submitted revision changed. Reload before reviewing."});return;
         }
         if(news.aiAssisted&&(!data.aiAssistance?.length||data.aiSourceContext?.length!==data.aiAssistance.length)){
           setResult({key:evidenceKey,error:"AI source record incomplete. Return for investigation; do not approve."});return;
         }
         setResult({key:evidenceKey,data});
       }).catch(error=>{if(active&&!request.signal.aborted)setResult({key:evidenceKey,error:toDashboardApiError(error).message});});
    };
    const hide=()=>flushSync(clear);
    const visibility=()=>document.hidden?clear():load();
    const show=(event:PageTransitionEvent)=>{if(event.persisted)load();};
    load();window.addEventListener("pagehide",hide);window.addEventListener("pageshow",show);
    document.addEventListener("visibilitychange",visibility);
    return()=>{active=false;controller?.abort();window.removeEventListener("pagehide",hide);window.removeEventListener("pageshow",show);document.removeEventListener("visibilitychange",visibility);};
  },[evidenceKey,news.id,news.revisionVersion,news.aiAssisted,onAcknowledge,retry]);

  const submitted = snapshotFromNews(news);
  if (!submitted) return null;
  const previous = news.liveSnapshot;
  const differences = previous ? compareReviewSnapshots(previous, submitted) : [];
  const fields = reviewSnapshotFields(submitted);
  return (
    <section aria-label="Saved revision snapshot" className="grid min-w-0 gap-3">
      <h3 className="m-0 text-heading-6 font-semibold text-navy-500">
        {news.reviewState === "SUBMITTED" ? "Submitted snapshot" : "Saved snapshot"} · revision {submitted.version}
      </h3>
      <p className="m-0 break-words font-semibold">{submitted.title}</p>
      <p className="m-0 text-body-sm">Public byline: {submitted.author ?? "Not set"}</p>
      {exact?.data?.submittedBy?<p className="m-0 text-body-sm">Submitted by: {exact.data.submittedBy.name??"Unavailable staff account"} · <time dateTime={exact.data.submittedBy.at}>{new Date(exact.data.submittedBy.at).toLocaleString()}</time></p>:null}
      {exact?.error?<Alert type="error" showIcon message={exact.error} action={<Button variant="outline" onClick={()=>setRetry(i=>i+1)}>Retry review evidence</Button>}/>:!exact?.data?<p role="status" className="text-body-sm">Loading exact review evidence…</p>:null}
      {news.aiAssisted?<section aria-label="AI review evidence" className="grid gap-3 rounded-lg border border-brand-200 p-3">
        <h4 className="m-0 text-heading-6">AI-assisted revision: source and claim review</h4>
        <Alert type="warning" message="Unverified content: independently check names, dates, quotes, links, health claims and attribution." description="The model did not fact-check this article. Return unsupported statements for correction or removal."/>
        {exact?.data?.aiSourceContext?.map(source=><div key={source.generationId} className="grid min-w-0 gap-2 rounded border border-slate-200 p-3">
          <p className="m-0 font-semibold text-body-sm">AI text accepted into revision {source.acceptedVersion} · {source.requesterName??"Unavailable requester"}</p>
          <div className="grid min-w-0 gap-3 md:grid-cols-2">
            <div className="grid min-w-0 gap-1 rounded bg-slate-50 p-2">
              <h5 className="m-0 font-semibold text-body-sm">Original supplied excerpts (not verified)</h5>
              {source.sourceReferences.length?source.sourceReferences.map((ref,i)=><p key={ref.id} className="m-0 text-body-sm whitespace-pre-wrap break-words [overflow-wrap:anywhere]">Source {i+1}: {ref.excerpt}</p>):<p className="m-0 text-body-sm">No reference excerpts were supplied.</p>}
            </div>
            <div className="grid min-w-0 gap-2 rounded bg-brand-50 p-2">
              <h5 className="m-0 font-semibold text-body-sm">Accepted AI text vs exact submitted snapshot</h5>
              {source.acceptedFields.length?source.acceptedFields.map(field=><div key={field} className="grid gap-1">
                <p className="m-0 font-semibold text-body-sm">{aiDraftFieldLabels[field]} · Unverified claims</p>
                <p className="m-0 text-caption">Accepted AI text</p><FieldValue value={source.acceptedValues?.[field]??null}/>
                <p className="m-0 text-caption">Submitted revision {submitted.version}</p><FieldValue value={currentDraftText(valuesFromNews(news),field)}/>
              </div>):<p className="m-0 text-body-sm">Earlier accepted fields unavailable. Inspect the entire exact snapshot independently.</p>}
            </div>
          </div>
        </div>)}
        <label className="flex items-start gap-2 text-body-sm font-semibold"><input type="checkbox" className="mt-1" disabled={!exact?.data} checked={acknowledged&&Boolean(exact?.data)} onChange={event=>onAcknowledge(event.target.checked?evidenceKey:null)}/> I have checked names, dates, quotes, links, health claims, source evidence and attribution for this exact submitted revision, and corrected or removed unsupported claims.</label>
        <p className="m-0 text-body-sm">This acknowledgement does not publish anything. A separate explicit human approval is required.</p>
      </section>:null}
      {submitted.materialCorrection ? <Alert type="info" showIcon message="Public correction note (proposed)"
        description={<span className="whitespace-pre-wrap break-words">{submitted.correctionNote || "No public note yet"}</span>} /> : null}
      <details className="rounded border border-slate-200 p-3">
        <summary className="cursor-pointer font-semibold">View exact saved fields and content</summary>
        <dl className="mt-3 grid gap-3">
          {fields.map(field => <div key={field.key} className="min-w-0">
            <dt className="font-semibold">{field.label}</dt>
            <dd className="m-0 rounded bg-slate-50 p-2"><FieldValue value={field.value} /></dd>
          </div>)}
        </dl>
      </details>
      {previous === undefined ? (
        <Alert type="warning" showIcon message="Live comparison unavailable"
          description="Reload the saved revision before approval." />
      ) : previous === null ? (
        <p className="m-0 rounded bg-slate-50 p-3 text-sm">No currently published copy. Approval releases this version immediately.</p>
      ) : (
        <section aria-label="Changes from live revision" className="grid min-w-0 gap-2 rounded border border-slate-200 p-3">
          <h4 className="m-0 !text-base font-semibold">Changes from live revision {previous.version}</h4>
          {differences.length === 0 ? <p className="m-0 text-sm">No editorial field changes.</p> :
            <p className="m-0 text-sm">{differences.length} changed field{differences.length === 1 ? "" : "s"}</p>}
          {differences.map(field => <details key={field.key} className="min-w-0 border-t border-slate-200 pt-2">
            <summary className="cursor-pointer font-semibold">{field.label}</summary>
            <div className="mt-2 grid min-w-0 gap-2 md:grid-cols-2">
              <div className="min-w-0 rounded bg-slate-50 p-2"><p className="font-semibold">Live revision {previous.version}</p><FieldValue value={field.before} /></div>
              <div className="min-w-0 rounded bg-slate-50 p-2"><p className="font-semibold">Saved revision {submitted.version}</p><FieldValue value={field.after} /></div>
            </div>
          </details>)}
        </section>
      )}
      <p className="m-0 text-sm text-slate-600">
        Open the private saved-revision preview for any recorded AI source context. Verify sources and attribution independently before human approval.
      </p>
    </section>
  );
}
