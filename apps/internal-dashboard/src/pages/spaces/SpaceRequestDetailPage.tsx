import {
  ArrowLeftOutlined,
  CheckOutlined,
  CloseOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import { Alert, Card, Form, Input, Modal, Spin, Tag, Typography, message } from "antd";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Button } from "@repo/ui";
import {
  useDecideSpaceMember,
  useSpace,
  useSpaceMember,
} from "../../hooks/spaces";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";

const { Paragraph, Text, Title } = Typography;
type Decision = "approve" | "reject";

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

export function SpaceRequestDetailPage() {
  const { id = "", membershipId = "" } = useParams<{
    id: string;
    membershipId: string;
  }>();
  const navigate = useNavigate();
  const { can } = useAuthSession();
  const spaceQuery = useSpace(id);
  const memberQuery = useSpaceMember(id, membershipId);
  const decide = useDecideSpaceMember(id, membershipId);
  const space = spaceQuery.data?.data;
  const member = memberQuery.data?.data;
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const isReject = decision === "reject";
  const returnTo = `/spaces/${id}?tab=requests`;

  const closeModal = () => {
    if (decide.isLoading) return;
    setDecision(null);
    setReason("");
  };

  const submit = async () => {
    if (!decision || (isReject && !reason.trim())) return;
    try {
      await decide.submit({
        decision,
        reason: isReject ? reason.trim() : null,
      });
      message.success(
        isReject ? "Join request rejected" : "Join request approved successfully",
      );
      navigate(returnTo);
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  const error = memberQuery.error ?? spaceQuery.error;
  if ((memberQuery.isLoading || spaceQuery.isLoading) && (!member || !space)) {
    return <div className="grid min-h-64 place-items-center"><Spin /></div>;
  }
  if (!member || !space) {
    return (
      <Alert
        type="error"
        showIcon
        message={error ? toDashboardApiError(error).message : "Join request not found"}
      />
    );
  }

  const fields = [
    ["Full Name", member.fullName],
    ["Status", <Tag color={member.status === "pending" ? "gold" : "green"}>{member.status}</Tag>],
    ["Email", member.email],
    ["Professional Title", member.professionalTitle || "-"],
    ["Specialist", member.specialists.length ? <div className="flex flex-wrap gap-1">{member.specialists.map((item) => <Tag key={item}>{item}</Tag>)}</div> : "-"],
    ["HCP/License Number", member.licenseNumber || "-"],
    ["Phone Number", member.phone || "-"],
    ["Institution", member.institution || "-"],
    ["Country", member.country || "-"],
    ["Full Address", member.fullAddress || "-"],
    ["Created Account", formatDate(member.accountCreatedAt)],
  ] as const;

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">Space Management</Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage community spaces for healthcare professional discussions.
        </Paragraph>
      </div>

      <Card className="!border-0" styles={{ body: { padding: 12 } }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Button size="sm" aria-label="Back to join requests" onClick={() => navigate(returnTo)}>
              <ArrowLeftOutlined />
            </Button>
            <span className="truncate font-display font-bold text-slate-700">
              Request to Join: {space.name}
            </span>
          </div>
          {can("space_members.update") && member.status === "pending" ? (
            <div className="flex gap-2 self-end sm:self-auto">
              <Button size="sm" variant="danger" className="rounded-full" onClick={() => setDecision("reject")}>
                <CloseOutlined /> Reject
              </Button>
              <Button size="sm" variant="success" className="rounded-full" onClick={() => setDecision("approve")}>
                <CheckOutlined /> Approve
              </Button>
            </div>
          ) : null}
        </div>
      </Card>

      <Card className="!border-0">
        <div className="grid gap-x-12 gap-y-5 md:grid-cols-2">
          {fields.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <div className="mb-1 text-xs text-slate-400">{label}</div>
              <div className="break-words text-sm text-slate-800">{value}</div>
            </div>
          ))}
        </div>
      </Card>

      <Modal
        open={decision !== null}
        title={isReject ? "Confirmation Reject" : "Confirmation Approve"}
        onCancel={closeModal}
        destroyOnClose
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={decide.isLoading} onClick={closeModal}>Cancel</Button>
            <Button
              variant={isReject ? "danger" : "success"}
              disabled={decide.isLoading || (isReject && !reason.trim())}
              onClick={() => void submit()}
            >
              {decide.isLoading ? <LoadingOutlined spin /> : null}
              {isReject ? "Yes, Reject" : "Yes, Sure"}
            </Button>
          </div>
        }
      >
        <Paragraph>
          Are you sure you want to {isReject ? "reject" : "approve"} this request? <Text strong>{member.fullName}</Text>
        </Paragraph>
        {isReject ? (
          <Form layout="vertical">
            <Form.Item label="Reason" required>
              <Input.TextArea
                rows={4}
                maxLength={1000}
                showCount
                placeholder="Please provide a rejection reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Form.Item>
          </Form>
        ) : null}
      </Modal>
    </div>
  );
}
