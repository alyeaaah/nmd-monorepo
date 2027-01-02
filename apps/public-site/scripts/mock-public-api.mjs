import sanitizeHtml from "sanitize-html";
import sharedSchema from "@repo/shared-schema";
const { boundNewsExcerpt, decodeStoredRichText } = sharedSchema;
const mockPlainText = value => value ? boundNewsExcerpt(
  sanitizeHtml(decodeStoredRichText(value), {allowedTags:[],allowedAttributes:{}})
    .replace(/&(amp|lt|gt);/g, (_, name)=>({amp:"&",lt:"<",gt:">"}[name]))
) : "";
function listStory({content, ...row}) {
  return {...row, excerpt:mockPlainText(row.metaDescription)||mockPlainText(content)};
}
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";

const port = Number(process.env.PORT ?? 8081);
const emptyList = (pageSize = 100) => ({
  data: [],
  meta: { page: 1, pageSize, total: 0 },
});
const stories = [
  {
    id: "8101", categoryId: null, category: null, title: "Synthetic homepage lead",
    author: "Test editor", content: "Synthetic article body.\nSecond plain-text paragraph.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Fixture story selected as the homepage lead.", slug: "synthetic-homepage-lead",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-30T10:00:00.000Z",
    createdAt: "2026-12-29T10:00:00.000Z", updatedAt: "2026-12-30T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8102", categoryId: null, category: null, title: "Synthetic latest story two",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Second fixture story.", slug: "synthetic-latest-two",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-29T10:00:00.000Z",
    createdAt: "2026-12-28T10:00:00.000Z", updatedAt: "2026-12-29T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8103", categoryId: null, category: null, title: "Synthetic latest story three",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Third fixture story.", slug: "synthetic-latest-three",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-28T10:00:00.000Z",
    createdAt: "2026-12-27T10:00:00.000Z", updatedAt: "2026-12-28T10:00:00.000Z", deletedAt: null,
  },
  {
    id: "8104", categoryId: null, category: null, title: "Synthetic latest story four",
    author: "Test editor", content: "Synthetic article body.", thumbnailUrl: null,
    thumbnailAltText: null, thumbnailPublicId: null,
    metaDescription: "Fourth fixture story.", slug: "synthetic-latest-four",
    publicationStatus: "PUBLISHED", publishedAt: "2026-12-27T10:00:00.000Z",
    createdAt: "2026-12-26T10:00:00.000Z", updatedAt: "2026-12-27T10:00:00.000Z", deletedAt: null,
  },
];
// Opt-in visual fixture: existing synthetic content, with both image and
// missing-image variants. No reference artwork or external requests.
if (process.env.EDITORIAL_UI_FIXTURE === "1") {
  for (const story of stories.slice(0, 3)) {
    story.thumbnailUrl = "http://127.0.0.1:8081/fixtures/article-cover.svg";
    story.thumbnailAltText = "Synthetic test cover";
  }
}
// Keep the lead/latest no-thumbnail fixtures unchanged. This one is available
// only by detail lookup so its image cannot change homepage selection/counts.
const imageStory = {
  ...stories[3], id: "8105", slug: "synthetic-article-with-thumbnail",
  title: "Synthetic article with thumbnail",
  thumbnailUrl: "http://127.0.0.1:8081/fixtures/upload/v1/cover.png",
  thumbnailAltText: "Synthetic thumbnail",
};
// Synthetic sections are older than the four homepage fixtures so the lead
// and latest-story regression checks remain unchanged.
const category = (id, slug, name, description = null, status = true, deletedAt = null) => ({
  id, slug, name, description, status, deletedAt,
  createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
});
const sections = [
  category("9201", "synthetic-section", "Synthetic Section", "Synthetic section description."),
  category("9202", "synthetic-empty-section", "Synthetic Empty Section"),
  category("9203", "synthetic-inactive-section", "Synthetic Inactive Section", null, false),
  category("9204", "synthetic-sibling-section", "Synthetic Sibling Section"),
  category("9205", "synthetic-deleted-section", "Synthetic Deleted Section", null, true, "2026-12-02T00:00:00.000Z"),
  category("9206", "synthetic-feed-outage", "Synthetic Feed Outage"),
];
const sectionStory = (index, categoryIndex = 0, changes = {}) => {
  const value = String(index).padStart(2, "0");
  const section = sections[categoryIndex];
  return {
    ...stories[0], id: String(9300 + index), title: `Synthetic section story ${value}`,
    slug: `synthetic-section-story-${value}`, categoryId: section.id, category: section,
    publishedAt: `2026-12-${String(26 - index).padStart(2, "0")}T10:00:00.000Z`,
    metaDescription: `Synthetic section story summary ${value}.`, ...changes,
  };
};
const sectionStories = [
  ...Array.from({ length: 11 }, (_, index) => sectionStory(index + 1)),
  sectionStory(12, 3, { title: "Synthetic sibling story" }),
  sectionStory(13, 0, { title: "Synthetic draft story", publicationStatus: "DRAFT", publishedAt: null }),
  sectionStory(14, 0, { title: "Synthetic deleted story", deletedAt: "2026-12-25T00:00:00.000Z" }),
];
// Detail-only fixtures: preserve the existing homepage and archive counts.
const richArticle = {
  ...imageStory, id:"9501", slug:"synthetic-rich-article", title:"Synthetic accessible rich article",
  categoryId:sections[0].id, category:sections[0], author:"Synthetic reporter",
  metaDescription:"A genuine synthetic article summary.", thumbnailAltText:"Synthetic article cover",
  thumbnailUrl:"http://127.0.0.1:8081/fixtures/article-cover.svg",
  updatedAt:"2026-12-31T10:00:00.000Z",
  content:encodeURIComponent(
    '<h1 class="text-heading-1">Body introduction</h1><p>Intro with <strong>emphasis</strong>.</p>'+
    '<h2>Details</h2><ul><li>First bullet</li><li>Second bullet</li></ul><ol><li>Step one</li></ol>'+
    '<table style="width:9999px"><caption>Evidence table</caption><thead><tr><th scope="col">Column A</th><th scope="col">Column B with a longer label</th><th scope="col">Column C with a longer label</th><th scope="col">Column D</th></tr></thead><tbody><tr><td>42</td><td>'+"X".repeat(120)+'</td><td>Example</td><td>Last</td></tr></tbody></table>'+
    '<p><a href="https://example.test/'+ "long".repeat(70) +'">https://example.test/'+ "long".repeat(70) +'</a></p>'+
    '<img src="https://example.test/synthetic-inline.png" width="1800" height="900" alt="Inline chart" onerror="alert(1)"><a href="javascript:alert(1)">bad link</a><script>window.articleAttack=true</script>'
  ),
};
const relatedOutageArticle = {...richArticle,id:"9502",slug:"synthetic-related-outage-article",title:"Synthetic article with unavailable related stories",categoryId:sections[5].id,category:sections[5],metaDescription:null,author:null,thumbnailUrl:null,content:"Body survives optional related outage."};
const relatedEmptyArticle = {...richArticle,id:"9503",slug:"synthetic-related-empty-article",title:"Synthetic article with no related stories",categoryId:sections[1].id,category:sections[1],metaDescription:null,author:null,thumbnailUrl:null,content:"No optional related stories."};
const metadataInitial = {
  ...imageStory, id:"9601", slug:"synthetic-metadata-correction",
  title:"Synthetic original approved headline", metaDescription:"Original approved description.",
  content:"Original approved article.",
  publishedAt:"2026-12-20T09:00:00.000Z", createdAt:"2026-12-19T09:00:00.000Z", updatedAt:"2026-12-20T09:00:00.000Z",
};
const metadataCorrected = {
  ...metadataInitial,
  title:'Reviewed correction: "A & B" <C> </script>',
  metaDescription:encodeURIComponent('<p>Corrected &quot;A &amp; B&quot; &lt;C&gt; &lt;/script&gt;</p><script>window.metadataAttack=true</script>'),
  content:"Approved corrected article.",
  thumbnailUrl:"http://127.0.0.1:8081/fixtures/article-cover.svg",
  thumbnailAltText:"Corrected approved cover",
  updatedAt:"2026-12-31T10:00:00.000Z",
};
const metadataEmpty = {
  ...metadataInitial, id:"9602", slug:"synthetic-metadata-empty",
  title:"Synthetic empty description", metaDescription:"<p>&nbsp;</p>", content:"<p>&nbsp;</p>",
  thumbnailUrl:"javascript:alert(1)", author:" ",
};
const metadataBodyFallback = {
  ...metadataEmpty,id:"9603",slug:"synthetic-metadata-body-fallback",
  title:"Synthetic body description", content:"<p>Fallback &amp; wisdom.</p>", thumbnailUrl:null,
};
let approvedMetadata = metadataInitial;
const detailOnly = [richArticle, relatedOutageArticle, relatedEmptyArticle, metadataEmpty, metadataBodyFallback];
const accessibilityFixture = process.env.READER_A11Y_FIXTURE === "1";
const accessibleStory = {...richArticle, id:"9901",slug:"synthetic-accessibility-card",
  title:"Synthetic accessibility card",metaDescription:"Synthetic accessible article description.",
  thumbnailAltText:"Synthetic cover showing a news illustration",publishedAt:"2026-12-31T11:00:00.000Z",
  updatedAt:"2026-12-31T11:00:00.000Z"};
