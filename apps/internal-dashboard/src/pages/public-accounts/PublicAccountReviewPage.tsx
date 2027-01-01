import { useRef, useState } from "react";
import { Alert } from "antd";
import { Button } from "@repo/ui/button";
import { useQuery } from "@tanstack/react-query";
import { publicAccountsApi, type PublicAccountStatus, type PublicAccountReviewItem } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { useConfirm } from "../../components/confirm/ConfirmProvider";

const api = createAuthenticatedZodiosClient(publicAccountsApi);
const filters = ["PENDING", "APPROVED", "REJECTED"] as const;
const labels = {PENDING:"Pending",APPROVED:"Approved",REJECTED:"Rejected"};
export function PublicAccountReviewPage() {
  const [status, setStatus] = useState<PublicAccountStatus>("PENDING");
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{type:"success"|"error";message:string}>();
  const busy = useRef(false);
  const confirm = useConfirm();
  const query = useQuery({
    queryKey:["public-accounts",status,page],
    queryFn:({signal})=>api.listPublicAccounts({queries:{status,page},signal}).then(r=>r.data),
    staleTime:0, refetchOnWindowFocus:"always", retry:false,
  });
  async function decide(account: PublicAccountReviewItem, outcome:"APPROVED"|"REJECTED") {
    if (busy.current || account.status !== "PENDING") return;
    busy.current = true; setSaving(true); setFeedback(undefined);
    try {
      const label = outcome === "APPROVED" ? "Approve" : "Reject";
      const accepted = await confirm({
        intent: outcome === "APPROVED" ? "approve" : "reject",
        title: `${label} ${account.name}'s public account?`,
        description: outcome === "APPROVED"
          ? "This grants only public account access, never staff or CMS permissions."
          : "This final decision blocks public account access. Anonymous reading is unaffected.",
        confirmText: label, initialFocus:"cancel", reason:false,
      });
      if (accepted === null) return;
      await api.decidePublicAccount({status:outcome},{params:{id:account.id}});
      setFeedback({type:"success",message:`Account ${labels[outcome].toLowerCase()}.`});
      if (page > 1 && query.data?.data.length === 1) setPage(p=>p-1);
      await query.refetch();
    } catch {
      setFeedback({type:"error",message:"Could not confirm the decision. Refresh the queue before retrying."});
      await query.refetch();
    } finally {busy.current=false;setSaving(false);}
  }
  return (
    <section aria-labelledby="public-review-title" className="max-w-5xl space-y-4">
      <h1 id="public-review-title" className="text-heading-3">Public accounts</h1>
      <p className="text-body-sm">Review public signups separately from staff invitations. Only verified email accounts may be approved.</p>
      <div className="flex flex-wrap items-center gap-2" aria-label="Review status filter">
        {filters.map(filter=><Button key={filter} variant={filter===status?"primary":"outline"} aria-pressed={filter===status}
          disabled={saving} onClick={()=>{setStatus(filter);setPage(1);setFeedback(undefined);}}>{labels[filter]}</Button>)}
      </div>
      {feedback && <Alert showIcon {...feedback} />}
      {query.isError ? <Alert type="error" showIcon message="Unable to load account reviews."
        action={<Button variant="outline" onClick={()=>void query.refetch()}>Retry</Button>}/> :
      query.isFetching && !query.data ? <p role="status" className="text-body-sm">Loading accounts…</p> :
      !query.data?.data.length ? <p role="status" className="text-body-sm">No {labels[status].toLowerCase()} accounts.</p> :
      <ul className="space-y-3" aria-label="Public account review queue">
        {query.data.data.map(account=><li key={account.id} className="rounded-md border border-slate-200 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h2 className="break-words text-heading-5">{account.name}</h2>
              <p className="break-all text-body-sm">{account.email}</p>
              <p className="text-caption">{account.emailVerifiedAt ? "Email verified" : "Email not verified"} · {labels[account.status]}</p>
              <p className="text-caption">Registered {new Date(account.createdAt).toLocaleString()}</p>
              {account.decision && <p className="break-all text-caption">{labels[account.decision.status]} by {account.decision.actorId} on {new Date(account.decision.decidedAt).toLocaleString()}</p>}
            </div>
            {account.status==="PENDING" && <div className="flex flex-wrap gap-2">
              <Button variant="outline" disabled={saving||query.isFetching||!account.emailVerifiedAt} aria-label={`Approve ${account.name}`} onClick={()=>void decide(account,"APPROVED")}>Approve</Button>
              <Button variant="danger" disabled={saving||query.isFetching} aria-label={`Reject ${account.name}`} onClick={()=>void decide(account,"REJECTED")}>Reject</Button>
            </div>}
          </div>
        </li>)}
      </ul>}
      {query.data && query.data.total>query.data.pageSize && <div className="flex items-center gap-3">
        <Button variant="outline" disabled={page===1||saving||query.isFetching} onClick={()=>setPage(p=>p-1)}>Previous page</Button>
        <span className="text-body-sm">Page {page} of {Math.ceil(query.data.total/query.data.pageSize)}</span>
        <Button variant="outline" disabled={page*query.data.pageSize>=query.data.total||saving||query.isFetching} onClick={()=>setPage(p=>p+1)}>Next page</Button>
      </div>}
    </section>
  );
}
