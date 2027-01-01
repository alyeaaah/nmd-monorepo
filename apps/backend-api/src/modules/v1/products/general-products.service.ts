import { assertCatalogWritable } from "../catalog-settings/catalog-availability";
import { Prisma } from "../../../generated/prisma/client";
import { runInTransaction } from "../../../config/transaction";
import type {
  CreateGeneralProductRequest, GeneralProductImage, UpdateGeneralProductRequest,
  PublishGeneralProductRequest,
} from "@repo/shared-schema";
import { ProductServiceError, type ProductModel } from "./products.service";
import { sanitizeGeneralDescription, meaningfulGeneralDescription } from "./general-product-description";
import { isSafeProductImageUrl, verifyProductImageReceipt } from "../media/product-image-receipt";
import { lockCategoryForUpdate, parseCatalogId } from "../product-categories/product-categories.service";

type Tx = Prisma.TransactionClient;
const include = {category:true,dosageForm:true,images:true,warnings:true} satisfies Prisma.ProductInclude;
type Request = CreateGeneralProductRequest | UpdateGeneralProductRequest | PublishGeneralProductRequest;
type ValidImage = {id?:bigint;imageUrl:string;publicId:string;isPrimary:boolean;sortOrder:number};
type Candidate = {name:string;categoryId:bigint|null;description:string|null;isActive:boolean;publicationStatus:"DRAFT"|"PUBLISHED";images:ValidImage[]};

function invalid(message:string):never {throw new ProductServiceError(400,message);}
async function lockedGeneral(tx:Tx,id:string,expected:string) {
  const key=parseCatalogId(id);
  await tx.$queryRaw`SELECT id FROM public.products WHERE id=${key} AND deleted_at IS NULL FOR UPDATE`;
  const product=await tx.product.findFirst({where:{id:key,deletedAt:null},include});
  if(!product)throw new ProductServiceError(404,"Product not found");
  if(!product.catalogEligible)throw new ProductServiceError(409,"Legacy product cannot be reclassified through the general product route.");
  if(product.updatedAt.getTime()!==Date.parse(expected))throw new ProductServiceError(409,"Product was modified by another user; reload and retry");
  return product;
}

function validatedImages(input: GeneralProductImage[] | undefined, persisted: ProductModel["images"], actorId:string):ValidImage[]{
  const source = input ?? persisted.map(row=>({imageUrl:row.imageUrl??"",publicId:row.publicId??"",isPrimary:row.isPrimary,sortOrder:row.sortOrder}));
  const seenIds=new Set<string>(),seenUrls=new Set<string>();
  const images=source.map((item,index)=>{
    if(!isSafeProductImageUrl(item.imageUrl)||!item.publicId||item.publicId.length>255) invalid("Each image needs a safe HTTPS URL and finalized product upload identity.");
    if(seenIds.has(item.publicId)||seenUrls.has(item.imageUrl)) invalid("Duplicate product image.");
    seenIds.add(item.publicId);seenUrls.add(item.imageUrl);
    if(item.sortOrder!==undefined&&input!==undefined&&item.sortOrder!==index) invalid("Image sort order must match array order.");
    const existing=persisted.find(row=>row.publicId===item.publicId&&row.imageUrl===item.imageUrl);
    if(!existing&&!verifyProductImageReceipt("receipt" in item ? item.receipt : undefined,actorId,item.publicId,item.imageUrl)){
      invalid("New product image must be finalized by the current actor.");
    }
    return {id:existing?.id,imageUrl:item.imageUrl,publicId:item.publicId,isPrimary:item.isPrimary??false,sortOrder:index};
  });
  if(images.length>5||images.filter(i=>i.isPrimary).length>1) invalid("Use at most five images and one primary image.");
  return images;
}

/** Single resulting-record check for create, partial edit and explicit publish.
 * Use persisted values for omitted fields while holding the row lock. A draft
 * may be incomplete; an active published product may never become incomplete.
 * Deactivation is always a safe escape hatch even when its old category was
 * disabled separately. */
async function resultingRecord(tx:Tx,input:Request,current:ProductModel|null,actorId:string,publish:boolean):Promise<Candidate> {
  const categoryId=input.categoryId===undefined ? current?.categoryId??null : input.categoryId===null?null:parseCatalogId(input.categoryId);
  const description=sanitizeGeneralDescription(input.description===undefined?current?.description:input.description);
  const candidate:Candidate={
    name:input.name??current?.name??"",
    categoryId,description,
    isActive:input.isActive??current?.isActive??true,
    publicationStatus:publish?"PUBLISHED":current?.publicationStatus??"DRAFT",
    images:validatedImages(input.images,current?.images.slice().sort((a,b)=>a.sortOrder-b.sortOrder)??[],actorId),
  };
  if(!candidate.name.trim()||candidate.name.length>255)invalid("Product name is required.");
  if(candidate.description!==null&&candidate.description.length>20000)invalid("Description is too long after sanitization.");
  if(categoryId!==null){
    const category=await lockCategoryForUpdate(tx,categoryId.toString());
    const safeDeactivate=input.isActive===false&&input.categoryId===undefined&&!publish;
    if((!category||!category.status)&&!safeDeactivate)invalid("Choose an active product category.");
  }
  if(publish&&!candidate.isActive)invalid("Activate the product before publishing.");
  if(candidate.publicationStatus==="PUBLISHED"&&candidate.isActive){
    if(categoryId===null)invalid("An active category is required to publish.");
    if(!meaningfulGeneralDescription(description))invalid("A meaningful general description is required to publish.");
    if(candidate.images.length===0)invalid("At least one finalized product image is required to publish.");
  }
  return candidate;
}

async function syncImages(tx:Tx,productId:bigint,images:ValidImage[]){
  const retained=images.flatMap(i=>i.id===undefined?[]:[i.id]);
  await tx.productImage.deleteMany({where:{productId,...(retained.length?{id:{notIn:retained}}:{})}});
  for(const image of images){
    const {id,...fields}=image;
    if(id!==undefined) await tx.productImage.update({where:{id},data:fields});
    else await tx.productImage.create({data:{productId,...fields}});
  }
}

async function edit(id:string,input:UpdateGeneralProductRequest|PublishGeneralProductRequest,actorId:string,publish:boolean){
  return runInTransaction(async tx=>{
    await assertCatalogWritable(tx);
    const current=await lockedGeneral(tx,id,input.expectedUpdatedAt);
    const candidate=await resultingRecord(tx,input,current,actorId,publish);
    const now=new Date(Math.max(Date.now(),current.updatedAt.getTime()+1));
    const {images,...fields}=candidate;
    await tx.product.update({where:{id:current.id},data:{
      ...fields,
      publishedAt:publish?current.publishedAt??now:current.publishedAt,
      updatedAt:now,
    }});
    if(input.images!==undefined)await syncImages(tx,current.id,images);
    return tx.product.findUniqueOrThrow({where:{id:current.id},include});
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
}

export const generalProductsService={
  create(input:CreateGeneralProductRequest,actorId:string){
    return runInTransaction(async tx=>{
    await assertCatalogWritable(tx);
      const {images,...fields}=await resultingRecord(tx,input,null,actorId,false);
      const row=await tx.product.create({data:{...fields,type:"internal",catalogEligible:true}});
      await syncImages(tx,row.id,images);
      return tx.product.findUniqueOrThrow({where:{id:row.id},include});
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  },
  update(id:string,input:UpdateGeneralProductRequest,actorId:string){return edit(id,input,actorId,false);},
  publish(id:string,input:PublishGeneralProductRequest,actorId:string){return edit(id,input,actorId,true);},
};