const excerptFixture = process.env.EXCERPT_FIXTURE === "1";
const excerptLegacy = {...metadataBodyFallback,id:"9971",slug:"synthetic-excerpt75-legacy",title:"Excerpt75 legacy",
  categoryId:sections[3].id,category:sections[3],metaDescription:null,content:"<p>Legacy readable fallback "+ "x".repeat(2000)+" FULL_BODY_ONLY_LEGACY</p>",
  publishedAt:"2026-12-31T23:30:00.000Z",createdAt:"2026-12-31T23:30:00.000Z",updatedAt:"2026-12-31T23:30:00.000Z"};
const excerptSummary={...excerptLegacy,id:"9972",slug:"synthetic-excerpt75-summary",title:"Excerpt75 description",
  metaDescription:"<p>Visible bounded description.</p>",content:"<p>Full article "+ "y".repeat(2000)+" FULL_BODY_ONLY_SUMMARY</p>",
  publishedAt:"2026-12-31T23:31:00.000Z",updatedAt:"2026-12-31T23:31:00.000Z"};
const publicStories = [...stories, ...sectionStories, ...(accessibilityFixture?[accessibleStory]:[]),...(excerptFixture?[excerptLegacy,excerptSummary]:[])].filter(story => story.publicationStatus === "PUBLISHED" && story.publishedAt && story.deletedAt === null);
const counts = { homepageProductRequests: 0, productRequests: 0, feedRequests: 0, leadRequests: 0, sectionPage2Requests: 0, sitemapNewsRequests:0, sitemapSectionRequests:0, sitemapProductRequests:0 };
const fixtureProduct = (id, type) => ({
  id, type, categoryId:null, category:null, name:`Synthetic ${type} catalog item`,
  dosageFormId:null, dosageForm:null, publicationStatus:"PUBLISHED", isActive:true,
  publishedAt:"2026-12-20T09:00:00.000Z", createdAt:"2026-12-19T09:00:00.000Z", updatedAt:"2026-12-20T09:00:00.000Z", deletedAt:null,
  description:"Synthetic general product description",primaryImageUrl:null, indication:null, composition:null, package:null, flavour:null, atcClassification:null, dosages:[],images:[],warnings:[],
});
const isPublicProduct = p => p.publicationStatus === "PUBLISHED" && p.isActive && p.deletedAt === null;
const publicProductList = p => ({id:p.id,name:p.name,categoryId:p.categoryId,category:p.category,primaryImageUrl:p.primaryImageUrl});
const publicProductDetail = p => ({...publicProductList(p),description:p.description,images:p.images});
const fixtureProducts = [fixtureProduct("9701","internal"),fixtureProduct("9702","external")];

