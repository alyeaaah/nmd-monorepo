import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  ContentBookmarksProvider,
  ContentBookmarkButton,
} from "../src/components/content/ContentBookmarks";
import { JournalReadButton } from "../src/components/content/JournalReadButton";

function client() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, cacheTime: 0, staleTime: Infinity },
    },
  });
}

test("bookmark buttons restore saved state independently for journals and premium content", () => {
  const cache = client();
  cache.setQueryData(["content-bookmarks", "JOURNAL", "42"], ["42"]);
  cache.setQueryData(["content-bookmarks", "PREMIUM_CONTENT", "42"], []);
  for (const contentType of ["JOURNAL", "PREMIUM_CONTENT"] as const) {
    const saved = contentType === "JOURNAL";
    const html = renderToStaticMarkup(
      <QueryClientProvider client={cache}>
        <ContentBookmarksProvider contentType={contentType} contentIds={["42"]}>
          <ContentBookmarkButton contentId="42" title="Clinical resource" />
        </ContentBookmarksProvider>
      </QueryClientProvider>,
    );
    assert.match(html, new RegExp(`aria-pressed="${saved}"`));
    // A saved bookmark stays clickable so it can be removed (TC-JRNL-04).
    assert.equal(html.includes('disabled=""'), false);
    assert.equal(html.includes("Remove bookmark Clinical resource"), saved);
  }
  cache.clear();
});

test("journal read button restores its persisted read state", () => {
  const cache = client();
  cache.setQueryData(["journal-read-status", "42"], {
    data: { isRead: true, readAt: "2026-10-22T00:00:00.000Z" },
  });
  const html = renderToStaticMarkup(
    <QueryClientProvider client={cache}>
      <JournalReadButton journalId="42" />
    </QueryClientProvider>,
  );
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /Marked As Read/);
  assert.doesNotMatch(html, /disabled=""/);
  cache.clear();
});
