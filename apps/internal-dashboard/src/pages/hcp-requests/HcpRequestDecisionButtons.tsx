import {
  CheckOutlined,
  CloseOutlined,
  LoadingOutlined,
} from "@ant-design/icons";
import { Form, Input, Modal, Space, Typography, message } from "antd";
import { Button } from "@repo/ui";
import { useState } from "react";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useDecideHcpRequest } from "../../hooks/hcp-requests";

const { Paragraph, Text } = Typography;

type Decision = "verified" | "rejected";

export function HcpRequestDecisionButtons({
  requestId,
  applicantName,
  compact = false,
  onSuccess,
}: {
  requestId: string;
  applicantName: string;
  compact?: boolean;
  onSuccess?: () => void;
}) {
  const [decision, setDecision] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const mutation = useDecideHcpRequest(requestId);
  const isReject = decision === "rejected";
  const reasonMissing = isReject && !reason.trim();

  const closeModal = () => {
    if (mutation.isLoading) return;
    setDecision(null);
    setReason("");
  };

  const submitDecision = async () => {
    if (!decision || reasonMissing) return;
    try {
      await mutation.decide({
        status: decision,
        reason: decision === "rejected" ? reason.trim() : null,
      });
      message.success(
        decision === "verified"
          ? "HCP access request approved successfully"
          : "HCP access request rejected",
      );
      setDecision(null);
      setReason("");
      onSuccess?.();
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <>
      <Space size={compact ? 4 : 8}>
        <Button
          variant="danger"
          size={compact ? "sm" : "md"}
          className={compact ? "w-7 !px-0 !bg-brand-100 border-none !text-brand-500" : " !rounded-full  !text-brand-500 !border-brand-500"}
          aria-label={`Reject ${applicantName}`}
          onClick={() => setDecision("rejected")}
        >
          <CloseOutlined />
          {compact ? null : <span>Reject</span>}
        </Button>
        <Button
          variant="success"
          size={compact ? "sm" : "md"}
          className={compact ? "w-7 !px-0" : " !rounded-full "}
          aria-label={`Approve ${applicantName}`}
          onClick={() => setDecision("verified")}
        >
          <CheckOutlined />
          {compact ? null : <span>Approve</span>}
        </Button>
      </Space>

      <Modal
        open={decision !== null}
        title={isReject ? "Confirm Rejection" : "Confirm Approval"}
        onCancel={closeModal}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={mutation.isLoading}
              onClick={closeModal}
            >
              Cancel
            </Button>
            <Button
              variant={isReject ? "danger" : "success"}
              disabled={reasonMissing || mutation.isLoading}
              onClick={() => void submitDecision()}
            >
              {mutation.isLoading ? <LoadingOutlined spin /> : null}
              <span>{isReject ? "Yes, Reject" : "Yes, Approve"}</span>
            </Button>
          </div>
        }
        destroyOnClose
      >
        <Paragraph>
          Are you sure you want to {isReject ? "reject" : "approve"} the HCP
          access request from <Text strong>{applicantName}</Text>?
        </Paragraph>
        {isReject ? (
          <Form layout="vertical">
            <Form.Item
              label="Rejection reason"
              required
              validateStatus={reason.length > 0 && reasonMissing ? "error" : ""}
            >
              <Input.TextArea
                autoFocus
                rows={4}
                maxLength={1000}
                showCount
                placeholder="Explain why this request is being rejected"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Form.Item>
          </Form>
        ) : null}
      </Modal>
    </>
  );
}
