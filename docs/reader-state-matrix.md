# NMDC Feed reader states and dormant ad placement (#215)

Source: [Figma Design system and empty states](https://www.figma.com/design/LKBOcE2h7mD13hyRMRtQ8k?node-id=9-1960), light and night boards. The same 18 semantic cases use reader tokens in both modes; no separate copies or fake stories. Empty and unavailable are distinct, with current successful content left visible. No editorial or catalog data is newly created.

| # | Figma example | Runtime surface and trigger | Recovery / behavior |
|---|---|---|---|
| 01 | Terkini / Belum ada kabar terkini | Breaking banner has no currently active, approved placement (or cannot prove eligibility). | Hide optional banner, no dummy news or activation action; published main feed remains independent. |
| 02 | Headline / Belum ada headline | Homepage no curated lead and no eligible live fallback. | Jelajahi rubrik → /news. A valid fallback is still displayed, not replaced by the state. |
| 03 | Berita terbaru / Belum ada berita terbaru | Latest list has zero live posts. If lead is the only story, show no other published news. | Lihat semua berita → /news; list failures announce unavailable with retry. |
| 04 | Sorotan rubrik / Belum ada sorotan | No active rubrics; a category-list failure is unavailable instead. | Jelajahi semua rubrik → /news; failed category feed affects only that card. |
| 05 | Nasional | Active rubric with no posts; name supplied by API, never hardcoded. | Belum ada berita {name}; Jelajahi rubrik lain → /news. |
| 06 | Ekonomi | Same component; actual active rubric data. | Same as 05. |
| 07 | Teknologi | Same component; actual active rubric data. | Same as 05. |
| 08 | Kesehatan | Same component; actual active rubric data. | Same as 05. |
| 09 | Gaya Hidup | Same component; actual active rubric data. | Same as 05. |
| 10 | Olahraga | Same component; actual active rubric data. | Same as 05. |
| 11 | Dunia | Same component; actual active rubric data. | Same as 05. |
| 12 | Cerita Visual / Belum ada cerita visual | No qualifying live approved gallery; normal covers never qualify. | Lihat berita terbaru → /news; failure retries. The parent coral/teal wash is retained. |
| 13 | Baca juga / Belum ada artikel terkait | Detail related query returns zero independent eligible articles. | Kembali ke rubrik → category or /news; network failure is distinct; loading skeleton reserves rail height. |
| 14 | Hasil pencarian / Tidak ada hasil | Filtered or paged /news response has no matches. | Hapus filter → /news; failure retry retains filters/query/page. |
| 15 | Arsip rubrik / Belum ada artikel pada periode ini | Valid active /section archive has no posts or page is out of range. | Valid first page or /news. No date filter currently exists, so “Reset tanggal” is intentionally not invented. Other author/topic archives keep their routes. |
| 16 | Detail artikel / Artikel tidak tersedia | Unknown, withdrawn, unpublished or inactive route remains not-found; no private title or metadata. | Kembali ke beranda, noindex. |
| 17 | Galeri foto / Belum ada foto | Absent optional gallery hidden; broken approved photo retains the reserved image frame and meaningful alt description; broken poster uses video-specific unavailable state. | Existing gallery navigation and optional player retry/transcript remain available. No fabricated gallery. |
| 18 | Katalog / Belum ada produk | OFF or unreadable visibility hides catalog entirely; ON with no products leaves optional home block hidden, catalog route shows empty state. ON outage explicit. | Kembali ke berita; filtered zero results clear filters. Existing catalog retry behavior retained. |

## Ad layout boundary (not advertising)

- Default `preview=false`; normal reader HTML contains no slot and no reserved blank hole. Explicit `NMDC_READER_AD_PREVIEW=true` requires loopback `NEXT_PUBLIC_PUBLIC_URL`; this is a local synthetic fixture configuration, never a production setting.
- Homepage after headline/latest before Sorotan; width 970×90 when actual content container fits. Otherwise 320×100 when it fits; under 320px both hidden.
- Article after first **top-level text paragraph** and before a later top-level subheading, width 728×90 or fitting 320×100. Input is the existing server-sanitized normalized article markup, split only with the existing parser library's structured DOM, not a string/regex. If no safe boundary, no slot; no raw editor markup inserted.
- CSS container queries choose a fitting variant before paint. 20px vertical margins each side only while displayed; no focus stop, script, iframe, vendor, pixel, consent or live advertisement. Preview label identifies it as design-only.
- Future integration needs separate approval of vendor, consent/commercial hosting, budgets and ad rendering. Nothing should enable real ads on staging or shared public environments in this issue.

## Reader-only verification caveats

- The existing Next App Router HTTP404/500 transport can initially emit its framework error document before the reader layout hydrates. The requested route still retains its server status and generic noindex metadata; theme initialization is verified after that error document hydrates. Successful reader pages retain the synchronous pre-hydration first-paint check.
- Public fonts are bundled through existing Next font loading. Removed the redundant shared remote font import; the dashboard keeps its existing identical import in its own stylesheet, so this adds no dashboard font change.
- Media fallback text is outside the thumbnail mask, and in a compact card sits above the notch; artwork alone is clipped.
