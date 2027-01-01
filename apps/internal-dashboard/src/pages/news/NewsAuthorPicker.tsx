import { Alert, Input } from "antd";
import { Button } from "@repo/ui/button";
import { useState } from "react";
import type { NewsAuthorDto } from "@repo/shared-schema";
import { useNewsAuthors } from "../../hooks/news/authors";

export function NewsAuthorPicker({ userId, disabled, selectedId, byline, initialProfile, onSelect, onClear }: {
  userId: string; disabled: boolean; selectedId?: string | null; byline: string | null; initialProfile?: NewsAuthorDto | null;
  onSelect: (profile: NewsAuthorDto) => void; onClear: () => void;
}) {
  const [search,setSearch]=useState("");
  const [q,setQ]=useState("");
  const [page,setPage]=useState(1);
  const [remembered,setRemembered]=useState<NewsAuthorDto|null>(initialProfile??null);
  const list=useNewsAuthors(userId,{page,pageSize:20,status:"public",...(q?{q}:{})});
  const rows=list.data?.data??[];
  const selected=rows.find(row=>row.id===selectedId) ??
    (remembered?.id===selectedId?remembered:null) ??
    (initialProfile?.id===selectedId?initialProfile:null);
  const total=list.data?.meta.total??0;
  return <div className="grid min-w-0 gap-2 rounded border border-slate-200 p-3">
    <p className="m-0 text-body-sm font-semibold">Public author identity (optional)</p>
    <p className="m-0 text-caption text-gray-secondaryText">Choose an existing identity, or keep a free-text byline. Equal names are distinguished by slug. This does not grant staff access.</p>
    {selectedId?<div className="grid min-w-0 gap-1" aria-label="Selected author identity">
      <p className="m-0 break-words text-body-sm font-semibold">{byline??selected?.displayName??"Selected author"}{selected? ` (/${selected.slug})`:""}</p>
      {selected && !selected.isPublic?<p className="m-0 text-caption">Inactive profile; existing byline is preserved.</p>:null}
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onClear}>Use free-text byline</Button>
    </div>:<p className="m-0 text-caption">No public profile linked.</p>}
    <div className="flex flex-wrap items-end gap-2">
      <label className="grid min-w-0 flex-1 gap-1 text-body-sm">Find an author
        <Input aria-label="Find an author" maxLength={120} value={search} disabled={disabled} onChange={event=>setSearch(event.target.value)} />
      </label>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>{setQ(search.trim());setPage(1);}}>Search authors</Button>
    </div>
    {list.isError?<Alert type="error" message="Unable to load author identities"
      action={<Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>void list.refetch()}>Retry authors</Button>}/>:null}
    <label className="grid min-w-0 gap-1 text-body-sm">Select author profile
      <select aria-label="Select author profile" value={rows.some(row=>row.id===selectedId)?selectedId??"":""}
        className="w-full min-w-0 rounded border border-slate-300 px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500"
        disabled={disabled||list.isFetching||list.isError||!rows.length}
        onChange={event=>{const row=rows.find(item=>item.id===event.target.value);if(row){setRemembered(row);onSelect(row);}}}>
        <option value="">{list.isLoading?"Loading authors...":rows.length?"Choose an author":"No active author profiles"}</option>
        {rows.map(row=><option key={row.id} value={row.id}>{row.displayName} (/{row.slug})</option>)}
      </select>
    </label>
    <div className="flex flex-wrap items-center gap-2 text-caption">
      <Button type="button" variant="outline" size="sm" disabled={disabled||list.isFetching||page<=1} onClick={()=>setPage(page-1)}>Previous authors</Button>
      <span role="status">Page {page} of {Math.max(1,Math.ceil(total/20))}</span>
      <Button type="button" variant="outline" size="sm" disabled={disabled||list.isFetching||page*20>=total} onClick={()=>setPage(page+1)}>Next authors</Button>
    </div>
  </div>;
}
