// Rehearse only with a disposable local database whose 39-migration prefix
// was deployed from this consolidated history, never an old/live ledger.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";

const url = new URL(process.env.DIRECT_URL);
assert.equal(url.hostname, "127.0.0.1");
assert.match(url.pathname, /^\/catalog57_[a-z0-9_]+$/);
assert.equal(process.env.CATALOG57_TEST_DATABASE, "1");
const snapshotFile = process.env.CATALOG57_SNAPSHOT;
assert.ok(snapshotFile);
const inventorySql = await readFile(new URL("../scripts/catalog-eligibility-inventory.sql", import.meta.url), "utf8");
const client = new Client({connectionString:url.href});
await client.connect();
async function snapshot() {
  return (await client.query(`SELECT jsonb_build_object(
    'products',(SELECT jsonb_agg(to_jsonb(p) - 'description' - 'catalog_eligible' ORDER BY id) FROM public.products p),
    'categories',(SELECT jsonb_agg(to_jsonb(c) ORDER BY id) FROM public.product_categories c),
    'forms',(SELECT jsonb_agg(to_jsonb(f) ORDER BY id) FROM public.dosage_forms f),
    'images',(SELECT jsonb_agg(to_jsonb(i) ORDER BY id) FROM public.product_images i),
    'warnings',(SELECT jsonb_agg(to_jsonb(w) ORDER BY id) FROM public.product_warnings w)) snapshot`)).rows[0].snapshot;
}
async function inventory() {
  await client.query("BEGIN TRANSACTION READ ONLY");
  try {return (await client.query(inventorySql)).rows[0].inventory;}
  finally {await client.query("COMMIT");}
}
try {
  const mode=process.argv[2];
  if (mode==="prepare") {
    assert.equal((await client.query("SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='catalog_eligible'")).rowCount,0);
    await client.query(`INSERT INTO public.product_categories(id,name,status) VALUES (5701,'Synthetic clinical',true),(5702,'Synthetic general',true),(5703,'Synthetic disabled category',false);
      INSERT INTO public.dosage_forms(id,name) VALUES ('57000000-0000-4000-8000-000000000001','Synthetic tablet');
      INSERT INTO public.products(id,category_id,name,type,is_active,publication_status,published_at,deleted_at,indication,composition,package,flavour,atc_classification,dosage_form_id,dosages,created_at,updated_at)
      VALUES
      (5701,5701,'Synthetic clinical published','internal',true,'PUBLISHED','2026-01-03',NULL,'RAW indication <b>1</b>','RAW composition','RAW pack','RAW flavour','RAW ATC','57000000-0000-4000-8000-000000000001','[{"id":"57000000-0000-4000-8000-000000000002","label_title":"RAW label","description":"RAW dosage"}]','2026-01-01','2026-01-02'),
      (5702,5702,'Synthetic general published','internal',true,'PUBLISHED','2026-01-04',NULL,NULL,NULL,NULL,NULL,NULL,NULL,'[]','2026-01-01','2026-01-02'),
      (5703,5703,'Synthetic disabled product','external',false,'PUBLISHED','2026-01-05',NULL,'RAW inactive',NULL,NULL,NULL,NULL,NULL,'[]','2026-01-01','2026-01-02'),
      (5704,5702,'Synthetic general draft','external',true,'DRAFT',NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'[]','2026-01-01','2026-01-02'),
      (5705,5701,'Synthetic deleted product','internal',true,'PUBLISHED','2026-01-06','2026-01-07','RAW deleted',NULL,NULL,NULL,NULL,NULL,'[]','2026-01-01','2026-01-02');
      INSERT INTO public.product_images(id,product_id,image_url,public_id,is_primary,sort_order) VALUES
      (5751,5701,'https://example.test/clinical.png','fixture-clinical',true,0),(5752,5702,'https://example.test/general.png','fixture-general',true,0);
      INSERT INTO public.product_warnings(id,product_id,label_title,status,description,sort_order) VALUES (5761,5701,'RAW warning','CONSULT_DOCTOR','RAW warning body',0)`);
    const before=await snapshot(), counts=await inventory();
    assert.deepEqual(await inventory(),counts);
    assert.deepEqual(await snapshot(),before);
    assert.equal(counts.products,5); assert.equal(counts.eligible,0); assert.equal(counts.publicly_eligible,0);
    assert.equal(counts.category_assignments,5);assert.equal(counts.dosage_form_assignments,1);
    assert.equal(counts.image_references,2);assert.equal(counts.warning_references,1);assert.equal(counts.legacy_clinical_fields,3);
    await writeFile(snapshotFile,JSON.stringify({before,counts}),{mode:0o600,flag:"wx"});
    console.log("PASS synthetic prior-prefix inventory (read-only twice)",JSON.stringify(counts));
  } else if (mode==="verify") {
    const {before,counts}=JSON.parse(await readFile(snapshotFile,"utf8"));
    assert.deepEqual(await snapshot(),before);
    assert.deepEqual(await inventory(),counts);
    assert.deepEqual(await inventory(),counts);
    const flags=(await client.query("SELECT description,catalog_eligible FROM public.products ORDER BY id")).rows;
    assert.deepEqual(flags,Array(5).fill({description:null,catalog_eligible:false}));
    const ledger=(await client.query("SELECT count(*)::int n FROM public._prisma_migrations WHERE migration_name='20261231120000_general_catalog_eligibility' AND finished_at IS NOT NULL AND rolled_back_at IS NULL")).rows[0].n;
    assert.equal(ledger,1);
    console.log("PASS migration preserved every prior product/category/form/image/warning row and timestamp, all 5 ineligible with no invented description; inventory identical");
    console.log("PASS exactly one migration ledger entry and repeatable no-write inventory");
  } else throw Error("prepare or verify required");
} finally {await client.end();}
