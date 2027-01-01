import { useState } from "react";
import { Alert, Input, Select } from "antd";
import { Button } from "@repo/ui/button";
import { newsVideoDraftSchema, newsVideoIdSchema, type NewsVideoDraft } from "@repo/shared-schema";
import { ConfirmModal } from "../../components/confirm/ConfirmModal";

export function NewsVideoFields({value,cover,altText,disabled,canPick,onPick,onChange,reviewIssue}:{
  value:NewsVideoDraft|null|undefined;cover:string|null;altText:string|null;
  disabled:boolean;canPick:boolean;onPick:()=>void;onChange:(v:NewsVideoDraft|null)=>void;reviewIssue?:string;
}) {
  const [removing,setRemoving]=useState(false);
  const change=(delta:Partial<NewsVideoDraft>)=>{if(value&&!disabled)onChange({...value,...delta});};
  const idInvalid=Boolean(value?.videoId&&!newsVideoIdSchema.safeParse(value.videoId).success);
  const invalid=value?newsVideoDraftSchema.safeParse(value):null;
  return <section aria-label="Video story" className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3">
    <h2 className="m-0 text-heading-6">Video story</h2>
    {!value ? <Button variant="outline" type="button" disabled={disabled} onClick={()=>onChange({contractVersion:1,provider:"youtube"})}>Add video story</Button> : <>
      <label className="grid gap-1 text-body-sm font-semibold">Approved provider
        <Select aria-label="Video provider" value={value.provider} disabled={disabled} options={[{label:"YouTube (privacy-enhanced)",value:"youtube"}]} onChange={provider=>change({provider})}/>
      </label>
      <label className="grid gap-1 text-body-sm font-semibold">Video ID
        <Input aria-label="Video ID" value={value.videoId??""} maxLength={120} aria-invalid={idInvalid}
          disabled={disabled} onChange={event=>change({videoId:event.target.value||undefined,captionTrack:value.captionTrack?{...value.captionTrack,verified:false}:undefined})}/>
      </label>
      {idInvalid?<Alert type="error" message="Use the 11-character YouTube video ID, not a link or embed HTML."/>:null}
      <div className="grid gap-2">
        <p className="m-0 text-body-sm font-semibold">Poster (registered cover image)</p>
        <p className="m-0 break-all text-body-sm">{cover&&altText?altText: "Select a library cover and describe it with meaningful alt text."}</p>
        <Button type="button" variant="outline" disabled={disabled||!canPick} onClick={onPick}>Choose poster from media library</Button>
      </div>
      <label className="grid gap-1 text-body-sm font-semibold">Caption language
        <Input aria-label="Caption language" placeholder="id or en" maxLength={35} disabled={disabled}
          value={value.captionTrack?.language??""} onChange={e=>change({captionTrack:e.target.value?{language:e.target.value,verified:false}:undefined})}/>
      </label>
      <label className="flex items-start gap-2 text-body-sm"><input type="checkbox" disabled={disabled||!value.captionTrack?.language} checked={value.captionTrack?.verified===true}
        onChange={event=>{if(value.captionTrack)change({captionTrack:{...value.captionTrack,verified:event.target.checked}});}}/> I verified that captions are available in the indicated language on the provider.</label>
      <label className="grid gap-1 text-body-sm font-semibold">Readable transcript
        <Input.TextArea aria-label="Video transcript" rows={5} maxLength={20000} showCount value={value.transcript??""} disabled={disabled}
          onChange={event=>change({transcript:event.target.value||undefined})}/>
      </label>
      {invalid&&!invalid.success&&!idInvalid?<Alert type="warning" message={invalid.error.issues[0]?.message}/>:null}
      {reviewIssue?<Alert type="warning" message={reviewIssue}/>:null}
      <p className="m-0 text-caption">You can save an incomplete draft. Before submitting, check the exact saved revision, poster, captions and transcript. The transcript remains readable without playback.</p>
      <Button type="button" variant="outline" disabled={disabled} onClick={()=>setRemoving(true)}>Remove video from draft</Button>
      <ConfirmModal open={removing&&!disabled} title="Remove video from the draft?" description="The shared cover and media library assets are not deleted. This changes the next saved revision only." confirmText="Remove video" initialFocus="cancel"
        onCancel={()=>setRemoving(false)} onConfirm={()=>onChange(null)} onConfirmed={()=>setRemoving(false)}/>
    </>}
  </section>;
}
