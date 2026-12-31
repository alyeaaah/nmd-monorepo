import { prisma } from "../src/config/prisma";
import { inventoryRevisionMedia } from "../src/modules/v1/media/media-registry.service";

/** The default is READ ONLY. --apply requires an operator decision and
 * adds exact placement rows/markers, never changes editorial content or
 * touches cloud storage. Inventory contains private historical image URLs. */
async function main() {
  const args=process.argv.slice(2);
  if(args.length>1||(args.length===1&&args[0]!=="--apply"))throw Error("Usage: media:inventory [--apply]");
  const apply=args[0]==="--apply";
  let cursor:{newsId:bigint;version:number}|undefined, revisions=0,references=0,unresolved=0;
  for(;;){
    const rows=await prisma.newsRevision.findMany({
      where:cursor?{OR:[{newsId:{gt:cursor.newsId}},{newsId:cursor.newsId,version:{gt:cursor.version}}]}:{},
      orderBy:[{newsId:"asc"},{version:"asc"}],take:100,
    });
    if(!rows.length)break;
    for(const row of rows) {
      const inventory=await inventoryRevisionMedia(row,apply);
      revisions++;references+=inventory.length;unresolved+=inventory.filter(p=>p.assetId===null).length;
      for(const item of inventory) console.log(JSON.stringify(item));
    }
    const last=rows[rows.length-1];cursor={newsId:last.newsId,version:last.version};
  }
  console.log(JSON.stringify({mode:apply?"apply":"dry-run",revisions,references,unresolved}));
}
main().catch(err=>{console.error(err instanceof Error?err.message:"Inventory failed");process.exitCode=1;}).finally(()=>prisma.$disconnect());
