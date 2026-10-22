import { CardGridSkeleton } from "../../components/CardGridSkeleton";
import {
  ArrowRightOutlined,
  BookOutlined,
  RightOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Empty,
  Input,
  Pagination,
  Select,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { PremiumContentListItemDto } from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useHcpPremiumContentList } from "../../hooks/premium-contents";
import {
  hcpPremiumContentListQueryFromSearch,
  premiumContentTypeLabel,
  updateSearchParams,
  type HcpPremiumContentSortFilter,
  type HcpPremiumContentTypeFilter,
} from "./hcpPremiumContentListHelpers";

const { Paragraph, Text, Title } = Typography;

const fallbackImages = [
  "https://images.unsplash.com/photo-1576086213369-97a306d36557?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=900&q=80",
  "https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=900&q=80",
];

function contentDate(content: PremiumContentListItemDto) {
  const value = content.publishedAt ?? content.createdAt;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

function durationLabel(content: PremiumContentListItemDto) {
  const minutes = content.durationMinutes ?? content.readingTimeMinutes;
  return minutes ? `${minutes} min` : "HCP";
}

function imageFor(content: PremiumContentListItemDto, index: number) {
  return content.thumbnailUrl ?? fallbackImages[index % fallbackImages.length];
}

function metaItems(content: PremiumContentListItemDto) {
  return [
    premiumContentTypeLabel(content.type),
    content.source ?? "Clinical",
    durationLabel(content),
  ];
}

function FeaturedContent({ content }: { content: PremiumContentListItemDto }) {
  return (
    <Card className="!rounded-xl !border-[#d9e2ea]">
      <div className="grid items-center gap-8 lg:grid-cols-[360px_minmax(0,1fr)]">
        <img
          src={imageFor(content, 0)}
          alt=""
          className="h-[198px] w-full rounded-lg object-cover"
        />
        <div>
          <div className="mb-4 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-[#31557a]">
            <span className="rounded bg-[#fff0ed] px-2 py-1 text-[10px] font-bold uppercase text-[#b82a24]">
              Featured
            </span>
            {metaItems(content).map((item) => (
              <span key={item}>• {item}</span>
            ))}
            <span>• {contentDate(content)}</span>
          </div>
          <Title level={3} className="!mb-3 !text-[#06396b]">
            {content.title}
          </Title>
          <Paragraph className="!mb-5 line-clamp-2 text-slate-500">
            {content.shortDescription ??
              "Verified scientific review designed to support clinical choices and professional growth."}
          </Paragraph>
          <Button type="primary" shape="round" className="!bg-[#b82a24]">
            Learn More <ArrowRightOutlined />
          </Button>
        </div>
      </div>
    </Card>
  );
}

function PremiumContentCard({
  content,
  index,
}: {
  content: PremiumContentListItemDto;
  index: number;
}) {
  return (
    <article className="overflow-hidden rounded-xl border-2 border-[#06396b] bg-white shadow-[0_18px_38px_rgba(21,49,78,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_24px_42px_rgba(21,49,78,0.12)]">
      <div className="relative">
        <img
          src={imageFor(content, index)}
          alt=""
          className="h-[178px] w-full object-cover"
        />
        <span className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white text-[#06396b] shadow-[0_8px_20px_rgba(21,49,78,0.14)]">
          <BookOutlined className="text-[20px]" />
        </span>
      </div>
      <div className="bg-[repeating-linear-gradient(120deg,rgba(6,57,107,0.08)_0,rgba(6,57,107,0.08)_1px,transparent_1px,transparent_9px)] px-5 py-4">
        <Title
          level={4}
          className="!mb-3 !line-clamp-2 !text-[17px] !font-bold !leading-6 !text-[#06396b]"
        >
          {content.title}
        </Title>
        <Paragraph className="!mb-4 line-clamp-3 text-[13px] leading-5 text-[#2f3542]">
          {content.shortDescription ??
            "Structured professional summary curated for verified healthcare professionals."}
        </Paragraph>
        <div className="mb-3 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-semibold text-[#31557a]">
          {metaItems(content).map((item) => (
            <span key={item}>• {item}</span>
          ))}
        </div>
        <Text className="text-[12px] font-semibold text-[#31557a]">
          • {contentDate(content)}
        </Text>
        <div className="mt-4 border-t border-[#d9e2ea] pt-3 text-center">
          <Button type="link" className="!font-bold !text-[#06396b]">
            Learn More <ArrowRightOutlined />
          </Button>
        </div>
      </div>
    </article>
  );
}

export function HcpPremiumContentPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(
    () => hcpPremiumContentListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const contents = useHcpPremiumContentList(query);
  const apiError = contents.error ? toDashboardApiError(contents.error) : null;
  const showSkeleton =
    contents.isFetching && (!contents.data || contents.isPreviousData);
  const rows = contents.data?.data ?? [];
  const total = contents.data?.meta.total ?? 0;
  const therapeuticAreas = contents.data?.filters.therapeuticAreas ?? [];
  const years = contents.data?.filters.years ?? [];
  const typeValue: HcpPremiumContentTypeFilter = query.type ?? "all";
  const sortValue: HcpPremiumContentSortFilter = query.sort ?? "newest";
  const featured = rows[0];

  useEffect(() => {
    setSearchValue(query.q ?? "");
  }, [query.q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const nextSearch = searchValue.trim();
      if ((query.q ?? "") === nextSearch) return;

      setSearchParams(
        updateSearchParams(searchParams, {
          q: nextSearch || undefined,
          page: "1",
        }),
      );
    }, 300);

    return () => window.clearTimeout(handle);
  }, [query.q, searchParams, searchValue, setSearchParams]);

  const setFilter = (updates: Record<string, string | undefined>) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        ...updates,
        page: "1",
      }),
    );
  };

  return (
    <div className="grid gap-6">
      <div>
        <Title level={2} className="!mb-2 !text-[#06396b]">
          Premium content
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Exclusively verified scientific reviews, video modules, and monographs
          designed to aid clinical choices and professional growth.
        </Paragraph>
      </div>

      {showSkeleton ? (
        <div
          role="status"
          aria-label="Loading featured content"
          aria-busy="true"
          className="grid gap-8 rounded-xl border border-slate-200 bg-white p-6 lg:grid-cols-[360px_minmax(0,1fr)]"
        >
          <span className="sr-only">Loading featured content…</span>
          <div
            aria-hidden="true"
            className="h-56 rounded-lg bg-slate-200 motion-safe:animate-pulse"
          />
          <div
            aria-hidden="true"
            className="grid content-center gap-4 motion-safe:animate-pulse"
          >
            <div className="h-7 w-3/4 rounded bg-slate-200" />
            <div className="h-4 rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
            <div className="h-10 w-32 rounded bg-slate-200" />
          </div>
        </div>
      ) : featured ? (
        <FeaturedContent content={featured} />
      ) : null}

      <Card className="!rounded-xl !border-[#d9e2ea]">
        <div className="grid gap-3 lg:grid-cols-[minmax(260px,1fr)_190px_120px_120px_120px]">
          <Input
            allowClear
            prefix={<SearchOutlined className="text-[22px] text-slate-400" />}
            placeholder="Search article title, keyword, product name"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
          />
          <Select
            value={query.therapeuticArea ?? "all"}
            options={[
              { value: "all", label: "All therapeutic areas" },
              ...therapeuticAreas.map((area) => ({
                value: area,
                label: area,
              })),
            ]}
            onChange={(value) =>
              setFilter({
                therapeuticArea: value === "all" ? undefined : value,
              })
            }
          />
          <Select
            value={typeValue}
            options={[
              { value: "all", label: "All types" },
              { value: "ARTICLE", label: premiumContentTypeLabel("ARTICLE") },
              { value: "VIDEO", label: premiumContentTypeLabel("VIDEO") },
            ]}
            onChange={(value) =>
              setFilter({ type: value === "all" ? undefined : value })
            }
          />
          <Select
            value={sortValue}
            options={[
              { value: "newest", label: "Newest" },
              { value: "oldest", label: "Oldest" },
              { value: "title", label: "Title A-Z" },
            ]}
            onChange={(value) => setFilter({ sort: value })}
          />
          <Select
            value={query.year ? String(query.year) : "all"}
            options={[
              { value: "all", label: "All Year" },
              ...years.map((year) => ({
                value: String(year),
                label: String(year),
              })),
            ]}
            onChange={(value) =>
              setFilter({ year: value === "all" ? undefined : value })
            }
          />
        </div>
      </Card>

      {apiError ? (
        <Alert
          type="error"
          showIcon
          message={apiError.message}
          action={
            <Button size="small" onClick={() => void contents.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {showSkeleton ? (
        <CardGridSkeleton count={query.pageSize} variant="premium" />
      ) : rows.length > 0 ? (
        <div className="grid gap-7 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((content, index) => (
            <PremiumContentCard
              key={content.id}
              content={content}
              index={index}
            />
          ))}
        </div>
      ) : (
        <Card className="!rounded-xl !border-[#d9e2ea]">
          <Empty description="No premium content matches the current filters." />
        </Card>
      )}

      <div className="flex justify-center">
        <Pagination
          current={query.page}
          pageSize={query.pageSize}
          total={total}
          showSizeChanger={false}
          itemRender={(_page, type, originalElement) => {
            if (type === "next") return <RightOutlined />;
            return originalElement;
          }}
          onChange={(page) => {
            setSearchParams(
              updateSearchParams(searchParams, { page: String(page) }),
            );
          }}
        />
      </div>
    </div>
  );
}