// Sitemap-only fixture mode. The ordinary reader suite continues using its
// small curated data set; pageSize=100 is the sitemap's collection request.
let sitemapMode = "normal";
const bulkSitemapNews = Array.from({length:5001},(_,i)=>({
  ...stories[0],id:String(200000+i),slug:`synthetic-sitemap-story-${i+1}`,
  title:`Synthetic sitemap story ${i+1}`,publishedAt:"2026-12-10T09:00:00.000Z",
  updatedAt:"2026-12-10T09:00:00.000Z",
}));
const sitemapLegacy = {...stories[0],id:"299999",slug:null,title:"Synthetic ID-only story"};
const sitemapPrivate = {...stories[0],id:"299990",slug:"sitemap-private-draft",publicationStatus:"DRAFT",publishedAt:null};
const sitemapRemoved = {...stories[0],id:"299991",slug:"sitemap-withdrawn",deletedAt:"2026-12-31T10:00:00.000Z"};
const sitemapAmbiguous = {...stories[0],id:"299992",slug:"299990"};
const sitemapInvalidSlug = {...stories[0],id:"299993",slug:""};
const bulkSections = Array.from({length:102},(_,i)=>category(String(250000+i),`synthetic-sitemap-section-${i+1}`,`Synthetic sitemap section ${i+1}`));
const sitemapFixtureNews = () => [...bulkSitemapNews,metadataCorrected,sitemapLegacy,sitemapPrivate,sitemapRemoved,sitemapAmbiguous,sitemapInvalidSlug,{...bulkSitemapNews[0],updatedAt:"2026-12-31T11:00:00.000Z"}];
const sitemapFixtureSections = () => [...bulkSections,sections[2],sections[4],bulkSections[0]];
const sitemapFixtureProducts = () => [
  ...fixtureProducts,
  {...fixtureProducts[0],id:"9791",publicationStatus:"DRAFT"},
  {...fixtureProducts[0],id:"9792",isActive:false},
  {...fixtureProducts[0],id:"9793",deletedAt:"2026-12-31T10:00:00.000Z"},
  fixtureProducts[0],
];

