import { Alert, Card, Input, Checkbox } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@repo/ui/button";
import { useEffect, useRef, useState } from "react";
import { createNewsAuthorSchema, updateNewsAuthorSchema, type NewsAuthorDto } from "@repo/shared-schema";
import { authorKeys, NewsAuthorsClient, useNewsAuthors } from "../../hooks/news/authors";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useConfirm } from "../../components/confirm";

const empty = { slug:"",displayName:"",bio:"",photoUrl:"",isPublic:false };
function fieldsFrom(row:NewsAuthorDto) {return {slug:row.slug,displayName:row.displayName,bio:row.bio??"",photoUrl:row.photoUrl??"",isPublic:row.isPublic};}

export function AuthorProfilesPanel({userId}:{userId:string}) {
  const qc=useQueryClient(), confirm=useConfirm();
  const [search,setSearch]=useState(""),[q,setQ]=useState(""),[page,setPage]=useState(1);
  const [editing,setEditing]=useState<NewsAuthorDto|null>(null);
  const [fields,setFields]=useState(empty);
  const [busy,setBusy]=useState(false),[blocked,setBlocked]=useState(false);
  const [message,setMessage]=useState<{type:"success"|"error";text:string}|null>(null);
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const list=useNewsAuthors(userId,{page,pageSize:20,status:"all",...(q?{q}:{})},!blocked);
  const rows=list.data?.data??[],total=list.data?.meta.total??0;
  useEffect(()=>{if(list.error&&[401,403].includes(toDashboardApiError(list.error).status??0))setBlocked(true);},[list.error]);
  function change<T extends keyof typeof empty>(key:T,value:(typeof empty)[T]){setFields(prev=>({...prev,[key]:value}));}
  function reset(){setEditing(null);setFields({...empty});setMessage(null);}
  function edit(row:NewsAuthorDto){if(busy||blocked)return;setEditing(row);setFields(fieldsFrom(row));setMessage(null);}
  async function save(){
    if(lock.current||blocked||list.isError)return;
    const target=editing;
    const {slug,...rest}=fields;
    const payload={...rest,bio:rest.bio.trim()||null,photoUrl:rest.photoUrl.trim()||null};
    const created=createNewsAuthorSchema.safeParse({...payload,slug});
    const updated=updateNewsAuthorSchema.safeParse({...payload,expectedVersion:target?.version??0});
    if(target?!updated.success:!created.success){setMessage({type:"error",text:"Check the author name, unique slug, optional biography and HTTPS photo URL."});return;}
    lock.current=true;setBusy(true);setMessage(null);
    try {
      if((target&&target.isPublic!==fields.isPublic)||(!target&&fields.isPublic)){
        const approved=await confirm({intent:"save",title:fields.isPublic?"Make author identity public?":"Deactivate public author identity?",
          description:fields.isPublic?"Editors can select this public identity. Only approved live stories expose profile fields.":"Hide public profile fields; existing story bylines and approved revisions remain unchanged.",confirmText:"Confirm author status"});
        if(approved===null||!alive.current)return;
      }
      if(!alive.current)return;
      const response=target && updated.success
        ?await NewsAuthorsClient.updateNewsAuthor(updated.data,{params:{id:target.id},timeout:15000})
        :created.success?await NewsAuthorsClient.createNewsAuthor(created.data,{timeout:15000}):null;
      if(!alive.current||!response)return;
      setEditing(response.data);setFields(fieldsFrom(response.data));
      await qc.invalidateQueries({queryKey:authorKeys.all});
      setMessage({type:"success",text:target?"Author identity updated.":"Author identity created."});
    }catch(error){
      const problem=toDashboardApiError(error);
      if(!alive.current)return;
      if(problem.status===401||problem.status===403){setBlocked(true);setMessage({type:"error",text:"Publishing access changed; reload your session."});}
      else {setMessage({type:"error",text:problem.status===409?"Slug is in use or author identity changed. Reload before retrying.":problem.message});await list.refetch();}
    }finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  const disabled=busy||blocked;
  return <section aria-labelledby="author-profiles-title" className="min-w-0">
    <Card className="!rounded-lg !border-slate-200">
      <h2 id="author-profiles-title" className="m-0 font-display text-heading-6 !font-bold text-navy-500">Public author identities</h2>
      <p className="text-body-sm text-gray-secondaryText">Separate editorial identities, not staff accounts. Slugs are unique and cannot change.</p>
      {blocked?<Alert type="warning" message="Publishing access is unavailable. Reload your session."/>:<div className="grid gap-3">
        {message?<Alert role={message.type==="error"?"alert":"status"} type={message.type} showIcon message={message.text}/>:null}
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-body-sm">Search identities
            <Input aria-label="Search author identities" maxLength={120} value={search} disabled={disabled} onChange={e=>setSearch(e.target.value)}/>
          </label>
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={()=>{setQ(search.trim());setPage(1);}}>Search identities</Button>
        </div>
        {list.isError?<Alert type="error" message="Unable to load identities" action={<Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>void list.refetch()}>Retry identities</Button>}/>:null}
        {list.isLoading?<p role="status">Loading author identities...</p>:<ul className="m-0 grid list-none gap-2 p-0">
          {rows.map(row=><li className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 p-2" key={row.id}>
            <span className="min-w-0 break-words text-body-sm">{row.displayName} (/{row.slug}) · {row.isPublic?"Public":"Inactive"}</span>
            <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={()=>edit(row)}>Edit {row.slug}</Button>
          </li>)}
        </ul>}
        <div className="flex flex-wrap items-center gap-2 text-caption">
          <Button type="button" size="sm" variant="outline" disabled={disabled||list.isFetching||page<=1} onClick={()=>setPage(page-1)}>Previous identities</Button>
          <span role="status">Page {page} of {Math.max(1,Math.ceil(total/20))}</span>
          <Button type="button" size="sm" variant="outline" disabled={disabled||list.isFetching||page*20>=total} onClick={()=>setPage(page+1)}>Next identities</Button>
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={reset}>New author identity</Button>
        </div>
        <div className="grid gap-3 border-t border-slate-200 pt-4">
          <h3 className="m-0 text-body-md font-semibold">{editing?"Edit author identity":"Create author identity"}</h3>
          <label className="grid gap-1 text-body-sm">Display name<Input aria-label="Author display name" maxLength={120} value={fields.displayName} disabled={disabled} onChange={e=>change("displayName",e.target.value)}/></label>
          <label className="grid gap-1 text-body-sm">Stable slug<Input aria-label="Author slug" maxLength={100} value={fields.slug} disabled={disabled||!!editing} onChange={e=>change("slug",e.target.value)}/></label>
          <label className="grid gap-1 text-body-sm">Biography (optional)<Input.TextArea aria-label="Author biography" maxLength={2000} value={fields.bio} disabled={disabled} onChange={e=>change("bio",e.target.value)}/></label>
          <label className="grid gap-1 text-body-sm">HTTPS photo URL (optional)<Input aria-label="Author photo URL" maxLength={2048} value={fields.photoUrl} disabled={disabled} onChange={e=>change("photoUrl",e.target.value)}/></label>
          <Checkbox checked={fields.isPublic} disabled={disabled} onChange={event=>change("isPublic",event.target.checked)}>Public identity available to story picker</Checkbox>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" disabled={disabled||list.isError} loading={busy} onClick={()=>void save()}>{editing?"Save author identity":"Create author identity"}</Button>
          </div>
        </div>
      </div>}
    </Card>
  </section>;
}
