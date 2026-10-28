import {
  ArrowLeftOutlined,
  CheckOutlined,
  CloseOutlined,
  EditOutlined,
  EyeOutlined,
  SearchOutlined,
  UserAddOutlined,
  UserDeleteOutlined,
} from "@ant-design/icons";
import { Alert, Card, Checkbox, Descriptions, Input, Modal, Spin, Tabs, Tag, Typography, message } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { SpaceCandidateDto, SpaceMemberDto } from "@repo/shared-schema";
import { Button } from "@repo/ui";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import {
  useDecideSpaceMember,
  useInviteSpaceMembers,
  useRemoveSpaceMember,
  useSpace,
  useSpaceCandidates,
  useSpaceMembers,
} from "../../hooks/spaces";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import { spaceAccessLabel } from "./spaceHelpers";

const { Paragraph, Text, Title } = Typography;

function returnPath(params: URLSearchParams) {
  const value = params.get("returnTo");
  return value?.startsWith("/spaces") ? value : "/spaces";
}

function MemberActions({
  spaceId,
  member,
  pending,
}: {
  spaceId: string;
  member: SpaceMemberDto;
  pending: boolean;
}) {
  const { can } = useAuthSession();
  const decide = useDecideSpaceMember(spaceId, member.membershipId);
  const remove = useRemoveSpaceMember(spaceId, member.membershipId);
  const [detailOpen, setDetailOpen] = useState(false);
  const [action, setAction] = useState<"approve" | "reject" | "remove" | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const loading = decide.isLoading || remove.isLoading;

  const submit = async () => {
    if (
      !action ||
      ((action === "reject" || action === "remove") && !reason.trim())
    )
      return;
    try {
      if (action === "remove") await remove.submit({ reason: reason.trim() });
      else
        await decide.submit({
          decision: action,
          reason: action === "reject" ? reason.trim() : null,
        });
      message.success(
        action === "approve"
          ? "Join request approved"
          : action === "reject"
            ? "Join request rejected"
            : "Member removed",
      );
      setAction(null);
      setReason("");
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <div className="flex items-center gap-1">
      {pending ? (
        <Link to={`/spaces/${spaceId}/requests/${member.membershipId}`}>
          <Button variant="outline" size="md" shape="circle" className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
icon={<EyeOutlined />}
aria-label={`View ${member.fullName}`} />
        </Link>
      ) : (
        <Button variant="outline" size="md" shape="circle" className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
icon={<EyeOutlined />}
aria-label={`View ${member.fullName}`}
onClick={() => setDetailOpen(true)} />
      )}
      {can("space_members.update") && pending ? (
        <>
          <Button variant="danger" size="md" shape="circle" className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
icon={<CloseOutlined />}
aria-label={`Reject ${member.fullName}`}
onClick={() => setAction("reject")} />
          <Button variant="outline" size="md" shape="circle" className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !text-emerald-600"
icon={<CheckOutlined />}
aria-label={`Approve ${member.fullName}`}
onClick={() => setAction("approve")} />
        </>
      ) : null}
      {can("space_members.update") && !pending ? (
        <Button variant="danger" size="md" shape="circle" className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
icon={<UserDeleteOutlined />}
aria-label={`Remove ${member.fullName}`}
onClick={() => setAction("remove")} />
      ) : null}

      <Modal
        open={detailOpen}
        title="Member Detail"
        footer={
          <Button variant="outline" onClick={() => setDetailOpen(false)}>
            Close
          </Button>
        }
        onCancel={() => setDetailOpen(false)}
      >
        <Descriptions
          column={1}
          size="small"
          items={[
            { key: "name", label: "Full Name", children: member.fullName },
            { key: "email", label: "Email", children: member.email },
            {
              key: "title",
              label: "Professional Title",
              children: member.professionalTitle || "-",
            },
            {
              key: "specialist",
              label: "Specialist",
              children: member.specialists.join(", ") || "-",
            },
            {
              key: "license",
              label: "HCP/License Number",
              children: member.licenseNumber || "-",
            },
            { key: "phone", label: "Phone", children: member.phone || "-" },
            {
              key: "institution",
              label: "Institution",
              children: member.institution || "-",
            },
            {
              key: "country",
              label: "Country",
              children: member.country || "-",
            },
            {
              key: "address",
              label: "Full Address",
              children: member.fullAddress || "-",
            },
          ]}
        />
      </Modal>

      <Modal
        open={action !== null}
        title={
          action === "approve"
            ? "Approve Join Request"
            : action === "reject"
              ? "Reject Join Request"
              : "Remove Member"
        }
        onCancel={() => !loading && setAction(null)}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => setAction(null)}
            >
              Cancel
            </Button>
            <Button
              variant={action === "approve" ? "success" : "danger"}
              disabled={
                loading ||
                ((action === "reject" || action === "remove") && !reason.trim())
              }
              onClick={() => void submit()}
            >
              {loading ? "Processing..." : "Confirm"}
            </Button>
          </div>
        }
      >
        <Paragraph>
          Confirm this action for <Text strong>{member.fullName}</Text>.
        </Paragraph>
        {action === "reject" || action === "remove" ? (
          <Input.TextArea
            rows={3}
            maxLength={1000}
            showCount
            placeholder="Reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
        ) : null}
      </Modal>
    </div>
  );
}

