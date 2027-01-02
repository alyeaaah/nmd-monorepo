import type { Metadata } from "next";
import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
export const metadata: Metadata = {title:"Artikel atau halaman tidak tersedia | NMDC Feed",robots:{index:false}};
export default function PublicNotFoundPage() {
  return <><LayoutWrapper className="py-12"><h1 className="sr-only">Artikel tidak tersedia</h1><ReaderEmptyState kind="missing" title="Artikel tidak tersedia" description="Artikel mungkin belum terbit atau ditarik, atau halaman tidak ditemukan." action={{href:"/",label:"Kembali ke beranda"}}/></LayoutWrapper><SiteFooter/></>;
}
