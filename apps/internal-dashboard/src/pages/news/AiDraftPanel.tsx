import {useEffect,useRef,useState} from "react";
import {Alert,Input} from "antd";
import {Button} from "@repo/ui/button";
import {generateNewsSuggestionSchema,type NewsSuggestionData} from "@repo/shared-schema";
import {NewsSuggestionApiClient} from "../../hooks/news";
import {toDashboardApiError} from "../../hooks/roles/apiError";
import {ConfirmModal} from "../../components/confirm/ConfirmModal";
import {aiDraftFields,aiDraftFieldLabels,currentDraftText,isCurrentSuggestion,type AiDraftField} from "./aiDraftState";
import type {NewsFormValues} from "./newsFormSchema";

type Props={
  story?:{id:string;version:number};
  current:NewsFormValues;
  dirty:boolean;
  blocked:boolean;
  saving:boolean;
  applying:boolean;
  onSave:()=>Promise<void>;
  onApply:(suggestion:NewsSuggestionData,fields:AiDraftField[])=>Promise<void>;
  onClose:()=>void;
};
type Source={id:string;excerpt:string};
const newSource=()=>({id:crypto.randomUUID(),excerpt:""});
export function AiDraftPanel({story,current,dirty,blocked,saving,applying,onSave,onApply,onClose}:Props) {
  const [brief,setBrief]=useState("");
  const [sources,setSources]=useState<Source[]>([]);
  const [fields,setFields]=useState<AiDraftField[]>([...aiDraftFields]);
  const [selected,setSelected]=useState<AiDraftField[]>([]);
  const [suggestion,setSuggestion]=useState<NewsSuggestionData|null>(null);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState<string|null>(null);
  const [status,setStatus]=useState("");
  const [confirm,setConfirm]=useState(false);
  const [discarding,setDiscarding]=useState(false);
  const control=useRef<AbortController|null>(null);
  const serial=useRef(0);
  const mounted=useRef(true);
  const heading=useRef<HTMLHeadingElement>(null);
  const comparisonHeading=useRef<HTMLHeadingElement>(null);
  const context=useRef({story,blocked});
  context.current={story,blocked};
  useEffect(()=>{
    mounted.current=true;
    heading.current?.focus();
    // The private suggestion and brief are ephemeral; clear them before a
    // browser-history snapshot or a permission/story change. Manual form
    // state belongs to NewsForm and is not affected.
    const pageHide=()=>{
      serial.current++;control.current?.abort();control.current=null;
      setPending(false);setSuggestion(null);setBrief("");setSources([]);setSelected([]);setConfirm(false);
    };
    window.addEventListener("pagehide",pageHide);
    return()=>{mounted.current=false;serial.current++;control.current?.abort();window.removeEventListener("pagehide",pageHide);};
  },[]);
  useEffect(()=>{
    if(!blocked)return;
    serial.current++;control.current?.abort();control.current=null;setPending(false);setSuggestion(null);setSelected([]);setConfirm(false);
  },[blocked]);
  const busy=pending||discarding||saving||applying;
  const exact=Boolean(story && suggestion && isCurrentSuggestion(suggestion,story.id,story.version));
  useEffect(()=>{if(suggestion&&exact)comparisonHeading.current?.focus();},[suggestion,exact]);
  const active=(token:number,id:string,version:number)=>mounted.current && token===serial.current &&
    !context.current.blocked && context.current.story?.id===id && context.current.story.version===version;
  const toggle=(values:AiDraftField[],set:(v:AiDraftField[])=>void,field:AiDraftField)=>
    set(values.includes(field)?values.filter(v=>v!==field):[...values,field]);
  const cancel=()=>{
    serial.current++;control.current?.abort();control.current=null;setPending(false);
    setStatus("Request cancelled in this editor. Any late result is ignored; your draft has not changed.");
  };
  const save=async()=>{
    setError(null);
    try{await onSave();}catch(e){if(mounted.current)setError(toDashboardApiError(e).message);}
  };
  const generate=async(replace=false)=>{
    if(!story||blocked||busy)return;
    const parsed=generateNewsSuggestionSchema.safeParse({baseVersion:story.version,requestId:crypto.randomUUID(),
      brief,sources:sources.filter(s=>s.excerpt.trim()),fields});
    if(!parsed.success){setError("Add a brief and choose at least one generated field. Check reference length.");return;}
    const request=parsed.data;
    const token=++serial.current;const controller=new AbortController();control.current=controller;
    setPending(true);setError(null);setStatus("Generating a private suggestion…");setConfirm(false);
    try{
      if(replace && suggestion){
        await NewsSuggestionApiClient.discardNewsSuggestion(undefined,{params:{id:story.id,suggestionId:suggestion.suggestionId},signal:controller.signal});
        if(!active(token,story.id,story.version))return;
        setSuggestion(null);setSelected([]);
      }
      const response=await NewsSuggestionApiClient.generateNewsSuggestion(request,{params:{id:story.id},signal:controller.signal,timeout:35000});
      if(!active(token,story.id,story.version)||controller.signal.aborted)return;
      if(!isCurrentSuggestion(response.data,story.id,story.version)){setError("The returned suggestion is stale. Reload or regenerate for the current revision.");return;}
      setSuggestion(response.data);setSelected([]);setStatus("Suggestion ready for comparison. Choose fields to apply; nothing has been saved.");
    }catch(e){
      if(!active(token,story.id,story.version)||controller.signal.aborted)return;
      const err=toDashboardApiError(e);
      setError(err.status===503?"AI generation is unavailable. Continue editing manually, or try again later.":err.message);
      setStatus("No editor changes made.");
    }finally{
      if(mounted.current&&serial.current===token){control.current=null;setPending(false);}
    }
  };
  const discard=async()=>{
    if(!story||!suggestion||busy)return;
    setDiscarding(true);setError(null);
    try{
      await NewsSuggestionApiClient.discardNewsSuggestion(undefined,{params:{id:story.id,suggestionId:suggestion.suggestionId}});
      if(mounted.current){setSuggestion(null);setSelected([]);setStatus("Suggestion discarded. Your draft is unchanged.");}
    }catch(e){if(mounted.current)setError(toDashboardApiError(e).message);}
    finally{if(mounted.current)setDiscarding(false);}
  };
  const apply=async()=>{
    if(!suggestion||!exact||blocked||!selected.length)throw new Error("The suggestion is stale or no fields are selected.");
    await onApply(suggestion,[...selected]);
    if(mounted.current){setSuggestion(null);setConfirm(false);setSelected([]);}
  };
  return <section aria-label="AI draft generator" className="grid min-w-0 gap-4 rounded-lg border border-brand-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <h3 tabIndex={-1} ref={heading} className="m-0 text-heading-6 text-brand-500">Generate draft</h3>
        <p className="m-0 text-body-sm text-slate-600">Private suggestions only · A human must verify and approve every article.</p>
      </div>
      <Button type="button" variant="outline" disabled={applying||saving||discarding} onClick={()=>{if(pending)cancel();onClose();}}>Close generator</Button>
    </div>
    {error?<Alert type="error" showIcon message={error} />:null}
    {status?<p role="status" className="m-0 text-body-sm text-slate-700">{status}</p>:null}
    {blocked?<Alert type="warning" message="Reload the current saved revision or finish the current edit operation before using AI."/>:null}
    {!story?<div className="grid gap-2 rounded bg-slate-50 p-3">
      <p className="m-0 text-body-md">Save a private draft first. A headline is enough; nothing will be published or generated by saving.</p>
      <Button className="w-fit" disabled={blocked||busy} loading={saving} onClick={()=>void save()}>Save private draft &amp; continue</Button>
    </div>:<>
      <p className="m-0 text-body-sm text-slate-600">Based on saved revision {story.version}. {dirty?"Unsaved local edits are not sent. You may apply selected fields while keeping unrelated edits locally.":"Only the brief and excerpts below are sent."}</p>
      <Alert type="info" showIcon message="Do not include confidential source identities, private reader information, passwords or unrelated draft text."
        description="The entered brief, reference excerpts and requested fields will be sent to the configured service. The rest of the article stays in the editor."/>
      <label className="grid gap-1"><span className="font-semibold text-body-sm">Brief</span>
        <Input.TextArea aria-label="AI brief" value={brief} rows={3} maxLength={4000} showCount disabled={busy||blocked}
          onChange={e=>setBrief(e.target.value)} placeholder="Describe the draft you need from the selected references."/>
      </label>
      <fieldset className="grid min-w-0 gap-2 border-0 p-0" disabled={busy||blocked}>
        <legend className="font-semibold text-body-sm">Selected reference excerpts (optional)</legend>
        {sources.map((source,index)=><div key={source.id} className="grid gap-2 rounded border border-slate-200 p-2">
          <label className="grid gap-1"><span className="text-body-sm">Reference {index+1}</span>
            <Input.TextArea aria-label={"Reference "+(index+1)} rows={3} maxLength={6000} value={source.excerpt}
              onChange={e=>setSources(old=>old.map(item=>item.id===source.id?{...item,excerpt:e.target.value}:item))}/></label>
          <Button className="w-fit" size="sm" variant="outline" disabled={busy||blocked} onClick={()=>setSources(old=>old.filter(item=>item.id!==source.id))}>Remove reference {index+1}</Button>
        </div>)}
        <Button className="w-fit" variant="outline" disabled={busy||blocked||sources.length>=8} onClick={()=>setSources(old=>[...old,newSource()])}>Add reference excerpt</Button>
      </fieldset>
      <fieldset className="flex flex-wrap gap-3 border-0 p-0" disabled={busy||blocked}>
        <legend className="font-semibold text-body-sm">Fields to generate</legend>
        {aiDraftFields.map(field=><label key={field} className="flex items-center gap-2 text-body-sm">
          <input type="checkbox" checked={fields.includes(field)} onChange={()=>toggle(fields,setFields,field)}/> {aiDraftFieldLabels[field]}
        </label>)}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <Button disabled={blocked||busy||!brief.trim()||!fields.length} onClick={()=>void generate(Boolean(suggestion))}>
          {suggestion?"Discard & regenerate":error?"Retry generation (new request)":"Generate suggestion"}
        </Button>
        {pending?<Button variant="outline" onClick={cancel}>Cancel generation</Button>:null}
      </div>
      {suggestion && exact?<section aria-label="Compare private suggestion" className="grid min-w-0 gap-3 rounded border border-slate-200 p-3">
        <h4 ref={comparisonHeading} tabIndex={-1} className="m-0 text-body-lg font-semibold">Compare AI-generated suggestion with current editor</h4>
        <Alert type="warning" showIcon message="All generated text requires fact-checking, source verification and separate human approval."
          description={suggestion.review.missingReferences?"No references cited. Verify every claim before submission.":"Cited references are supplied evidence, not proof that claims are correct."}/>
        {aiDraftFields.filter(f=>suggestion.draft[f]!==undefined).map(field=><div key={field} className="grid min-w-0 gap-2 border-t border-slate-200 pt-3">
          <label className="flex items-center gap-2 font-semibold text-body-sm"><input type="checkbox" disabled={busy||blocked} checked={selected.includes(field)} onChange={()=>toggle(selected,setSelected,field)}/> Apply {aiDraftFieldLabels[field]}</label>
          <div className="grid min-w-0 gap-2 md:grid-cols-2">
            <div className="min-w-0 rounded bg-slate-50 p-3"><p className="m-0 font-semibold text-caption">Current editor</p><p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-sm">{currentDraftText(current,field)||"Not set"}</p></div>
            <div className="min-w-0 rounded bg-brand-50 p-3"><p className="m-0 font-semibold text-caption">AI suggestion</p><p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-sm">{suggestion.draft[field]}</p></div>
          </div>
        </div>)}
        <div className="grid gap-1"><h5 className="m-0 font-semibold text-body-sm">References requiring verification</h5>
          {suggestion.sourceReferences.length?suggestion.sourceReferences.map((source,index)=><p key={source.id} className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-body-sm">
            Reference {index+1} · {suggestion.draft.sourceIds.includes(source.id)?"Cited":"Not cited"}: {source.excerpt}</p>):<p className="m-0 text-body-sm">No selected references.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!selected.length||busy||blocked} onClick={()=>setConfirm(true)}>Apply selected fields</Button>
          <Button variant="outline" disabled={busy} onClick={()=>void discard()}>Discard suggestion</Button>
        </div>
      </section>:suggestion?<Alert type="warning" message="Suggestion is expired or no longer matches the saved revision. Regenerate to continue."/>:null}
      {confirm?<ConfirmModal open={confirm} title="Apply selected fields to a private draft?"
        description={"Replace "+selected.map(f=>aiDraftFieldLabels[f]).join(", ")+" in a new saved revision. Unrelated unsaved editor changes stay local. This does not submit or publish the article."}
        confirmText="Apply to private draft" cancelText="Keep current text" initialFocus="cancel"
        onCancel={()=>setConfirm(false)} onConfirmed={()=>setConfirm(false)} onConfirm={apply}/>:null}
    </>}
  </section>;
}