function InviteMembersModal({
  spaceId,
  open,
  onClose,
}: {
  spaceId: string;
  open: boolean;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const candidates = useSpaceCandidates(
    spaceId,
    { q: search || undefined, page: 1, pageSize: 100 },
    open,
  );
  const invite = useInviteSpaceMembers(spaceId);
  const rows = candidates.data?.data ?? [];

  useEffect(() => {
    if (!open) {
      setSearch("");
      setSelected([]);
    }
  }, [open]);
  const toggle = (userId: string) =>
    setSelected((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : [...current, userId],
    );
  const submit = async () => {
    try {
      await invite.submit({ userIds: selected });
      message.success(
        `${selected.length} member${selected.length === 1 ? "" : "s"} invited`,
      );
      onClose();
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };
  const columns: ColumnsType<SpaceCandidateDto> = [
    {
      title: "",
      key: "select",
      width: 48,
      render: (_v, row) => (
        <Checkbox
          checked={selected.includes(row.userId)}
          onChange={() => toggle(row.userId)}
        />
      ),
    },
    {
      title: "User",
      key: "user",
      render: (_v, row) => (
        <div>
          <Text strong>{row.fullName}</Text>
          <div className="break-all text-xs text-slate-500">{row.email}</div>
        </div>
      ),
    },
    {
      title: "Professional Title",
      dataIndex: "professionalTitle",
      render: (value) => value || "-",
    },
    {
      title: "Institution",
      dataIndex: "institution",
      render: (value) => value || "-",
    },
    {
      title: "Registration",
      dataIndex: "licenseNumber",
      render: (value) => value || "-",
    },
    { title: "Phone", dataIndex: "phone", render: (value) => value || "-" },
  ];
  return (
    <Modal
      width={850}
      open={open}
      title="Invite Member"
      onCancel={() => !invite.isLoading && onClose()}
      footer={
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            disabled={invite.isLoading}
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            disabled={!selected.length || invite.isLoading}
            onClick={() => void submit()}
          >
            {invite.isLoading ? "Inviting..." : "Invite"}
          </Button>
        </div>
      }
    >
      <Input
        className="mb-3"
        allowClear
        prefix={<SearchOutlined />}
        placeholder="Search verified HCP"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <Text className="!mb-2 block !text-xs !text-blue-600">
        {selected.length} members selected
      </Text>
      <ResponsiveTable
        rowKey="userId"
        columns={columns}
        dataSource={rows}
        loading={candidates.isLoading}
        pagination={false}
        scroll={{ x: 720 }}
        locale={{ emptyText: "No eligible verified HCP users found." }}
      />
    </Modal>
  );
}

export function SpaceDetailPage() {
  const { id = "" } = useParams<{ id: string }>();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { can } = useAuthSession();
  const detail = useSpace(id);
  const space = detail.data?.data;
  const [memberStatus, setMemberStatus] = useState<
    "member" | "active" | "pending"
  >("member");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [inviteOpen, setInviteOpen] = useState(false);
  const members = useSpaceMembers(
    id,
    { q: search || undefined, status: memberStatus, page, pageSize: 20 },
    can("space_members.view"),
  );
  const rows = members.data?.data ?? [];

  useEffect(() => {
    if (space?.accessType === "request-to-join")
      setMemberStatus(params.get("tab") === "requests" ? "pending" : "active");
    else setMemberStatus("member");
  }, [space?.accessType, params]);
  useEffect(() => setPage(1), [memberStatus, search]);
  const columns: ColumnsType<SpaceMemberDto> = [
    {
      title: "User Name",
      key: "user",
      width: 220,
      render: (_v, row) => (
        <div>
          <Text strong>{row.fullName}</Text>
          <div className="break-all text-xs text-slate-500">{row.email}</div>
        </div>
      ),
    },
    {
      title: "Professional Title",
      dataIndex: "professionalTitle",
      width: 170,
      render: (value, row) => (
        <div>
          {value || "-"}
          {row.specialists.length ? (
            <div className="text-xs text-slate-500">
              {row.specialists.join(", ")}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: "Institution",
      dataIndex: "institution",
      width: 180,
      render: (value) => value || "-",
    },
    {
      title: "Registration",
      dataIndex: "licenseNumber",
      width: 160,
      render: (value) => value || "-",
    },
    {
      title: "Phone",
      dataIndex: "phone",
      width: 150,
      render: (value) => value || "-",
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 120,
      render: (_v, row) => (
        <MemberActions
          spaceId={id}
          member={row}
          pending={memberStatus === "pending"}
        />
      ),
    },
  ];

  if (detail.isLoading && !space)
    return (
      <div className="grid min-h-64 place-items-center">
        <Spin />
      </div>
    );
  if (!space)
    return (
      <Alert
        type="error"
        showIcon
        message={
          detail.error
            ? toDashboardApiError(detail.error).message
            : "Space not found"
        }
      />
    );

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Space Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage community spaces for healthcare professional discussions.
        </Paragraph>
      </div>
      <Card className="!border-0" styles={{ body: { padding: 12 } }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              aria-label="Back"
              onClick={() => navigate(returnPath(params))}
            >
              <ArrowLeftOutlined />
            </Button>
            <span className="!border !font-bold">{space.name}</span>
            <Tag color={space.status === "active" ? "green" : "red"}>
              {space.status}
            </Tag>
          </div>
          {can("space_management.update") ? (
            <Link
              to={`/spaces/${space.id}/edit?returnTo=${encodeURIComponent(`${location.pathname}${location.search}`)}`}
            >
              <Button variant="outline">
                <EditOutlined /> Edit Space
              </Button>
            </Link>
          ) : null}
        </div>
      </Card>
      <Card className="!border-0" title="Space Detail">
        <div className="grid gap-5 md:grid-cols-[280px_1fr]">
          <img
            src={space.thumbnailUrl}
            alt={space.name}
            className="aspect-[16/9] w-full rounded-md object-cover"
          />
          <Descriptions
            column={{ xs: 1, md: 2 }}
            layout="vertical"
            items={[
              { key: "name", label: "Space Name", children: space.name },
              { key: "slug", label: "URL Slug", children: space.slug },
              {
                key: "access",
                label: "Access Type",
                children: spaceAccessLabel(space.accessType),
              },
              {
                key: "description",
                label: "Description",
                children: space.description,
              },
            ]}
          />
        </div>
      </Card>
      {can("space_members.view") ? (
        <Card className="!border-0">
          {space.accessType === "request-to-join" ? (
            <Tabs
              activeKey={memberStatus}
              onChange={(key) => {
                setMemberStatus(key as "active" | "pending");
                const next = new URLSearchParams(params);
                if (key === "pending") next.set("tab", "requests");
                else next.delete("tab");
                setParams(next, { replace: true });
              }}
              items={[
                {
                  key: "active",
                  label: `Active Member (${space.activeMemberCount})`,
                },
                {
                  key: "pending",
                  label: `Request To Join (${space.pendingRequestCount})`,
                },
              ]}
            />
          ) : null}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <Input
              allowClear
              className="w-full sm:max-w-[360px]"
              prefix={<SearchOutlined />}
              placeholder="Search by name, email, or institution"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {space.accessType === "invitation-only" &&
              can("space_members.update") ? (
              <Button
                className="sm:ml-auto"
                onClick={() => setInviteOpen(true)}
              >
                <UserAddOutlined /> Invite Member
              </Button>
            ) : null}
          </div>
          <ResponsiveTable
            className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px]"
            rowKey="membershipId"
            columns={columns}
            dataSource={rows}
            loading={members.isLoading && !members.data}
            scroll={{ x: 1000 }}
            locale={{
              emptyText:
                memberStatus === "pending"
                  ? "No pending join requests."
                  : "No members in this space.",
            }}
            pagination={{
              current: page,
              pageSize: 20,
              total: members.data?.meta.total ?? 0,
              showSizeChanger: false,
              onChange: setPage,
            }}
          />
        </Card>
      ) : null}
      <InviteMembersModal
        spaceId={space.id}
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
      />
    </div>
  );
}
