import {
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  ProfileOutlined,
  SolutionOutlined,
  TeamOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Avatar, Card, Empty, Select, Skeleton, Tag, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type {
  HcpRequestDto,
  NewsListItemDto,
  ProductListItemDto,
  SafetyReportListItemDto,
} from "@repo/shared-schema/v1";
import { Button } from "@repo/ui";
import { imageResizerDimension } from "@repo/ui/utils/image";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useConfirm } from "../../components/confirm";
import { HcpRequestsApiHooks } from "../../hooks/hcp-requests";
import {
  NewsApiHooks,
  normalizeNewsListQuery,
  refreshAfterNewsMutation,
  useDeleteNews,
} from "../../hooks/news";
import {
  ProductsApiHooks,
  normalizeProductListQuery,
  refreshAfterProductMutation,
  useDeleteProduct,
} from "../../hooks/products";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  SafetyReportsApiHooks,
  normalizeSafetyMedicalListQuery,
  normalizeSafetyReportListQuery,
} from "../../hooks/safety";
import { SpacesApiHooks } from "../../hooks/spaces";
import { useAuthSession } from "../../hooks/useAuth";
import { HcpRequestDecisionButtons } from "../hcp-requests/HcpRequestDecisionButtons";
import {
  formatHcpRequestDate,
  hcpRequestStatusColor,
  hcpRequestStatusLabel,
} from "../hcp-requests/hcpRequestHelpers";
import {
  formatDate,
  reportCode,
  statusColor,
  statusLabel,
} from "../safety/safetyReportHelpers";
import {
  DEFAULT_DASHBOARD_RANGE,
  dashboardRangeOptions,
  dashboardRangeStart,
  isDashboardRange,
  newestFirst,
} from "./dashboardOverviewHelpers";

/** Rows shown in each dashboard list; "View All" opens the full list. */
const PREVIEW_SIZE = 3;

const actionButtonClass =
  "!bg-navy-100 border-navy-100 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500";
const viewAllButtonClass =
  "!rounded-full !border-brand-500 !text-brand-500 hover:!bg-brand-50";
const tableClassName =
  "[&_.ant-table-thead>tr>th]:!bg-navy-50 [&_.ant-table-thead>tr>th]:!font-sans [&_.ant-table-thead>tr>th]:!text-caption [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-thead>tr>th]:uppercase [&_.ant-table-thead>tr>th]:!text-navy-500 [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-body-sm [&_.ant-table-tbody>tr>td]:text-gray-darkCharcoal";

function returnToDashboard(pathname: string, search: string) {
  return encodeURIComponent(`${pathname}${search}`);
}

function NoDataYet() {
  return (
    <Empty
      className="py-10"
      image={Empty.PRESENTED_IMAGE_DEFAULT}
      description={<span className="text-body-md text-gray-captionGray">No Data Yet</span>}
    />
  );
}

