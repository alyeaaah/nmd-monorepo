import { ArrowLeftOutlined, LeftOutlined, LeftSquareFilled } from "@ant-design/icons";
import { Alert, Card, Descriptions, Spin, Tag, Typography } from "antd";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useHcpRequestDetail } from "../../hooks/hcp-requests";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import { HcpRequestDecisionButtons } from "./HcpRequestDecisionButtons";
import {
  formatHcpRequestDate,
  hcpRequestStatusColor,
  hcpRequestStatusLabel,
} from "./hcpRequestHelpers";
import { Button } from "@repo/ui";

const { Paragraph, Title } = Typography;

function safeReturnPath(searchParams: URLSearchParams) {
  const returnTo = searchParams.get("returnTo");
  return returnTo?.startsWith("/hcp-requests") ? returnTo : "/hcp-requests";
}

export function HcpRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useAuthSession();
  const requestDetail = useHcpRequestDetail(id);
  const request = requestDetail.data?.data;
  const apiError = requestDetail.error
    ? toDashboardApiError(requestDetail.error)
    : null;

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          HCP Access Request
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and manage healthcare professional access requests.
        </Paragraph>
      </div>

      <Card className="!border-0" styles={{ body: { padding: 12 } }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              className=""
              variant="primary"
              aria-label="Back to HCP access requests"
              onClick={() => navigate(safeReturnPath(searchParams))}
            >
              <ArrowLeftOutlined />
            </Button>
            <span className="font-display text-base font-bold text-slate-700">
              Detail
            </span>
            {request ? (
              <Tag color={hcpRequestStatusColor(request.status)}>
                {hcpRequestStatusLabel(request.status)}
              </Tag>
            ) : null}
          </div>
          {request &&
            can("hcp_requests.update") &&
            request.status === "pending" ? (
            <HcpRequestDecisionButtons
              requestId={request.id}
              applicantName={request.fullName}
            />
          ) : null}
        </div>
      </Card>

      {apiError ? (
        <Alert
          type="error"
          showIcon
          message={apiError.message}
          action={
            <Button size="sm" onClick={() => void requestDetail.refetch()}>
              Retry
            </Button>
          }
        />
      ) : null}

      {requestDetail.isLoading && !request ? (
        <Card className="!border-0">
          <div className="grid min-h-48 place-items-center">
            <Spin />
          </div>
        </Card>
      ) : null}

      {request ? (
        <Card className="!border-0" title="User Detail">
          <Descriptions
            column={{ xs: 1, sm: 1, md: 2 }}
            layout="vertical"
            items={[
              { key: "name", label: "Full Name", children: request.fullName },
              { key: "email", label: "Email", children: request.email },
              {
                key: "title",
                label: "Professional Title",
                children: request.professionalTitle,
              },
              {
                key: "specialist",
                label: "Specialist",
                children: request.specialists.length ? (
                  <div className="flex flex-wrap gap-1">
                    {request.specialists.map((specialist) => (
                      <Tag key={specialist}>{specialist}</Tag>
                    ))}
                  </div>
                ) : (
                  "-"
                ),
              },
              {
                key: "license",
                label: "HCP / License Number",
                children: request.licenseNumber,
              },
              {
                key: "phone",
                label: "Phone Number",
                children: request.phone || "-",
              },
              {
                key: "institution",
                label: "Institution",
                children: request.institution,
              },
              { key: "country", label: "Country", children: request.country },
              {
                key: "address",
                label: "Full Address",
                children: request.fullAddress || "-",
              },
              {
                key: "created",
                label: "Created Account",
                children: formatHcpRequestDate(request.accountCreatedAt),
              },
              ...(request.rejectionReason
                ? [
                  {
                    key: "reason",
                    label: "Rejection Reason",
                    children: request.rejectionReason,
                  },
                ]
                : []),
            ]}
          />
        </Card>
      ) : null}
    </div>
  );
}
