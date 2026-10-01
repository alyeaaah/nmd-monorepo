import type { Metadata } from "next";
import { LeftOutlined, RightOutlined, SearchOutlined } from "@ant-design/icons";
import { NewsCard } from "@repo/ui/news-card";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { newsHref, newsList } from "@/data/news";

export const metadata: Metadata = {
  title: "News & Insights | Dexa Nigeria",
  description:
    "Verified corporate announcements, product information, and health updates from Dexa in Nigeria."
};

const filters = ["All", "Clinical Science", "Community Impact", "Healthcare Delivery"];

export default function NewsPage() {
  return (
    <div className="overflow-hidden bg-[#f4f8fb]">
      <section className="bg-[#061f35] text-white">
        <LayoutWrapper className="py-[70px] pb-[76px]">
          <div className="max-w-[50%] max-md:w-full flex flex-col gap-3">
            <p className="inline-flex items-center gap-3 text-white/75 text-manrope font-semibold text-sm tracking-[2.3px] uppercase before:block before:h-px before:w-10 before:bg-[#19a9c7]">
              News & Insight
            </p>
            <h1 className="font-manrope font-semibold text-[46.4px] leading-tight text-white">
              News, health information, and corporate updates.
            </h1>
            <p className="text-body-md font-manrope text-white/75">
              A record of verified corporate announcements, product and health information
              from Dexa in Nigeria, published as it is reviewed and approved.
            </p>
          </div>
        </LayoutWrapper>
      </section>

      <section>
        <LayoutWrapper className="py-[74px] pb-[94px]">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-5 border-b border-[#15314e17] pb-5">
            <label className="relative block w-[260px] max-w-full">
              <SearchOutlined className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8b9bb0]" />
              <input
                className="h-11 w-full rounded-full border border-[#dbe5ee] bg-white pl-11 pr-4 text-[12px] font-semibold text-[#15314e] outline-none placeholder:text-[#9ba8b7]"
                placeholder="Search news & insight"
                type="search"
              />
            </label>
            <div className="flex flex-wrap gap-3">
              {filters.map((filter, index) => (
                <button
                  className={`min-h-10 rounded-full border px-4 text-[13px] font-inter font-semibold uppercase ${index === 0
                    ? "border-[#061f35] bg-[#061f35] text-white"
                    : "border-[#d9e2ea] bg-white text-[#64748B]"
                    }`}
                  key={filter}
                  type="button"
                >
                  {filter}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 max-[1080px]:grid-cols-2 max-[720px]:grid-cols-1">
            {newsList.map((article) => (
              <NewsCard
                date={article.date}
                excerpt={article.excerpt}
                href={newsHref(article)}
                key={article.slug}
                tag={article.tag}
                title={article.title}
              />
            ))}
          </div>

          <div className="mt-8 flex justify-center">
            <div className="inline-flex items-center gap-2 rounded-lg border border-[#dbe5ee] bg-white p-1">
              <button className="grid h-8 w-8 place-items-center rounded-md text-[#8b9bb0]" type="button">
                <LeftOutlined />
              </button>
              {[1, 2, 3, 4].map((page) => (
                <button
                  className={`grid h-8 w-8 place-items-center rounded-md text-[12px] font-black ${page === 1 ? "bg-[#c8322b] text-white" : "text-[#8b9bb0]"
                    }`}
                  key={page}
                  type="button"
                >
                  {page}
                </button>
              ))}
              <button className="grid h-8 w-8 place-items-center rounded-md text-[#8b9bb0]" type="button">
                <RightOutlined />
              </button>
            </div>
          </div>
        </LayoutWrapper>
      </section>

      <SiteFooter />
    </div>
  );
}