function SectionCard({
  title,
  subtitle,
  actions,
  footer,
  children,
}: {
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      className="!rounded-lg !border-slate-200"
      classNames={{ body: "!p-0" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-5">
        <div className="grid gap-0.5">
          <h2 className="m-0 font-display text-heading-6 !font-bold text-navy-500">
            {title}
          </h2>
          {subtitle ? (
            <p className="m-0 text-body-xs text-gray-secondaryText">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
      {children}
      {footer ? (
        <div className="border-t border-slate-100 px-6 py-4 text-body-xs text-gray-secondaryText">
          {footer}
        </div>
      ) : null}
    </Card>
  );
}

function ViewAllLink({ to, children = "View All" }: { to: string; children?: ReactNode }) {
  return (
    <Link to={to}>
      <Button variant="outline" shape="round" className={viewAllButtonClass}>
        {children}
      </Button>
    </Link>
  );
}

function StatCard({
  label,
  value,
  loading,
  icon,
  iconClassName,
  valueClassName,
}: {
  label: string;
  value: number | undefined;
  loading: boolean;
  icon: ReactNode;
  iconClassName: string;
  valueClassName: string;
}) {
  return (
    <Card className="!rounded-lg !border-slate-200" classNames={{ body: "!p-5" }}>
      <div className="flex items-start justify-between gap-3">
        <span className="text-caption uppercase tracking-wide text-gray-bodyText">
          {label}
        </span>
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-heading-6 ${iconClassName}`}
        >
          {icon}
        </span>
      </div>
      {loading ? (
        <Skeleton.Button active size="small" className="mt-2" />
      ) : (
        <div className={`mt-1 font-display text-heading-4 ${valueClassName}`}>
          {value ?? 0}
        </div>
      )}
    </Card>
  );
}

function openItemsFooter(shown: number, total: number) {
  return total > 0 ? `${shown} of ${total} open work items shown` : null;
}

function PendingHcpRequests({ createdFrom }: { createdFrom?: string }) {
  const { can } = useAuthSession();
  const location = useLocation();
  const returnTo = returnToDashboard(location.pathname, location.search);
  const canUpdate = can("hcp_requests.update");
  const list = HcpRequestsApiHooks.useListHcpRequests({
    queries: {
      page: 1,
      pageSize: PREVIEW_SIZE,
      status: "pending",
      ...(createdFrom ? { createdFrom } : {}),
    },
  });
  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  const columns: ColumnsType<HcpRequestDto> = [
    {
      title: "Applicant",
      key: "applicant",
      render: (_value, request) => (
        <div className="grid min-w-0">
          <span className="font-semibold break-words">{request.fullName}</span>
          <span className="break-all text-body-xs text-gray-secondaryText">
            {request.email}
          </span>
        </div>
      ),
    },
    {
      title: "Professional Title",
      dataIndex: "professionalTitle",
    },
    {
      title: "Institution",
      dataIndex: "institution",
      render: (value: string) => <span className="break-words">{value}</span>,
    },
    {
      title: "Registration",
      dataIndex: "licenseNumber",
      render: (value: string) => <span className="font-semibold">{value}</span>,
    },
    {
      title: "Phone",
      dataIndex: "phone",
      responsive: ["xl"],
      render: (value: string | null) => value || "-",
    },
    {
      title: "Submitted",
      dataIndex: "submittedAt",
      render: formatHcpRequestDate,
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (status: HcpRequestDto["status"]) => (
        <Tag color={hcpRequestStatusColor(status)} className="rounded-full px-3">
          {hcpRequestStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, request) => (
        <div className="flex items-center gap-1">
          <Link to={`/hcp-requests/${request.id}?returnTo=${returnTo}`}>
            <Button
              size="sm"
              variant="outline"
              className={actionButtonClass}
              aria-label={`View ${request.fullName}`}
              icon={<EyeOutlined />}
            />
          </Link>
          {canUpdate ? (
            <HcpRequestDecisionButtons
              requestId={request.id}
              applicantName={request.fullName}
              compact
              onSuccess={() => void list.refetch()}
            />
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <SectionCard
      title="Pending HCP Access review"
      actions={rows.length ? <ViewAllLink to="/hcp-requests?status=pending" /> : null}
      footer={openItemsFooter(rows.length, total)}
    >
      {list.isLoading ? (
        <Skeleton active className="px-6 pb-6" />
      ) : rows.length ? (
        <ResponsiveTable
          className={tableClassName}
          columns={columns}
          dataSource={rows}
          pagination={false}
          rowKey="id"
        />
      ) : (
        <NoDataYet />
      )}
    </SectionCard>
  );
}

type DashboardSafetyRow = SafetyReportListItemDto;

function sectionPathForType(type: DashboardSafetyRow["type"]) {
  return type === "side-effect" ? "/safety/side-effects" : "/safety/quality-issues";
}

function SafetyReports({
  createdFrom,
  canViewSideEffects,
  canViewQualityIssues,
}: {
  createdFrom?: string;
  canViewSideEffects: boolean;
  canViewQualityIssues: boolean;
}) {
  const { can } = useAuthSession();
  const location = useLocation();
  const returnTo = returnToDashboard(location.pathname, location.search);
  const listQuery = (type: DashboardSafetyRow["type"]) =>
    normalizeSafetyReportListQuery({
      type,
      status: "new",
      page: 1,
      pageSize: PREVIEW_SIZE,
      createdFrom,
    });
  const sideEffects = SafetyReportsApiHooks.useListSafetyReports(
    { queries: listQuery("side-effect") },
    { enabled: canViewSideEffects },
  );
  const qualityIssues = SafetyReportsApiHooks.useListSafetyReports(
    { queries: listQuery("quality-issue") },
    { enabled: canViewQualityIssues },
  );
  const rows = newestFirst(
    [sideEffects.data?.data ?? [], qualityIssues.data?.data ?? []],
    PREVIEW_SIZE,
  );
  const total =
    (sideEffects.data?.meta.total ?? 0) + (qualityIssues.data?.meta.total ?? 0);
  const isLoading =
    (canViewSideEffects && sideEffects.isLoading) ||
    (canViewQualityIssues && qualityIssues.isLoading);

  const columns: ColumnsType<DashboardSafetyRow> = [
    {
      title: "Type",
      dataIndex: "type",
      render: (type: DashboardSafetyRow["type"]) => (
        <span className="font-semibold">
          {type === "side-effect" ? "Side Effect" : "Quality Issue"}
        </span>
      ),
    },
    {
      title: "Ticket ID",
      dataIndex: "id",
      render: (id: string) => <span className="font-semibold">{reportCode(id)}</span>,
    },
    {
      title: "Reporter",
      key: "reporter",
      render: (_value, report) => (
        <div className="grid">
          <span className="font-semibold">{report.fullName}</span>
          <span className="text-body-xs text-gray-secondaryText">{report.email}</span>
        </div>
      ),
    },
    {
      title: "Product",
      dataIndex: "productName",
    },
    {
      title: "Date Submitted",
      dataIndex: "createdAt",
      render: formatDate,
    },
    {
      title: "Last Updated",
      dataIndex: "updatedAt",
      responsive: ["xl"],
      render: (value: string, report) =>
        value === report.createdAt ? "-" : formatDate(value),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (status: DashboardSafetyRow["status"]) => (
        <Tag color={statusColor(status)} className="rounded-full border-none px-3">
          {statusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, report) => {
        const path = `${sectionPathForType(report.type)}/${report.id}`;
        const canUpdate = can(
          report.type === "side-effect"
            ? "safety_side_effects.update"
            : "safety_quality_issues.update",
        );
        return (
          <div className="flex items-center gap-2">
            <Link to={`${path}?returnTo=${returnTo}`}>
              <Button
                size="sm"
                variant="outline"
                className={actionButtonClass}
                aria-label={`View ${reportCode(report.id)}`}
                icon={<EyeOutlined />}
              />
            </Link>
            {canUpdate && report.status !== "closed" ? (
              <Link to={`${path}/edit?returnTo=${returnTo}`}>
                <Button
                  size="sm"
                  variant="outline"
                  className={actionButtonClass}
                  aria-label={`Edit ${reportCode(report.id)}`}
                  icon={<EditOutlined />}
                />
              </Link>
            ) : null}
          </div>
        );
      },
    },
  ];

  return (
    <SectionCard
      title="Safety Report"
      actions={
        rows.length ? (
          <>
            {canViewSideEffects ? (
              <ViewAllLink to="/safety/side-effects?status=new">
                View All Side Effect
              </ViewAllLink>
            ) : null}
            {canViewQualityIssues ? (
              <ViewAllLink to="/safety/quality-issues?status=new">
                View All Quality Issue
              </ViewAllLink>
            ) : null}
          </>
        ) : null
      }
      footer={openItemsFooter(rows.length, total)}
    >
      {isLoading ? (
        <Skeleton active className="px-6 pb-6" />
      ) : rows.length ? (
        <ResponsiveTable
          className={tableClassName}
          columns={columns}
          dataSource={rows}
          pagination={false}
          rowKey={(report) => `${report.type}-${report.id}`}
        />
      ) : (
        <NoDataYet />
      )}
    </SectionCard>
  );
}

function DraftRow({
  title,
  subtitle,
  thumbnail,
  editTo,
  canEdit,
  canDelete,
  deleting,
  onDelete,
}: {
  title: string;
  subtitle: string;
  thumbnail?: ReactNode;
  editTo: string;
  canEdit: boolean;
  canDelete: boolean;
  deleting: boolean;
  onDelete: () => void;
}) {
  return (
    <div className="flex items-center gap-4 rounded-lg border border-slate-200 px-4 py-3">
      {thumbnail}
      <div className="grid min-w-0 flex-1">
        <span className="line-clamp-2 font-display text-body-lg !font-bold text-brand-500">
          {title}
        </span>
        <span className="truncate text-body-sm text-gray-secondaryText">{subtitle}</span>
      </div>
      <Tag className="m-0 rounded-full border-none bg-slate-100 px-3 text-gray-secondaryText">
        Draft
      </Tag>
      <div className="flex shrink-0 items-center gap-2">
        {canEdit ? (
          <Link to={editTo} aria-label={`Edit ${title}`}>
            <Button
              size="md"
              variant="outline"
              className={`!px-2 ${actionButtonClass}`}
              icon={<EditOutlined />}
            />
          </Link>
        ) : null}
        {canDelete ? (
          <Button
            size="md"
            variant="danger"
            className="!border-brand-100 !bg-brand-50 !px-2 !text-brand-500"
            icon={<DeleteOutlined />}
            loading={deleting}
            onClick={onDelete}
            aria-label={`Delete ${title}`}
          />
        ) : null}
      </div>
    </div>
  );
}

function NewsDraftRow({ news, returnTo }: { news: NewsListItemDto; returnTo: string }) {
  const { can } = useAuthSession();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const deleteNews = useDeleteNews(news.id);
  const isDeletingRef = useRef(false);

  const handleDelete = () => {
    if (isDeletingRef.current) return;
    void confirm({
      intent: "delete",
      title: `Delete ${news.title}?`,
      description:
        "This removes the news item from public publishing. This action cannot be undone.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteNews.mutateAsync(undefined);
          message.success(`${news.title} deleted.`);
          await refreshAfterNewsMutation(queryClient, {
            newsId: news.id,
            removeDetail: true,
          });
        } catch (error) {
          message.error(toDashboardApiError(error).message);
          throw error;
        } finally {
          isDeletingRef.current = false;
        }
      },
    });
  };

  return (
    <DraftRow
      title={news.title}
      subtitle={news.category?.name ?? "Uncategorized"}
      editTo={`/news/${news.id}/edit?returnTo=${returnTo}`}
      canEdit={can("news.update")}
      canDelete={can("news.delete")}
      deleting={deleteNews.isLoading}
      onDelete={handleDelete}
    />
  );
}

function ProductThumbnail({ product }: { product: ProductListItemDto }) {
  const [failed, setFailed] = useState(false);
  const url = product.primaryImageUrl;
  return (
    <Avatar
      shape="square"
      size={56}
      className="shrink-0 !bg-white [&_img]:!object-contain"
      src={url && !failed ? imageResizerDimension(url, 200, "w") : undefined}
      alt={`${product.name} thumbnail`}
      onError={() => {
        setFailed(true);
        return true;
      }}
    >
      {product.name.charAt(0)}
    </Avatar>
  );
}

function ProductDraftRow({
  product,
  returnTo,
}: {
  product: ProductListItemDto;
  returnTo: string;
}) {
  const { can } = useAuthSession();
  const confirm = useConfirm();
  const queryClient = useQueryClient();
  const deleteProduct = useDeleteProduct(product.id);
  const isDeletingRef = useRef(false);

  const handleDelete = () => {
    if (isDeletingRef.current) return;
    void confirm({
      intent: "delete",
      title: `Delete ${product.name}?`,
      description:
        "This removes the product from the catalogue. This action cannot be undone.",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteProduct.mutateAsync(undefined);
          message.success(`${product.name} deleted.`);
          await refreshAfterProductMutation(queryClient, {
            productId: product.id,
            removeDetail: true,
          });
        } catch (error) {
          message.error(toDashboardApiError(error).message);
          throw error;
        } finally {
          isDeletingRef.current = false;
        }
      },
    });
  };

  return (
    <DraftRow
      title={product.name}
      subtitle={product.category?.name ?? "Uncategorized"}
      thumbnail={<ProductThumbnail product={product} />}
      editTo={`/products/${product.id}/edit?returnTo=${returnTo}`}
      canEdit={can("products.update")}
      canDelete={can("products.delete")}
      deleting={deleteProduct.isLoading}
      onDelete={handleDelete}
    />
  );
}

function DraftNews({ createdFrom }: { createdFrom?: string }) {
  const location = useLocation();
  const returnTo = returnToDashboard(location.pathname, location.search);
  const list = NewsApiHooks.useListNews({
    queries: normalizeNewsListQuery({
      page: 1,
      pageSize: PREVIEW_SIZE,
      publicationStatus: "DRAFT",
      createdFrom,
    }),
  });
  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  return (
    <SectionCard
      title={`${total} News & Insights still in Draft`}
      subtitle="Manage your News & Insights and publish them soon"
      actions={rows.length ? <ViewAllLink to="/news?publicationStatus=DRAFT" /> : null}
    >
      {list.isLoading ? (
        <Skeleton active className="px-6 pb-6" />
      ) : rows.length ? (
        <div className="grid gap-4 px-6 pb-6">
          {rows.map((news) => (
            <NewsDraftRow key={news.id} news={news} returnTo={returnTo} />
          ))}
        </div>
      ) : (
        <NoDataYet />
      )}
    </SectionCard>
  );
}

function DraftProducts({ createdFrom }: { createdFrom?: string }) {
  const location = useLocation();
  const returnTo = returnToDashboard(location.pathname, location.search);
  const list = ProductsApiHooks.useListProducts({
    queries: normalizeProductListQuery({
      page: 1,
      pageSize: PREVIEW_SIZE,
      publicationStatus: "DRAFT",
      createdFrom,
    }),
  });
  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total ?? 0;

  return (
    <SectionCard
      title={`${total} Products still in Draft`}
      subtitle="Manage your products and publish them soon"
      actions={
        rows.length ? <ViewAllLink to="/products?publicationStatus=DRAFT" /> : null
      }
    >
      {list.isLoading ? (
        <Skeleton active className="px-6 pb-6" />
      ) : rows.length ? (
        <div className="grid gap-4 px-6 pb-6">
          {rows.map((product) => (
            <ProductDraftRow key={product.id} product={product} returnTo={returnTo} />
          ))}
        </div>
      ) : (
        <NoDataYet />
      )}
    </SectionCard>
  );
}

/**
 * Operational overview: open work counts and the newest items that need
 * attention. Each block only shows (and only queries) what the signed-in
 * user is allowed to view.
 */
export function DashboardOverviewPage() {
  const { can } = useAuthSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const rangeParam = searchParams.get("range");
  const range = isDashboardRange(rangeParam) ? rangeParam : DEFAULT_DASHBOARD_RANGE;
  const createdFrom = useMemo(() => dashboardRangeStart(range), [range]);

  const canViewHcpRequests = can("hcp_requests.view");
  const canViewSideEffects = can("safety_side_effects.view");
  const canViewQualityIssues = can("safety_quality_issues.view");
  const canViewSafety = canViewSideEffects || canViewQualityIssues;
  const canViewMedical = can("safety_medical_information.view");
  const canViewSpaces = can("space_management.view");
  const canViewNews = can("news.view");
  const canViewProducts = can("products.view");

  const dateFilter = createdFrom ? { createdFrom } : {};
  // Counts only: pageSize 1 and read meta.total.
  const hcpCount = HcpRequestsApiHooks.useListHcpRequests(
    { queries: { page: 1, pageSize: 1, status: "pending", ...dateFilter } },
    { enabled: canViewHcpRequests },
  );
  const sideEffectCount = SafetyReportsApiHooks.useListSafetyReports(
    {
      queries: normalizeSafetyReportListQuery({
        type: "side-effect",
        status: "new",
        pageSize: 1,
        createdFrom,
      }),
    },
    { enabled: canViewSideEffects },
  );
  const qualityIssueCount = SafetyReportsApiHooks.useListSafetyReports(
    {
      queries: normalizeSafetyReportListQuery({
        type: "quality-issue",
        status: "new",
        pageSize: 1,
        createdFrom,
      }),
    },
    { enabled: canViewQualityIssues },
  );
  // "Waiting response" = waiting on Dexa: new requests, and ones where the
  // HCP has replied to our answer.
  const medicalNewCount = SafetyReportsApiHooks.useListSafetyMedical(
    {
      queries: normalizeSafetyMedicalListQuery({
        status: "new",
        pageSize: 1,
        createdFrom,
      }),
    },
    { enabled: canViewMedical },
  );
  const medicalAwaitingCount = SafetyReportsApiHooks.useListSafetyMedical(
    {
      queries: normalizeSafetyMedicalListQuery({
        status: "awaiting-response",
        pageSize: 1,
        createdFrom,
      }),
    },
    { enabled: canViewMedical },
  );
  const spaces = SpacesApiHooks.useListSpaces(
    {
      queries: {
        page: 1,
        pageSize: 100,
        ...(createdFrom ? { requestedFrom: createdFrom } : {}),
      },
    },
    { enabled: canViewSpaces },
  );

  const stats = [
    canViewHcpRequests && {
      key: "hcp",
      label: "HCP Access Review",
      value: hcpCount.data?.meta.total,
      loading: hcpCount.isLoading,
      icon: <SolutionOutlined />,
      iconClassName: "bg-orange-50 text-orange-500",
      valueClassName: "text-orange-500",
    },
    canViewSafety && {
      key: "safety",
      label: "Safety Reports Waiting Response",
      value:
        (sideEffectCount.data?.meta.total ?? 0) +
        (qualityIssueCount.data?.meta.total ?? 0),
      loading:
        (canViewSideEffects && sideEffectCount.isLoading) ||
        (canViewQualityIssues && qualityIssueCount.isLoading),
      icon: <WarningOutlined />,
      iconClassName: "bg-brand-100 text-brand-500",
      valueClassName: "text-brand-500",
    },
    canViewMedical && {
      key: "medical",
      label: "Medical Information Waiting Response",
      value:
        (medicalNewCount.data?.meta.total ?? 0) +
        (medicalAwaitingCount.data?.meta.total ?? 0),
      loading: medicalNewCount.isLoading || medicalAwaitingCount.isLoading,
      icon: <ProfileOutlined />,
      iconClassName: "bg-navy-100 text-navy-500",
      valueClassName: "text-navy-500",
    },
    canViewSpaces && {
      key: "spaces",
      label: "Spaces Request to Join",
      value: spaces.data?.data.reduce(
        (sum, space) => sum + space.pendingRequestCount,
        0,
      ),
      loading: spaces.isLoading,
      icon: <TeamOutlined />,
      iconClassName: "bg-emerald-50 text-emerald-600",
      valueClassName: "text-emerald-600",
    },
  ].filter(Boolean) as Array<Parameters<typeof StatCard>[0] & { key: string }>;

  return (
    <div className="grid gap-6">
      <div className="flex flex-col items-start justify-between gap-4 lg:flex-row">
        <div className="grid min-w-0 flex-1 gap-1">
          <h1 className="m-0 font-display text-heading-3 !font-bold text-navy-500">
            Dashboard
          </h1>
          <p className="m-0 text-body-lg text-gray-secondaryText">
            Monitor operational workload, safety cases, medical enquiries, and
            publishing activity across GDML Nigeria.
          </p>
        </div>
        <Select
          aria-label="Date range"
          className="w-48 shrink-0 [&_.ant-select-selection-item]:!font-semibold [&_.ant-select-selection-item]:!text-navy-500"
          size="large"
          prefix={<CalendarOutlined className="text-navy-500" />}
          value={range}
          options={dashboardRangeOptions.map(({ value, label }) => ({ value, label }))}
          onChange={(value) => {
            const next = new URLSearchParams(searchParams);
            if (value === DEFAULT_DASHBOARD_RANGE) next.delete("range");
            else next.set("range", value);
            setSearchParams(next, { replace: true });
          }}
        />
      </div>

      {stats.length ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ key, ...stat }) => (
            <StatCard key={key} {...stat} />
          ))}
        </div>
      ) : null}

      {canViewHcpRequests ? <PendingHcpRequests createdFrom={createdFrom} /> : null}

      {canViewSafety ? (
        <SafetyReports
          createdFrom={createdFrom}
          canViewSideEffects={canViewSideEffects}
          canViewQualityIssues={canViewQualityIssues}
        />
      ) : null}

      {canViewNews || canViewProducts ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {canViewNews ? <DraftNews createdFrom={createdFrom} /> : null}
          {canViewProducts ? <DraftProducts createdFrom={createdFrom} /> : null}
        </div>
      ) : null}
    </div>
  );
}
