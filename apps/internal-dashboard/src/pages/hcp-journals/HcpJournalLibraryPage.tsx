import {
  ContentBookmarksProvider,
  ContentBookmarkButton,
} from "../../components/content/ContentBookmarks";
import { Button } from "@repo/ui";
import { CardGridSkeleton } from "../../components/CardGridSkeleton";
import { RightOutlined, SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  Card,
  Empty,
  Input,
  Pagination,
  Select,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { HcpJournalListItemDto } from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useJournalCategoryOptions } from "../../hooks/journal-categories";
import { useHcpJournalList } from "../../hooks/hcp-journals";
import {
  accessTypeLabel,
  hcpJournalListQueryFromSearch,
  updateSearchParams,
  type HcpJournalAccessFilter,
  type HcpJournalSortFilter,
} from "./hcpJournalListHelpers";

const { Paragraph, Text, Title } = Typography;

function categoryLabel(journal: HcpJournalListItemDto) {
  return journal.category?.name ?? "Clinical";
}

function JournalCard({
  journal,
  searchParams,
}: {
  journal: HcpJournalListItemDto;
  searchParams: URLSearchParams;
}) {
  const detailPath = `/hcp/journals/${journal.id}`;
  const queryString = searchParams.toString();

  return (
    <article className="group relative min-h-[242px] overflow-hidden rounded-xl border border-brand-500 bg-white shadow-[0_18px_38px_rgba(121,24,20,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_24px_42px_rgba(121,24,20,0.12)]">
      <div className="absolute inset-x-0 top-0 h-[82px] bg-[repeating-linear-gradient(110deg,rgba(184,42,36,0.09)_0,rgba(184,42,36,0.09)_1px,transparent_1px,transparent_10px)]" />
      <div className="relative grid h-full content-start gap-3 px-6 py-6">
        <div className="flex items-start justify-between gap-4">
          <span className="max-w-[210px] truncate rounded-full border border-brand-500 bg-white px-4 py-1 !text-overline font-bold uppercase text-brand-500">
            {categoryLabel(journal)}
          </span>
          <div className="relative z-10">
            <ContentBookmarkButton
              contentId={journal.id}
              title={journal.title}
              iconOnly
            />
          </div>
        </div>
        <Title
          level={4}
          className="!mb-0 !text-heading-6 !font-bold !text-brand-500"
        >
          <Link
            to={`${detailPath}${queryString ? `?${queryString}` : ""}`}
            className="text-inherit after:absolute after:inset-0"
          >
            <span className="line-clamp-2">{journal.title}</span>
          </Link>
        </Title>
        <Paragraph className="!mb-0 line-clamp-3 !text-body-sm text-gray-bodyText">
          {journal.summary || "Clinical journal summary will appear here."}
        </Paragraph>
        <Text className="!text-body-xs font-medium text-navy-500">
          {journal.contentOwner ?? "Dexa Nigeria Medical Affairs"}
        </Text>
        <Text className="!text-body-xs font-medium text-navy-500">
          {journal.sourceLabel}
          {journal.year ? `, ${journal.year}` : ""}
        </Text>
      </div>
    </article>
  );
}

export function HcpJournalLibraryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(
    () => hcpJournalListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const journals = useHcpJournalList(query);
  const categories = useJournalCategoryOptions(100, false);
  const apiError = journals.error ? toDashboardApiError(journals.error) : null;
  const showSkeleton =
    journals.isFetching && (!journals.data || journals.isPreviousData);
  const rows = journals.data?.data ?? [];
  const total = journals.data?.meta.total ?? 0;
  const yearOptions = journals.data?.filters.years ?? [];
  const accessFilterValue: HcpJournalAccessFilter = query.accessType ?? "all";
  const sortValue: HcpJournalSortFilter = query.sort ?? "newest";
  const categoryFilterOptions = [
    { value: "all", label: "All therapeutic areas" },
    ...(categories.data?.data ?? []).map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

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
    <ContentBookmarksProvider
      contentType="JOURNAL"
      contentIds={rows.map((item) => item.id)}
    >
      <div className="grid gap-6 text-body-sm [&_.ant-select-selector]:!text-body-sm [&_input]:!text-body-sm [&_.ant-pagination-item]:!text-body-sm">
        <div>
          <Title
            level={2}
            className="!mb-2 !font-display !text-heading-4 !text-navy-500"
          >
            Journal Library
          </Title>
          <Paragraph className="!mb-0 !text-body-md text-slate-500">
            Access verified clinical journals, reviews, and phytopharmacological
            guidelines curated for your specialty.
          </Paragraph>
        </div>

        <Card className="!rounded-xl !border-navy-200">
          <div className="grid gap-3 lg:grid-cols-[minmax(260px,1fr)_180px_130px_120px_120px]">
            <Input
              allowClear
              prefix={
                <SearchOutlined className="text-heading-5 text-slate-400" />
              }
              placeholder="Search article title, keyword, product name, therapeutic area..."
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
            />
            <Select
              value={query.categoryId ?? "all"}
              loading={categories.isLoading}
              options={categoryFilterOptions}
              onChange={(value) =>
                setFilter({ categoryId: value === "all" ? undefined : value })
              }
            />
            <Select
              value={accessFilterValue}
              options={[
                { value: "all", label: "All types" },
                { value: "OPEN_ACCESS", label: accessTypeLabel("OPEN_ACCESS") },
                { value: "HCP_ONLY", label: accessTypeLabel("HCP_ONLY") },
                {
                  value: "SUBSCRIPTION",
                  label: accessTypeLabel("SUBSCRIPTION"),
                },
                {
                  value: "METADATA_SUMMARY",
                  label: accessTypeLabel("METADATA_SUMMARY"),
                },
              ]}
              onChange={(value) =>
                setFilter({ accessType: value === "all" ? undefined : value })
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
                ...yearOptions.map((year) => ({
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
              <Button size="sm" onClick={() => void journals.refetch()}>
                Retry
              </Button>
            }
          />
        ) : null}

        {showSkeleton ? (
          <CardGridSkeleton count={query.pageSize} variant="journal" />
        ) : rows.length > 0 ? (
          <div className="grid gap-7 md:grid-cols-2 xl:grid-cols-3">
            {rows.map((journal) => (
              <JournalCard
                key={journal.id}
                journal={journal}
                searchParams={searchParams}
              />
            ))}
          </div>
        ) : (
          <Card className="!rounded-xl !border-navy-200">
            <Empty description="No journals match the current filters." />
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
    </ContentBookmarksProvider>
  );
}
