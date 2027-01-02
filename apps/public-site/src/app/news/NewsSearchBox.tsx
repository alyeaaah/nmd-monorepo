"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { SEARCH_MAX_LENGTH } from "@/lib/listParams";
import { discoveryTracker } from "@/lib/discovery-client";
import { editedNewsQueryHref, newsPageHref } from "@/lib/newsSearch";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@repo/ui/button";
import { SearchOutlined } from "@ant-design/icons";
import { startNavigationProgress } from "@/components/NavigationProgress";

type NewsSearchBoxProps = { defaultValue?: string; categoryId?: string; resultTotal?: number | null; page?: number };

export function NewsSearchBox({ defaultValue = "", categoryId, resultTotal = null, page = 1 }: NewsSearchBoxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const routeKey = searchParams.toString();
  const [, startTransition] = useTransition();
  const [value, setValue] = useState(defaultValue);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Back, reload, category links and page links sync the visible input, but
  // never schedule a new search or remove the URL's existing page parameter.
  useEffect(() => {
    setValue(defaultValue);
    return () => { if (pending.current !== null) clearTimeout(pending.current); pending.current = null; };
  }, [defaultValue, routeKey]);

  // Props are the server's completed result, never the input's typing state.
  useEffect(() => {
    if(page===1) discoveryTracker.completeSearch(newsPageHref({q:defaultValue,categoryId}),resultTotal);
  },[defaultValue,categoryId,page,resultTotal]);
  function handleEdit(next: string) {
    setValue(next);
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
    const href = editedNewsQueryHref(next, defaultValue, categoryId);
    if (href === null) return;
    const locationAtEdit = window.location.pathname + window.location.search;
    pending.current = setTimeout(() => {
      pending.current = null;
      // A navigation can complete just before React's effect cleans up.
      // Discard the old edit instead of overwriting the newly visited URL.
      if (window.location.pathname + window.location.search !== locationAtEdit) return;
      discoveryTracker.beginSearch(href);
      startNavigationProgress();
      startTransition(() => router.push(href));
    }, 400);
  }

  return (
    <form className="flex w-full max-w-xl items-center gap-2" role="search" onSubmit={(event)=>{event.preventDefault();if(pending.current!==null)clearTimeout(pending.current);pending.current=null;const href=editedNewsQueryHref(value,defaultValue,categoryId);if(href){discoveryTracker.beginSearch(href);startNavigationProgress();startTransition(()=>router.push(href));}}}>
    <label className="relative block min-w-0 flex-1">
      <SearchOutlined aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-reader-muted" />
      <input
        className="h-11 w-full rounded-full border border-reader-border bg-reader-background pl-11 pr-4 text-body-md font-inter text-reader-text outline-none placeholder:text-reader-muted focus-visible:ring-2 focus-visible:ring-reader-focus"
        name="q" data-search-ready={ready} aria-label="Cari berita dan wawasan" maxLength={SEARCH_MAX_LENGTH}
        onChange={event => handleEdit(event.target.value)} placeholder="Cari berita" type="search" value={value}
      />
    </label>
    <Button type="submit" variant="primary" className="!h-11 !rounded-lg !px-4">Cari</Button>
    </form>
  );
}
