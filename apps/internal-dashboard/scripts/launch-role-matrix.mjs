// #76: exercise the actual role-checked CMS routes and API, not a mocked
// permission set. Called only by the isolated catalog67 acceptance fixture.
import assert from "node:assert/strict";
const checks = [
  { path:"/overview", api:null, roles:["reporter","editor","admin"], marker:"Dashboard" },
  { path:"/news", api:"/api/v1/admin/news", roles:["reporter","publisher","admin"], marker:"News & Insight" },
  { path:"/media", api:"/api/v1/admin/media/assets", roles:["reporter","publisher","admin"], marker:"Media Library" },
  { path:"/news-categories", api:"/api/v1/admin/news/categories", roles:["admin"], marker:"News & Insight Categories" },
  { path:"/products", api:"/api/v1/admin/products", roles:["editor","admin"], marker:"Products", catalog:true },
  { path:"/product-categories", api:"/api/v1/admin/product-categories", roles:["editor","admin"], marker:"Product Categor", catalog:true },
  { path:"/settings", api:"/api/v1/admin/catalog-settings", roles:["admin"], marker:"Site settings" },
  { path:"/public-accounts", api:"/api/v1/admin/public-accounts", roles:["admin"], marker:"Public accounts" },
  { path:"/users", api:"/api/v1/admin/staff", roles:["admin"], marker:"CMS Staff" },
  { path:"/roles", api:"/api/v1/roles", roles:["admin"], marker:"Role Management" },
];
const roles=["public","reporter","publisher","editor","disabled","admin"];
export async function verifyLaunchRoles({ids,visible,request,session,cdp,evaluate,until,check,dashboard,site,shot,roleScope="all"}) {
  assert.equal(process.env.NODE_ENV,"test");
  assert.equal(process.env.RBAC_TEST_DATABASE,"1");
  const db=new URL(process.env.DATABASE_URL);
  assert.equal(db.hostname,"127.0.0.1");
  assert.match(db.pathname,/^\/catalog67_[a-z0-9_]+$/);
  assert.ok(ids.tokens.disabled,"explicit inactive staff fixture required");
  assert.ok(["all","admin"].includes(roleScope),"recognized diagnostic scope only");
  for(const role of roleScope==="admin"?["admin"]:roles) {
    const token=role==="public"?undefined:ids.tokens[role];
    for(const c of checks.filter(c=>c.api)) {
      const expected=role==="public"?401:!c.roles.includes(role)?403:c.catalog&&!visible?404:200;
      const result=await request(c.api,"GET",undefined,token);
      check(result.status===expected,`S76 ${visible?"ON":"OFF"} ${role} API ${c.path}: ${expected} (actual ${result.status})`);
    }
    const s=await session(token);
    try {
      for(const width of [1400,390]) {
        await cdp("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:false},s);
        for(const c of checks) {
          const expected=role==="public"?"login":!c.roles.includes(role)?"denied":c.catalog&&!visible?"catalog-off":"allowed";
          await cdp("Page.navigate",{url:"about:blank"},s);
          await until(()=>evaluate(s,'location.href==="about:blank"'),"unloaded role route");
          await cdp("Page.navigate",{url:dashboard+"/dashboard"+c.path},s);
          const actual=async()=>evaluate(s,`(()=>{const path=location.pathname;const text=document.querySelector("main.ant-layout-content")?.innerText??document.body?.innerText??"";const loader=Boolean(document.querySelector(".route-loader"));const sidebar=Boolean(document.querySelector(".dashboard-sidebar"));if(location.origin===${JSON.stringify(site)}&&path.includes("/auth/login"))return "login";if(loader||!sidebar)return "loading";if(text.includes("Forbidden")||text.includes("You do not have access")||text.includes("No access"))return "denied";if(text.includes("Catalog unavailable"))return "catalog-off";if(text.toLowerCase().includes(${JSON.stringify(c.marker.toLowerCase())}))return "allowed";return "loading";})()`);
          await until(async()=>{const got=await actual();return got===expected||(role==="disabled"&&got==="login");},`S76 ${role} ${width} ${c.path} expected ${expected}`);
          check(true,`S76 ${visible?"ON":"OFF"} ${role} ${width}px direct ${c.path}: ${expected}`);
          // The dashboard expands the group containing the active route.
          // Check that exact route after navigation, rather than dispatching
          // multiple submenu clicks while Ant Design is committing state.
          if(await evaluate(s,'location.pathname.includes("/auth/login")')) {
            check(!await evaluate(s,'!!document.querySelector(".dashboard-sidebar")'),"redirect exposes no CMS menu");
            continue;
          }
          if(width===390) {
            await evaluate(s,`document.querySelector('[aria-label="Open dashboard navigation"]')?.click()`);
            await until(()=>evaluate(s,'!!document.querySelector(".ant-drawer-open .dashboard-sidebar")'),"mobile navigation drawer");
          }
          const scope=width===390?".ant-drawer-open .dashboard-sidebar":".ant-layout-sider .dashboard-sidebar";
          const actualMenu=()=>evaluate(s,`(()=>{const root=document.querySelector(${JSON.stringify(scope)});if(!root)return [];return [...root.querySelectorAll("[data-menu-id]")].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden").map(el=>el.getAttribute("data-menu-id")).filter(Boolean);})()`);
          const menuExpected=c.roles.includes(role)&&(!c.catalog||visible);
          if(menuExpected)await until(async()=>{const items=await actualMenu();return items.some(id=>id.endsWith("-"+c.path));},`expected active menu entry ${role} ${c.path}`);
          const items=await actualMenu();
          check(items.some(id=>id.endsWith("-"+c.path))===menuExpected,`S76 ${visible?"ON":"OFF"} ${role} ${width}px menu ${c.path}`);
          check(!items.some(id=>/\/nmd(?:\/|$)/.test(id)),"retired professional routes absent from menu");
          if((role==="reporter"&&c.path==="/news")||(role==="admin"&&c.path==="/settings"))await shot(s,`launch76-${role}-${width}-${visible?"on":"off"}`);
        }
      }
    }catch(error){try{console.log("S76 diagnostic",role,await evaluate(s,'({url:location.href,text:document.querySelector("main.ant-layout-content")?.innerText?.slice(0,1200)??document.body?.innerText?.slice(0,1200)})'));await shot(s,"launch76-failure-"+role)}catch{}throw error;}finally {try{await cdp("Page.close",{},s)}catch{}}
  }
  // Legacy URL routing: reader stays anonymous; retired paths cannot expose
  // the former healthcare profile or privileged CMS content.
  const legacy=await fetch(site+"/nmd-access",{redirect:"manual"});
  const html=await legacy.text();
  check(legacy.status===200&&/noindex/i.test(html)&&html.includes("Professional access has been retired."),"S76 retired public NMD URL shows noindex retirement guidance");
  for(const path of ["/api/v1/admin/nmd-requests","/api/v1/nmd/profile"]) {const res=await request(path,"GET",undefined,ids.tokens.admin);check(res.status===404,`S76 retired API ${path}: 404`);}
}
