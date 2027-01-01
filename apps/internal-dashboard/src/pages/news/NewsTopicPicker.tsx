import { Alert, Input } from "antd";
import { Button } from "@repo/ui/button";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createNewsTopicSchema, updateNewsTopicSchema, type NewsTopicDto, type PublicNewsTopic } from "@repo/shared-schema";
import { NewsTopicsClient, topicKeys, useNewsTopics } from "../../hooks/news/topics";

export function NewsTopicPicker({userId,canManage,disabled,selectedIds,initialTopics,onChange}:{
  userId:string;canManage:boolean;disabled:boolean;selectedIds:string[];
  initialTopics?:Array<PublicNewsTopic & {id:string}>;onChange:(ids:string[])=>void;
}){
  const [search,setSearch]=useState(""),[page,setPage]=useState(1);
  const [remembered,setRemembered]=useState<Record<string,string>>(()=>Object.fromEntries((initialTopics??[]).map(t=>[t.id,t.name])));
  const [editing,setEditing]=useState<NewsTopicDto|null>(null),[name,setName]=useState(""),[slug,setSlug]=useState("");
  const [active,setActive]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const cache=useQueryClient();
  const topics=useNewsTopics(userId,{page,pageSize:20,status:canManage?"all":"active",...(search.trim()?{q:search.trim()}:{})});
  const rows=topics.data?.data??[];
  function toggle(row:NewsTopicDto){
    if(selectedIds.includes(row.id))onChange(selectedIds.filter(id=>id!==row.id));
    else if(row.isActive&&selectedIds.length<10){
      setRemembered(old=>({...old,[row.id]:row.name}));onChange([...selectedIds,row.id]);
    }
  }
  function edit(row:NewsTopicDto|null){
    setEditing(row);setName(row?.name??"");setSlug(row?.slug??"");setActive(row?.isActive??true);setError("");
  }
  async function save(){
    if(disabled||busy||!canManage)return;
    setError("");setBusy(true);
    try{
      if(editing){
        const data=updateNewsTopicSchema.parse({name,isActive:active,expectedVersion:editing.version});
        await NewsTopicsClient.updateNewsTopic(data,{params:{id:editing.id},timeout:15000});
      }else{
        await NewsTopicsClient.createNewsTopic(createNewsTopicSchema.parse({name,slug,isActive:active}),{timeout:15000});
      }
      await cache.invalidateQueries(topicKeys.all);edit(null);
    }catch{setError("Unable to save this topic. Check the name, slug, and latest version.");}
    finally{setBusy(false);}
  }
  return <fieldset className="grid min-w-0 gap-2 rounded border border-slate-200 p-3">
    <legend className="text-body-sm font-semibold">Story topics (optional)</legend>
    <p className="m-0 text-caption text-gray-secondaryText">Choose up to ten active topics across sections. Changes are private until this revision is approved.</p>
    <p role="status" className="m-0 text-caption">{selectedIds.length} of 10 selected</p>
    <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Selected story topics">
      {selectedIds.map((id,index)=><li key={id} className="flex min-w-0 items-center gap-1 rounded bg-slate-100 px-2 py-1">
        <span className="break-words">{rows.find(row=>row.id===id)?.name??remembered[id]??initialTopics?.find(t=>t.id===id)?.name??`Topic ${index+1}`}</span>
        <Button type="button" size="sm" variant="outline" disabled={disabled} aria-label={`Remove topic ${rows.find(row=>row.id===id)?.name??remembered[id]??initialTopics?.find(t=>t.id===id)?.name??index+1}`} onClick={()=>onChange(selectedIds.filter(value=>value!==id))}>Remove</Button>
      </li>)}
    </ul>
    <label className="grid gap-1 text-body-sm">Find topics
      <Input aria-label="Find topics" value={search} maxLength={120} disabled={disabled} onChange={event=>{setPage(1);setSearch(event.target.value);}}/>
    </label>
    {topics.isError?<Alert type="error" message="Unable to load topics" action={<Button type="button" size="sm" variant="outline" onClick={()=>void topics.refetch()}>Retry topics</Button>}/>:null}
    <div className="grid gap-1" aria-label="Available topics">
      {rows.map(row=><div key={row.id} className="flex flex-wrap items-center gap-2">
        <label className="flex min-w-0 flex-1 items-center gap-2">
          <input type="checkbox" checked={selectedIds.includes(row.id)} disabled={disabled||(!row.isActive&&!selectedIds.includes(row.id))||(selectedIds.length>=10&&!selectedIds.includes(row.id))} onChange={()=>toggle(row)}/>
          <span className="break-words">{row.name}{row.isActive?"":" (inactive)"}</span>
        </label>
        {canManage?<Button type="button" size="sm" variant="outline" disabled={disabled||busy} onClick={()=>edit(row)}>Edit {row.name}</Button>:null}
      </div>)}
      {!rows.length&&!topics.isLoading&&!topics.isError?<p className="m-0">No matching topics.</p>:null}
      {topics.isFetching?<p role="status" className="m-0">Loading topics...</p>:null}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={disabled||page<=1||topics.isFetching} onClick={()=>setPage(old=>old-1)}>Previous topics</Button>
      <Button type="button" size="sm" variant="outline" disabled={disabled||topics.isFetching||page*20>=(topics.data?.meta.total??0)} onClick={()=>setPage(old=>old+1)}>Next topics</Button>
    </div>
    {canManage?<details className="grid min-w-0 gap-2 rounded border border-slate-200 p-2" open={editing?true:undefined}>
      <summary className="cursor-pointer font-semibold">Manage topics</summary>
      <p className="text-caption">Deactivation blocks new approvals; already published tags and historic revisions are preserved.</p>
      <label className="grid gap-1">Topic name<Input aria-label="Topic name" value={name} maxLength={120} disabled={disabled||busy} onChange={e=>setName(e.target.value)}/></label>
      <label className="grid gap-1">Stable topic slug<Input aria-label="Stable topic slug" value={slug} maxLength={80} disabled={disabled||busy||Boolean(editing)} onChange={e=>setSlug(e.target.value)}/></label>
      <label className="flex items-center gap-2"><input type="checkbox" checked={active} disabled={disabled||busy} onChange={e=>setActive(e.target.checked)}/>Active topic</label>
      {error?<Alert type="error" message={error}/>:null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={disabled||busy||!name.trim()||(!editing&&!slug.trim())} onClick={()=>void save()}>{editing?"Save topic":"Create topic"}</Button>
        {editing?<Button type="button" size="sm" variant="outline" disabled={disabled||busy} onClick={()=>edit(null)}>Cancel topic edit</Button>:null}
      </div>
    </details>:null}
  </fieldset>;
}