let contactRequests = 0;
const server = createServer(async (request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.setHeader("cache-control", "no-store");

  // Synthetic only: a public identity with no staff grants to test account landing.
  if (path === "/api/v1/auth/me" && process.env.PROFESSIONAL_RETIREMENT_FIXTURE === "1") {
    response.setHeader("access-control-allow-origin","http://127.0.0.1:5173");
    response.setHeader("access-control-allow-credentials","true");
    if (!request.headers.cookie?.includes("dx_signed_in=1")) {
      response.writeHead(401).end(JSON.stringify({error:"No synthetic session"}));return;
    }
    response.writeHead(200).end(JSON.stringify({data:{
      id:"c483e126-1996-4cdb-986c-92a2d8b8500e", email:"public@example.invalid",
      name:"Synthetic public reader", avatarUrl:null, authProvider:"credentials",
      roles:[],permissions:[],pendingVerificationPermissions:[],nmdVerificationStatus:null,
      emailVerifiedAt:"2026-12-31T10:00:00.000Z"
    }}));return;
  }
  if (path === "/api/v1/auth/logout" && process.env.PROFESSIONAL_RETIREMENT_FIXTURE === "1") {
    response.setHeader("access-control-allow-origin","http://127.0.0.1:5173");
    response.setHeader("access-control-allow-credentials","true");
    response.setHeader("access-control-allow-methods","POST, OPTIONS");
    response.setHeader("access-control-allow-headers","content-type");
    if(request.method==="OPTIONS"){response.writeHead(204).end();return;}
    response.setHeader("set-cookie","dx_signed_in=; Path=/; Max-Age=0; SameSite=Lax");
    response.writeHead(200).end(JSON.stringify({data:{message:"Signed out"}}));return;
  }

  if (path === "/api/v1/public/catalog-settings") {
    response.writeHead(200).end(JSON.stringify({ data: { showProducts: process.env.NEXT_PUBLIC_TEST_SHOW_PRODUCTS === "1" } }));
    return;
  }

  if (/^\/fixtures\/upload\/(?:c_fill,w_(?:300|480|720|1200)\/)?v1\/cover\.png$/.test(path)) {
    response.setHeader("content-type", "image/png");
    response.writeHead(200).end(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0WQAAAAASUVORK5CYII=", "base64"));
    return;
  }

  if (path === "/fixtures/article-cover.svg") {
    response.setHeader("content-type","image/svg+xml");
    response.writeHead(200).end('<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540" viewBox="0 0 960 540"><rect width="960" height="540" fill="#eaf2f9"/><path d="M0 540L290 110l195 280 130-180L960 540" fill="#8baec4"/><circle cx="720" cy="125" r="80" fill="#c8dde9"/><text x="48" y="66" font-family="sans-serif" font-size="29" fill="#15314e">Synthetic test cover</text></svg>');
    return;
  }

  if (path === "/dashboard" || path.startsWith("/dashboard/")) {
    // Reproduce the dashboard's deployment response headers. A real built
    // dashboard index is used when available, otherwise the source HTML
    // (public-site workflow does not build the dashboard).
    const dashboardDist = new URL("../../internal-dashboard/dist/index.html", import.meta.url);
    const dashboardIndex = existsSync(dashboardDist) ? dashboardDist : new URL("../../internal-dashboard/index.html", import.meta.url);
    const config = JSON.parse(readFileSync(new URL("../../internal-dashboard/vercel.json",import.meta.url),"utf8"));
    const robotHeader = config.headers.flatMap(rule=>rule.headers).find(header=>header.key.toLowerCase()==="x-robots-tag");
    if(robotHeader)response.setHeader(robotHeader.key,robotHeader.value);
    response.setHeader("content-type","text/html; charset=utf-8");
    response.writeHead(200).end(readFileSync(dashboardIndex,"utf8"));
    return;
  }

  if (path === "/__smoke-contact-count") {
    response.writeHead(200).end(JSON.stringify({ count: contactRequests }));
    return;
  }
  if (path === "/api/v1/public/contact") {
    response.setHeader("access-control-allow-origin", "http://127.0.0.1:5173");
    response.setHeader("access-control-allow-credentials", "true");
    response.setHeader("access-control-allow-methods", "POST, OPTIONS");
    response.setHeader("access-control-allow-headers", "content-type");
    if (request.method === "OPTIONS") { response.writeHead(204).end(); return; }
    if (request.method === "POST") {
      contactRequests++;
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString());
      if (!body.captchaToken?.startsWith("synthetic-contact-") && !(accessibilityFixture && body.captchaToken==="captcha-disabled")) {
        response.writeHead(400).end(JSON.stringify({error:"Captcha verification failed."})); return;
      }
      if (body.message === "field error") {
        response.writeHead(400).end(JSON.stringify({issues:[{path:["message"],message:"Synthetic field error"}]}));return;
      }
      if (body.message === "captcha rejected") {
        response.writeHead(400).end(JSON.stringify({error:"Captcha verification failed. Please try again."}));return;
      }
      if (body.message === "rate limited") {
        response.writeHead(429).end(JSON.stringify({error:"Too many requests."}));return;
      }
      if (body.message === "server error") {
        response.writeHead(503).end(JSON.stringify({error:"Synthetic failure"}));return;
      }
      if (!((body.topic === "correction" && (body.articleUrl === "http://127.0.0.1:5173/news/synthetic-homepage-lead" || (accessibilityFixture && body.articleUrl==="http://127.0.0.1:5173/news/synthetic-accessibility-card"))) || (body.topic === "news_tip" && body.articleUrl === null))) {
        response.writeHead(400).end(JSON.stringify({issues:[{path:["articleUrl"],message:"Synthetic article mismatch"}]}));return;
      }
      response.writeHead(201).end(JSON.stringify({data:{id:"1"}}));return;
    }
  }

  if (path === "/health") {
    response.writeHead(200).end(JSON.stringify({ ok: true }));
    return;
  }

  // Local fixture control models a new working revision and a later approval.
  // Only the approved revision is reachable through public detail routes.
  if (path === "/__smoke-metadata-correction" && request.method === "POST") {
    approvedMetadata = metadataCorrected;
    response.writeHead(200).end(JSON.stringify({ approved: true }));
    return;
  }

  if (path === "/__smoke-sitemap" && request.method === "POST") {
    const mode = new URL(request.url, "http://127.0.0.1").searchParams.get("mode");
    if (!["normal","large","news-outage","sections-outage","products-outage","capacity"].includes(mode)) {
      response.writeHead(400).end(JSON.stringify({message:"Unknown sitemap fixture mode"}));return;
    }
    sitemapMode = mode;
    response.writeHead(200).end(JSON.stringify({mode}));return;
  }

  if (path === "/__smoke-stats") {
    response.writeHead(200).end(JSON.stringify(counts));
    return;
  }

  if (path === "/api/v1/public/news/lead") {
    counts.leadRequests += 1;
    response.writeHead(200).end(JSON.stringify({ data: stories[0] }));
    return;
  }

  if (path === "/api/v1/public/news") {
    counts.feedRequests += 1;
    const params = new URL(request.url ?? "/", "http://127.0.0.1").searchParams;
    const page = Number(params.get("page") ?? 1);
    const pageSize = Number(params.get("pageSize") ?? 20);
    const categoryId = params.get("categoryId");
    if (categoryId === "9206") { response.writeHead(503).end(JSON.stringify({ message: "synthetic news feed outage" })); return; }
    if (categoryId === "9201" && page === 2) counts.sectionPage2Requests += 1;
    if (pageSize === 100 && !categoryId && !params.get("q")) counts.sitemapNewsRequests++;
    if (pageSize === 100 && !categoryId && !params.get("q") && sitemapMode !== "normal") {
      if (sitemapMode === "news-outage" && page === 2) {
        response.writeHead(503).end(JSON.stringify({message:"Synthetic second news page outage"})); return;
      }
      const rows=sitemapFixtureNews();
      const total=sitemapMode==="capacity"?10001:rows.length;
      response.writeHead(200).end(JSON.stringify({data:rows.slice((page-1)*pageSize,page*pageSize).map(listStory),meta:{page,pageSize,total}}));return;
    }
    const q = params.get("q")?.trim().toLowerCase();
    if(accessibilityFixture && q==="synthetic reader outage") { response.writeHead(503).end(JSON.stringify({message:"synthetic archive outage"}));return; }
    const data = publicStories.filter(story => (!categoryId || story.categoryId === categoryId) &&
      (!q || story.title.toLowerCase().includes(q) || story.metaDescription?.toLowerCase().includes(q)))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || Number(b.id) - Number(a.id));
    response.writeHead(200).end(JSON.stringify({
      data: data.slice((page - 1) * pageSize, page * pageSize).map(listStory),
      meta: { page, pageSize, total: data.length },
    }));
    return;
  }

  const newsPath = path.match(/^\/api\/v1\/public\/news\/(slug\/)?([^/]+)$/);
  if (newsPath) {
    const key = decodeURIComponent(newsPath[2]);
    const bySlug=Boolean(newsPath[1]);
    if(bySlug && /^\d+$/.test(key)){response.writeHead(404).end(JSON.stringify({message:"numeric alias is not a slug"}));return;}
    if (key === "synthetic-private-api-row") {
      response.writeHead(200).end(JSON.stringify({data:{...richArticle, id:"9504", slug:key, title:"PRIVATE DRAFT METADATA SENTINEL", metaDescription:"PRIVATE DRAFT DESCRIPTION SENTINEL", publicationStatus:"DRAFT", publishedAt:null}}));return;
    }
    const story = [...publicStories, imageStory, approvedMetadata, ...detailOnly, ...(sitemapMode!=="normal"?[...bulkSitemapNews,sitemapLegacy,sitemapAmbiguous,sitemapInvalidSlug,metadataCorrected]:[])].find(item => bySlug ? item.slug === key : item.id === key.replace(/^0+(?=\d)/,""));
    response.writeHead(story ? 200 : 404).end(JSON.stringify(story ? { data: story } : { message: "synthetic story not found" }));
    return;
  }

  if (path === "/api/v1/public/news-categories") {
    const params=new URL(request.url ?? "/", "http://127.0.0.1").searchParams;
    const page=Number(params.get("page")??1), pageSize=Number(params.get("pageSize")??100);
    if(pageSize===100) counts.sitemapSectionRequests++;
    if(sitemapMode==="sections-outage"&&pageSize===100){response.writeHead(503).end(JSON.stringify({message:"Synthetic section collection outage"}));return;}
    const data = pageSize===100&&sitemapMode!=="normal" ? sitemapFixtureSections() : sections.filter(section => section.status && section.deletedAt === null);
    response.writeHead(200).end(JSON.stringify({ data:data.slice((page-1)*pageSize,page*pageSize), meta: { page, pageSize,total:data.length } }));
    return;
  }

  const categoryPath = path.match(/^\/api\/v1\/public\/news-categories\/([^/]+)$/);
  if (categoryPath) {
    const slug = decodeURIComponent(categoryPath[1]);
    if (slug === "synthetic-lookup-outage") { response.writeHead(503).end(JSON.stringify({ message: "synthetic category lookup outage" })); return; }
    const section = [...sections,...(sitemapMode!=="normal"?bulkSections:[])].find(item => item.slug === slug && item.status && item.deletedAt === null);
    response.writeHead(section ? 200 : 404).end(JSON.stringify(section ? { data: section } : { message: "synthetic section not found" }));
    return;
  }

  if (path === "/api/v1/public/products") {
    const pageSize = new URL(request.url ?? "/", "http://127.0.0.1").searchParams.get("pageSize");
    counts.productRequests += 1;
    if (pageSize === "4") counts.homepageProductRequests += 1;
    const params = new URL(request.url ?? "/", "http://127.0.0.1").searchParams;
    const types = (params.get("type") ?? "internal").split(",");
    const page=Number(params.get("page")??1),size=Number(pageSize??12);
    if(size===100) counts.sitemapProductRequests++;
    if(sitemapMode==="products-outage"&&size===100){response.writeHead(503).end(JSON.stringify({message:"Synthetic product collection outage"}));return;}
    const data = (size===100&&sitemapMode!=="normal"?sitemapFixtureProducts():fixtureProducts).filter(product=>types.includes(product.type)&&isPublicProduct(product));
    response.writeHead(200).end(JSON.stringify({data:data.slice((page-1)*size,page*size).map(publicProductList),meta:{page,pageSize:size,total:data.length}}));
    return;
  }

  const productPath = path.match(/^\/api\/v1\/public\/products\/(\d+)$/);
  if (productPath) {
    counts.productRequests += 1;
    const product = fixtureProducts.find(item=>item.id===productPath[1]);
    response.writeHead(product?200:404).end(JSON.stringify(product?{data:publicProductDetail(product)}:{message:"Synthetic product not found"}));
    return;
  }

  if (path === "/api/v1/public/product-categories") {
    counts.productRequests += 1;
    response.writeHead(200).end(JSON.stringify(emptyList(100)));
    return;
  }

  response.writeHead(404).end(JSON.stringify({ message: "synthetic fixture has no route" }));
});

server.listen(port, "127.0.0.1");
