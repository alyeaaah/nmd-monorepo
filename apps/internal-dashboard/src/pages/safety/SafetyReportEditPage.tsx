import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined } from "@ant-design/icons";
import {
  Alert,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Spin,
  Typography,
  message,
} from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { UpdateSafetyReportRequest } from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterSafetyReportMutation,
  safetyReportKeys,
  useSafetyReportDetail,
  useUpdateSafetyReport,
} from "../../hooks/safety";
import { patientGenderOptions, reportCode } from "./safetyReportHelpers";

const { Paragraph, Title } = Typography;

function returnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/safety/side-effects";
}

export function SafetyReportEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const report = useSafetyReportDetail(id);
  const updateReport = useUpdateSafetyReport(id ?? "0");
  const apiError = report.error ? toDashboardApiError(report.error) : null;
  const backTo = returnPath(searchParams);
  const data = report.data?.data;

  if (!id) {
    return (
      <Alert
        type="warning"
        showIcon
        message="The safety report URL is missing an id."
      />
    );
  }

  if (report.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (report.isError || !data) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this safety report."}
      />
    );
  }

  if (data.status === "closed") {
    // Closed reports are records (pharmacovigilance): view only.
    return (
      <Alert
        type="info"
        showIcon
        message={`Report ${reportCode(data.id)} is closed`}
        description="Closed reports are view only. Their details, admin notes and status history stay as recorded."
        action={
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            onClick={() => navigate(backTo)}
          >
            Back
          </Button>
        }
      />
    );
  }

  const handleFinish = async (values: UpdateSafetyReportRequest) => {
    const response = await updateReport.mutateAsync(
      data?.type === "side-effect"
        ? // A cleared Select yields undefined, which would leave the old value.
          { ...values, patientGender: values.patientGender ?? null }
        : values,
    );
    queryClient.setQueryData(safetyReportKeys.detail(id), response);
    await refreshAfterSafetyReportMutation(queryClient, id);
    message.success("Safety report updated.");
    navigate(backTo);
  };

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Edit Report {reportCode(data.id)}
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Update submitted report details and add an admin note.
        </Paragraph>
      </div>

      <Card className="!rounded-xl">
        <Form
          layout="vertical"
          initialValues={{
            reporterType: data.reporterType,
            fullName: data.fullName,
            email: data.email,
            phone: data.phone,
            productName: data.productName,
            batchNumber: data.batchNumber,
            patientInitials: data.patientInitials,
            patientAge: data.patientAge,
            patientGender: data.patientGender,
            description: data.description,
          }}
          onFinish={handleFinish}
        >
          <div className="grid gap-x-5 md:grid-cols-2">
            <Form.Item name="reporterType" label="Reporter Type">
              <Select
                allowClear
                options={[
                  { value: "Patient", label: "Patient" },
                  { value: "Caregiver", label: "Caregiver" },
                  {
                    value: "Healthcare professional",
                    label: "Healthcare professional",
                  },
                ]}
              />
            </Form.Item>
            <Form.Item
              name="fullName"
              label="Full Name"
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>
            <Form.Item
              name="email"
              label="Email"
              rules={[{ required: true }, { type: "email" }]}
            >
              <Input />
            </Form.Item>
            <Form.Item name="phone" label="Phone">
              <Input />
            </Form.Item>
            <Form.Item
              name="productName"
              label="Product Name"
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>
            <Form.Item name="batchNumber" label="Batch/Lot Number">
              <Input />
            </Form.Item>
            {data.type === "side-effect" ? (
              <>
                <Form.Item name="patientInitials" label="Patient Initials">
                  <Input maxLength={10} />
                </Form.Item>
                <Form.Item name="patientAge" label="Patient Age">
                  <InputNumber min={0} max={130} precision={0} className="!w-full" />
                </Form.Item>
                <Form.Item name="patientGender" label="Patient Gender">
                  <Select allowClear options={patientGenderOptions} />
                </Form.Item>
              </>
            ) : null}
          </div>
          <Form.Item
            name="description"
            label="Description"
            rules={[{ required: true }]}
          >
            <Input.TextArea rows={6} />
          </Form.Item>
          <Form.Item name="adminNote" label="Admin Note">
            <Input.TextArea
              rows={4}
              placeholder="Add an internal note for this update"
            />
          </Form.Item>
          <div className="flex flex-wrap justify-between gap-3">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(backTo)}
            >
              Back
            </Button>
            <Button
              variant="outline"
              size="lg"
              shape="round"
              type="submit"
              className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
              loading={updateReport.isLoading}
            >
              Save Changes
            </Button>
          </div>
        </Form>
      </Card>
    </div>
  );
}
