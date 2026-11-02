import { CardGridSkeleton } from "../../components/CardGridSkeleton";
import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  EyeOutlined,
  SearchOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Empty,
  Input,
  Modal,
  Pagination,
  Select,
  Tag,
  Typography,
  message,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type { HcpSpaceListItemDto } from "@repo/shared-schema";
import { Button } from "@repo/ui";
import { useHcpSpaceList, useJoinHcpSpace } from "../../hooks/hcp-spaces";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import {
  hcpSpaceListQueryFromSearch,
  updateHcpSpaceSearch,
  isMyHcpSpacesView,
} from "./hcpSpaceHelpers";

const { Paragraph, Title } = Typography;

export function SpaceAction({
  space,
  onShowReason,
}: {
  space: HcpSpaceListItemDto;
  onShowReason: () => void;
}) {
  const { can } = useAuthSession();
  const join = useJoinHcpSpace(space.id);
  const submit = async () => {
    try {
      const response = await join.mutateAsync(undefined);
      message.success(
        response.data.joinStatus === "pending"
          ? "Join request sent successfully"
          : "You joined the space successfully",
      );
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  if (space.joinStatus === "pending") {
    return (
      <Button
        className="w-full !border-amber-200 !bg-amber-50 !text-amber-600 disabled:!opacity-100"
        variant="outline"
        disabled
      >
        <ClockCircleOutlined /> Waiting Approval Admin
      </Button>
    );
  }
  if (space.joinStatus === "active") {
    return (
      <Button className="w-full" variant="success" disabled>
        Joined
      </Button>
    );
  }
  if (space.joinStatus === "rejected") {
    return (
      <Button className="w-full" variant="outline" onClick={onShowReason}>
        <EyeOutlined /> See Rejection Reason
      </Button>
    );
  }
  return (
    <Button
      className="w-full"
      disabled={!can("spaces.update") || join.isLoading}
      onClick={() => void submit()}
    >
      {join.isLoading
        ? "Processing..."
        : space.joinStatus === "invited"
          ? "Accept Invitation"
          : space.accessType === "request-to-join"
            ? "Send Request Join"
            : "Join This Space"}
    </Button>
  );
}

function SpaceCard({ space }: { space: HcpSpaceListItemDto }) {
  const [reasonOpen, setReasonOpen] = useState(false);
  const location = useLocation();
  const detailPath = `/hcp/spaces/${space.id}?returnTo=${encodeURIComponent(location.pathname + location.search)}`;
  return (
    <article className="flex min-h-[390px] flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <Link
        to={detailPath}
        aria-label={`View ${space.name} posts`}
        className="relative block aspect-[2/1] overflow-hidden bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500"
      >
        <img
          src={space.thumbnailUrl}
          alt={space.name}
          className="h-full w-full object-cover"
        />
        {space.accessType === "open" ? (
          <Tag color="green" className="!absolute !right-2 !top-2 !m-0">
            Open Space
          </Tag>
        ) : null}
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="m-0 line-clamp-2 font-display text-base font-bold text-slate-900">
            <Link to={detailPath} className="text-inherit">
              {space.name}
            </Link>
          </h3>
          {space.joinStatus === "rejected" ? (
            <Tag color="red">Request Rejected</Tag>
          ) : null}
        </div>
        <p className="m-0 line-clamp-3 min-h-[60px] text-sm leading-5 text-slate-500">
          {space.description}
        </p>
        <div className="mt-auto flex items-center gap-2 text-sm font-medium text-brand-500">
          <TeamOutlined /> {space.activeMemberCount} Members
        </div>
        <SpaceAction space={space} onShowReason={() => setReasonOpen(true)} />
      </div>
      <Modal
        open={reasonOpen}
        title="Request To Join"
        onCancel={() => setReasonOpen(false)}
        footer={
          <Button variant="outline" onClick={() => setReasonOpen(false)}>
            Close
          </Button>
        }
      >
        <img
          src={space.thumbnailUrl}
          alt=""
          className="mb-4 aspect-[16/8] w-full rounded-md object-cover"
        />
        <h4 className="mb-1 font-display font-bold">{space.name}</h4>
        <p className="line-clamp-3 text-sm text-slate-500">
          {space.description}
        </p>
        <Alert
          type="error"
          showIcon
          message={space.rejectionReason || "Your request was rejected."}
        />
      </Modal>
    </article>
  );
}

export function HcpSpacesPage() {
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => hcpSpaceListQueryFromSearch(params), [params]);
  const [search, setSearch] = useState(query.q ?? "");
  const spaces = useHcpSpaceList(query);
  const rows = spaces.data?.data ?? [];

  useEffect(() => setSearch(query.q ?? ""), [query.q]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const q = search.trim();
      if (q === (query.q ?? "")) return;
      setParams(
        updateHcpSpaceSearch(params, { q: q || undefined, page: undefined }),
      );
    }, 300);
    return () => window.clearTimeout(timer);
  }, [params, query.q, search, setParams]);

  const setFilter = (updates: Record<string, string | undefined>) =>
    setParams(updateHcpSpaceSearch(params, { ...updates, page: undefined }));

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-navy-500">
          Spaces
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Find and join Spaces that match your medical interests.
        </Paragraph>
      </div>
      <div className="flex items-center gap-3 rounded-lg bg-white p-3">
        <Button size="sm" aria-label="Discover spaces">
          <ArrowLeftOutlined />
        </Button>
        <span className="font-display font-bold text-slate-700">
          Discover Spaces
        </span>
      </div>
      <div className="grid gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-[minmax(240px,1fr)_180px_180px]">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Search spaces"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          value={query.accessType ?? "all"}
          options={[
            { value: "all", label: "All Spaces" },
            { value: "open", label: "Open Spaces" },
            { value: "request-to-join", label: "Request to Join" },
            { value: "invitation-only", label: "Invitation Only" },
          ]}
          onChange={(value) =>
            setFilter({ accessType: value === "all" ? undefined : value })
          }
        />
        <Select
          value={query.joinStatus ?? "all"}
          options={[
            { value: "all", label: "All Join Status" },
            { value: "not-joined", label: "Not Joined" },
            { value: "pending", label: "Waiting Approval" },
            { value: "active", label: "Joined" },
            { value: "invited", label: "Invited" },
            { value: "rejected", label: "Rejected" },
          ]}
          onChange={(value) =>
            setFilter({ joinStatus: value === "all" ? undefined : value })
          }
        />
      </div>

      {spaces.error ? (
        <Alert
          type="error"
          showIcon
          message={toDashboardApiError(spaces.error).message}
        />
      ) : null}
      {spaces.isFetching && (!spaces.data || spaces.isPreviousData) ? (
        <CardGridSkeleton count={query.pageSize} variant="space" />
      ) : rows.length ? (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((space) => (
            <SpaceCard key={space.id} space={space} />
          ))}
        </div>
      ) : isMyHcpSpacesView(query) ? (
        // No joined spaces yet (TC-SPACE-01).
        <div className="rounded-lg bg-white py-14">
          <Empty
            description={
              <span className="grid gap-1">
                <span className="font-display text-heading-6 text-navy-500">
                  Your Discussion Spaces is Empty
                </span>
                <span className="text-body-sm text-gray-captionGray">
                  Join a space to start discussing with other healthcare
                  professionals.
                </span>
              </span>
            }
          >
            <Button
              size="sm"
              onClick={() => setFilter({ joinStatus: undefined })}
            >
              Discover Spaces
            </Button>
          </Empty>
        </div>
      ) : (
        <div className="rounded-lg bg-white py-14">
          <Empty description="No spaces found" />
        </div>
      )}
      {(spaces.data?.meta.total ?? 0) > query.pageSize ? (
        <Pagination
          className="justify-self-end"
          current={query.page}
          pageSize={query.pageSize}
          total={spaces.data?.meta.total ?? 0}
          showSizeChanger={false}
          onChange={(page) =>
            setParams(updateHcpSpaceSearch(params, { page: String(page) }))
          }
        />
      ) : null}
    </div>
  );
}
