/** Post-migration release smoke: direct ledger/ACL audit plus actual restricted runtime roundtrip.
 * Never print connection strings, query data, or runtime exceptions that may contain credentials.
 */
import "dotenv/config";
import { Client } from "pg";
import { randomUUID } from "node:crypto";

function requireCheck(condition:unknown,message:string):asserts condition {
  if(!condition)throw new Error(message);
}
const requiredRuntimeTables=["users","roles","permissions","user_profiles","user_roles","role_permissions","news","news_categories","product_categories","products","product_images","product_warnings","dosage_forms","contact-submissions","authz_state","news_revisions","news_review_decisions","news_scheduled_releases","news_breaking_placement","news_author_profiles","news_topics","news_revision_topics","news_public_search","news_publication_events","homepage_lead","media_assets","media_registry_state","news_media_references","catalog_settings","public_account_decisions","contact_deliveries","contact_delivery_attempts","contact_delivery_resolutions","publication_attempts","news_ai_generations","news_ai_revision_sources"];

async function main(){
  const directUrl=process.env.DIRECT_URL, runtimeUrl=process.env.DATABASE_URL, role=process.env.DB_RUNTIME_ROLE;
  requireCheck(directUrl&&runtimeUrl&&directUrl!==runtimeUrl&&role,"Separate DIRECT_URL, DATABASE_URL and DB_RUNTIME_ROLE required.");
  const direct=new Client({connectionString:directUrl}), runtime=new Client({connectionString:runtimeUrl});
  try {
    await direct.connect();await runtime.connect();
    const {rows:[identity]}=await runtime.query<{name:string;database:string;server:string;superuser:boolean;bypass:boolean}>(`
      SELECT current_user name,current_database() database,coalesce(inet_server_addr()::text,'local') server,
      r.rolsuper superuser,r.rolbypassrls bypass FROM pg_roles r WHERE r.rolname=current_user`);
    const {rows:[owner]}=await direct.query<{name:string;database:string;server:string}>(`SELECT current_user name,current_database() database,coalesce(inet_server_addr()::text,'local') server`);
    requireCheck(identity?.name===role && identity.name!==owner.name && !identity.superuser && !identity.bypass,"Runtime identity is not the distinct configured non-bypass login.");
    requireCheck(identity.database===owner.database&&identity.server===owner.server,"Runtime and migration connections disagree on target database.");
    const [dbDirect,dbRuntime]=await Promise.all([direct.query("SELECT oid FROM pg_database WHERE datname=current_database()"),runtime.query("SELECT oid FROM pg_database WHERE datname=current_database()")]);
    requireCheck(dbDirect.rows[0]?.oid===dbRuntime.rows[0]?.oid,"Database identity differs between connections.");
    const settings=await direct.query("SELECT coalesce(nullif(current_setting('dx.runtime_role',true),''),'app_role') AS role");
    requireCheck(settings.rows[0]?.role===role,"Migration session runtime role is not configured for this target.");
    if(process.argv.includes("--before-migration")){
      console.log("Pre-migration runtime identity and target guard passed.");
      return;
    }
    // Compare database OIDs via a shared known relation to catch cross-cluster or alias mismatch.
    const [di,ri]=await Promise.all([direct.query("SELECT 'public.products'::regclass::oid AS oid"),runtime.query("SELECT 'public.products'::regclass::oid AS oid")]);
    requireCheck(di.rows[0].oid===ri.rows[0].oid,"Runtime and direct schema identity mismatch.");
    const ledger=await direct.query("SELECT count(*)::int AS n FROM public._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL");
    requireCheck(ledger.rows[0]?.n>0,"No successful migration ledger entries.");
    console.log("Migration ledger present; exact checksums/inventory enforced by required preflight.");
    const {rows:tables}=await direct.query<{name:string;rls:boolean;owns:boolean;runtimeRead:boolean}>(`
      SELECT c.relname AS name,c.relrowsecurity AS rls,pg_has_role($1,c.relowner,'MEMBER') AS owns,
        has_table_privilege($1,c.oid,'SELECT') AS "runtimeRead"
      FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p') ORDER BY c.relname`,[role]);
    const missing=requiredRuntimeTables.filter(table=>!tables.some(r=>r.name===table&&r.runtimeRead));
    requireCheck(!missing.length,"Missing application table or runtime read grant: "+missing.join(", "));
    requireCheck(tables.every(t=>t.rls&&!t.owns),"RLS disabled or runtime inherits ownership: "+tables.filter(t=>!t.rls||t.owns).map(t=>t.name).join(", "));
    const ledgerRow=tables.find(t=>t.name==="_prisma_migrations");
    requireCheck(ledgerRow&&!ledgerRow.runtimeRead,"Runtime must not read the migration ledger.");
    const api=await direct.query<{role:string;name:string}>(`
      SELECT r.rolname role, c.relname name FROM pg_roles r CROSS JOIN pg_class c
      WHERE r.rolname IN ('anon','authenticated') AND c.relnamespace='public'::regnamespace
        AND c.relkind IN ('r','p','v','m','f')
        AND (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
          OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES'))`);
    requireCheck(!api.rows.length,"Data API roles retain access to: "+api.rows.map(r=>r.role+":"+r.name).join(", "));
    console.log("Runtime is non-bypass, all app tables RLS-enabled, public Data API roles denied.");
    // Preserve narrow, migration-owned domain ACLs, including column-only updates.
    const immutable = ["public_account_decisions","contact_delivery_resolutions","news_ai_revision_sources","news_review_decisions","news_publication_events"];
    for (const name of immutable) {
      const {rows:[acl]}=await direct.query("SELECT has_table_privilege($1,$2,'INSERT') AS ins, has_any_column_privilege($1,$2,'UPDATE') AS upd, has_table_privilege($1,$2,'DELETE,TRUNCATE') AS destructive",[role,"public."+name]);
      requireCheck(acl.ins&&!acl.upd&&!acl.destructive,"Append-only ACL mismatch: "+name);
    }
    for (const name of ["contact_deliveries","contact_delivery_attempts","news_ai_generations"]) {
      const {rows:[acl]}=await direct.query("SELECT has_table_privilege($1,$2,'INSERT') AS ins, has_table_privilege($1,$2,'UPDATE') AS upd, has_table_privilege($1,$2,'DELETE,TRUNCATE') AS destructive",[role,"public."+name]);
      requireCheck(acl.ins&&acl.upd&&!acl.destructive,"Lifecycle ACL mismatch: "+name);
    }
    const {rows:metricColumns}=await direct.query<{name:string}>(`
      SELECT attname AS name FROM pg_attribute WHERE attrelid='public.publication_attempts'::regclass
      AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,'UPDATE')
      ORDER BY attname`,[role]);
    requireCheck(metricColumns.map(row=>row.name).join(",")==="cache_outcome,completed_at,http_status,outcome","Publication attempt update columns are not exact.");
    const {rows:[metricAcl]}=await direct.query("SELECT has_table_privilege($1,'public.publication_attempts','INSERT') AS ins, has_table_privilege($1,'public.publication_attempts','UPDATE,DELETE,TRUNCATE') AS broad",[role]);
    requireCheck(metricAcl.ins&&!metricAcl.broad,"Publication attempt table ACL too broad or missing.");
    const {rows:scheduleCols}=await direct.query<{name:string}>(`
      SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_scheduled_releases'::regclass
      AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,'UPDATE') ORDER BY attname`,[role]);
    requireCheck(scheduleCols.map(row=>row.name).join(",")==="attempts,cancelled_by,finished_at,last_attempt_at,result_code,state","Schedule lifecycle update grants are not exact.");
    const {rows:[scheduleAcl]}=await direct.query("SELECT has_table_privilege($1,'public.news_scheduled_releases','INSERT') AS ins, has_table_privilege($1,'public.news_scheduled_releases','UPDATE,DELETE,TRUNCATE') AS broad",[role]);
    requireCheck(scheduleAcl.ins&&!scheduleAcl.broad,"Schedule runtime grants too broad or missing.");
    const {rows:breakingCols}=await direct.query<{name:string}>(`
      SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_breaking_placement'::regclass
      AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,'UPDATE') ORDER BY attname`,[role]);
    requireCheck(breakingCols.map(row=>row.name).join(",")==="expires_at,label,news_id,starts_at,updated_at,version","Breaking placement update grants are not exact.");
    const {rows:[breakingAcl]}=await direct.query("SELECT has_table_privilege($1,'public.news_breaking_placement','SELECT') AS sel, has_table_privilege($1,'public.news_breaking_placement','INSERT,UPDATE,DELETE,TRUNCATE') AS broad",[role]);
    requireCheck(breakingAcl.sel&&!breakingAcl.broad,"Breaking placement runtime grants too broad or missing.");
    const {rows:authorUpdates}=await direct.query<{name:string}>(`
      SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_author_profiles'::regclass
      AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,'UPDATE') ORDER BY attname`,[role]);
    requireCheck(authorUpdates.map(row=>row.name).join(",")==="bio,display_name,is_public,photo_url,updated_at,version","Author profile update grants are not exact.");
    const {rows:authorInserts}=await direct.query<{name:string}>(`
      SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_author_profiles'::regclass
      AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,'INSERT') ORDER BY attname`,[role]);
    requireCheck(authorInserts.map(row=>row.name).join(",")==="bio,display_name,is_public,photo_url,slug","Author profile insert grants are not exact.");
    const {rows:[authorAcl]}=await direct.query("SELECT has_table_privilege($1,'public.news_author_profiles','SELECT') AS sel,has_table_privilege($1,'public.news_author_profiles','INSERT,UPDATE,DELETE,TRUNCATE') AS broad",[role]);
    requireCheck(authorAcl.sel&&!authorAcl.broad,"Author profile ACL too broad or missing.");
    console.log("Append-only, lifecycle and column-level publication grants passed.");
    const {rows:[topicAcl]}=await direct.query("SELECT has_table_privilege($1,'public.news_topics','SELECT') AS topic_select,has_table_privilege($1,'public.news_topics','INSERT,UPDATE,DELETE,TRUNCATE') AS topic_broad,has_table_privilege($1,'public.news_revision_topics','SELECT') AS assignment_select,has_table_privilege($1,'public.news_revision_topics','INSERT') AS assignment_insert,has_table_privilege($1,'public.news_revision_topics','UPDATE,DELETE,TRUNCATE') AS assignment_broad",[role]);
    requireCheck(topicAcl.topic_select&&!topicAcl.topic_broad&&topicAcl.assignment_select&&topicAcl.assignment_insert&&!topicAcl.assignment_broad,"Topic ACLs missing or too broad.");
    for(const [permission,expectedColumns] of [["INSERT","is_active,name,normalized_name,slug"],["UPDATE","is_active,name,normalized_name,updated_at,version"]] as const){
      const {rows:cols}=await direct.query<{name:string}>(`SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_topics'::regclass AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,$2) ORDER BY attname`,[role,permission]);
      requireCheck(cols.map(row=>row.name).join(",")===expectedColumns,"Topic definition column grants are not exact.");
    }
    const {rows:[searchAcl]}=await direct.query("SELECT has_table_privilege($1,'public.news_public_search','SELECT') AS sel,has_table_privilege($1,'public.news_public_search','DELETE') AS del,has_table_privilege($1,'public.news_public_search','INSERT,UPDATE,TRUNCATE') AS broad",[role]);
    requireCheck(searchAcl.sel&&searchAcl.del&&!searchAcl.broad,"Search projection ACLs missing or too broad.");
    for(const [permission,expectedColumns] of [["INSERT","document,news_id,version"],["UPDATE","document,version"]] as const){
      const {rows:cols}=await direct.query<{name:string}>(`SELECT attname AS name FROM pg_attribute WHERE attrelid='public.news_public_search'::regclass AND attnum>0 AND NOT attisdropped AND has_column_privilege($1,attrelid,attnum,$2) ORDER BY attname`,[role,permission]);
      requireCheck(cols.map(row=>row.name).join(",")===expectedColumns,"Search projection column grants not exact.");
    }
    const {rows:[searchMismatch]}=await direct.query(`WITH eligible AS (
      SELECT n.id,r.version FROM public.news n JOIN public.news_revisions r ON r.news_id=n.id AND r.version=n.live_revision_version
      WHERE n.deleted_at IS NULL AND n.publication_status='PUBLISHED' AND r.status='APPROVED'
    ) SELECT count(*)::int AS count FROM eligible e FULL JOIN public.news_public_search s
      ON s.news_id=e.id AND s.version=e.version WHERE e.id IS NULL OR s.news_id IS NULL`);
    requireCheck(searchMismatch.count===0,"Search projection does not match current approved versions.");
    const tag="__release_smoke_"+randomUUID().slice(0,16);
    // Real runtime, no commit. Verify both connection identity and that the API role can write/read.
    await runtime.query("BEGIN");
    try{
      const inserted=await runtime.query("INSERT INTO public.product_categories(name) VALUES ($1) RETURNING id,name",[tag]);
      requireCheck(inserted.rows[0]?.name===tag,"Runtime transaction write failed.");
      const catalog=await runtime.query("SELECT show_products FROM public.catalog_settings WHERE id=1");
      requireCheck(catalog.rows.length===1,"Runtime cannot read catalog settings.");
      const read=await runtime.query("SELECT name FROM public.product_categories WHERE id=$1",[inserted.rows[0].id]);
      requireCheck(read.rows[0]?.name===tag,"Runtime transaction roundtrip mismatch.");
    }finally{await runtime.query("ROLLBACK");}
    const residual=await direct.query("SELECT count(*)::int AS n FROM public.product_categories WHERE name=$1",[tag]);
    requireCheck(residual.rows[0].n===0,"Smoke transaction left a residual row.");
    const fk=await direct.query("SELECT confdeltype FROM pg_constraint WHERE conname='fk_products_category' AND conrelid='public.products'::regclass AND confrelid='public.product_categories'::regclass");
    requireCheck(fk.rows.length===1&&fk.rows[0].confdeltype==="n","Product category FK must be ON DELETE SET NULL.");
    console.log("Restricted runtime roundtrip and rollback passed; foreign key verified; SMOKE PASS");
  }finally{await Promise.allSettled([runtime.end(),direct.end()]);}
}
main().catch(error=>{const msg=error instanceof Error && !("code" in error) ? error.message : "Database smoke query/connectivity failed (details withheld).";console.error("SMOKE FAIL: "+msg);process.exitCode=1;});
