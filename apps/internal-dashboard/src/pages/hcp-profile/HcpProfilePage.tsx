import {
  CheckCircleOutlined,
  InfoCircleOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Progress,
  Select,
  Skeleton,
  Typography,
  message,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { env } from "../../config/env";
import type {
  HcpProfessionalTitle,
  HcpProfileDto,
  SubmitHcpProfileRequest,
} from "@repo/shared-schema";
import { useHcpProfile, useSubmitHcpProfile } from "../../hooks/hcp-profile";
import { toDashboardApiError } from "../../hooks/roles/apiError";

const { Paragraph, Text, Title } = Typography;

const professionalTitleOptions = [
  "Doctor",
  "Nurses and Midwives",
  "Pharmacists",
  "Dentists",
  "Clinical Psychologists and Psychiatrists",
] satisfies HcpProfessionalTitle[];

const specialistOptions = [
  "Cardiologist",
  "Dermatologist",
  "General Practitioner",
  "Neurologist",
  "Obgyn",
  "Oncologist",
  "Pediatrician",
  "Psychiatrist",
  "Pulmonologist",
  "Surgeon",
].map((value) => ({ value, label: value }));

const countryOptions = ["Nigeria", "Ghana", "Kenya", "South Africa"].map(
  (value) => ({ value, label: value }),
);

type HcpProfileFormValues = {
  professionalTitle?: HcpProfessionalTitle;
  specialists?: string[];
  licenseNumber?: string;
  phone?: string;
  institution?: string;
  country?: string;
  fullAddress?: string;
  consentedToVerify?: boolean;
  acceptedPrivacyNotice?: boolean;
};

function profileCompleteness(values: HcpProfileFormValues) {
  const required = [
    values.professionalTitle,
    values.licenseNumber,
    values.institution,
    values.country,
    values.consentedToVerify,
    values.acceptedPrivacyNotice,
    values.professionalTitle === "Doctor"
      ? values.specialists && values.specialists.length > 0
      : true,
  ];
  const completed = required.filter(Boolean).length;
  return Math.round((completed / required.length) * 100);
}

function initialValues(profile: HcpProfileDto): HcpProfileFormValues {
  return {
    professionalTitle: profile.professionalTitle ?? undefined,
    specialists: profile.specialists,
    licenseNumber: profile.licenseNumber ?? undefined,
    phone: profile.phone ?? undefined,
    institution: profile.institution ?? undefined,
    country: profile.country ?? undefined,
    fullAddress: profile.fullAddress ?? undefined,
    consentedToVerify: false,
    acceptedPrivacyNotice: false,
  };
}

function ProfileHeader({ profile }: { profile: HcpProfileDto | null }) {
  return (
    <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Title level={2} className="!mb-0 !text-[24px] !text-[#123966]">
          Hi, {profile?.fullName || "Adeyemi"}
        </Title>
        {profile?.verificationStatus === "verified" ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#43c6a8] bg-[#ecfffa] px-4 py-2 text-[12px] font-bold text-[#2f9d84]">
            <CheckCircleOutlined /> Verified professional
          </span>
        ) : null}
      </div>
    </Card>
  );
}

function VerifiedProfile({ profile }: { profile: HcpProfileDto }) {
  return (
    <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
      <Title level={4} className="!mb-4 !text-[16px] !text-[#123966]">
        Professional Profile
      </Title>
      <Alert
        className="!mb-5"
        type="success"
        showIcon
        message="Your professional access is verified."
      />
      <Descriptions
        column={{ xs: 1, sm: 1, md: 1, lg: 2, xl: 2, xxl: 2 }}
        layout="vertical"
        bordered
        size="middle"
        styles={{
          label: { fontWeight: 600, color: "#426083" },
          content: { wordBreak: "break-word" },
        }}
      >
        <Descriptions.Item label="Full name">
          {profile.fullName}
        </Descriptions.Item>
        <Descriptions.Item label="Email">{profile.email}</Descriptions.Item>
        <Descriptions.Item label="Professional Title">
          {profile.professionalTitle}
        </Descriptions.Item>
        {profile.professionalTitle === "Doctor" ? (
          <Descriptions.Item label="Specialist">
            {profile.specialists.join(", ") || "-"}
          </Descriptions.Item>
        ) : null}
        <Descriptions.Item label="HCP/License Number">
          {profile.licenseNumber}
        </Descriptions.Item>
        <Descriptions.Item label="Phone Number">
          {profile.phone ?? "-"}
        </Descriptions.Item>
        <Descriptions.Item label="Institution">
          {profile.institution}
        </Descriptions.Item>
        <Descriptions.Item label="Country">{profile.country}</Descriptions.Item>
        <Descriptions.Item label="Full Address" span={2}>
          {profile.fullAddress ?? "-"}
        </Descriptions.Item>
      </Descriptions>
    </Card>
  );
}

function RequestUnderReview({
  profile,
  onUpdate,
}: {
  profile: HcpProfileDto;
  onUpdate: () => void;
}) {
  const submitted = profile.submittedAt
    ? new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date(profile.submittedAt))
    : null;
  return (
    <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
      <div role="status" className="grid justify-items-center gap-3 py-10 text-center">
        <InfoCircleOutlined className="text-3xl text-[#a86b00]" />
        <Title level={4} className="!mb-0 !text-[#123966]">
          Access request under review
        </Title>
        <Paragraph className="!mb-0 max-w-md text-slate-500">
          {submitted ? `Submitted on ${submitted}. ` : ""}
          We will notify you once your professional access is approved.
        </Paragraph>
        <Button onClick={onUpdate}>Update request</Button>
      </div>
    </Card>
  );
}

function RequestForm({ profile }: { profile: HcpProfileDto }) {
  const [form] = Form.useForm<HcpProfileFormValues>();
  const submitProfile = useSubmitHcpProfile();
  const selectedTitle = Form.useWatch("professionalTitle", form);
  const values = Form.useWatch([], form) ?? {};
  const completeness = useMemo(() => profileCompleteness(values), [values]);

  useEffect(() => {
    form.setFieldsValue(initialValues(profile));
  }, [form, profile]);

  useEffect(() => {
    if (selectedTitle && selectedTitle !== "Doctor") {
      form.setFieldValue("specialists", []);
    }
  }, [form, selectedTitle]);

  const onFinish = async (values: HcpProfileFormValues) => {
    const payload: SubmitHcpProfileRequest = {
      professionalTitle: values.professionalTitle!,
      specialists:
        values.professionalTitle === "Doctor" ? values.specialists ?? [] : [],
      licenseNumber: values.licenseNumber!,
      phone: values.phone?.trim() || null,
      institution: values.institution!,
      country: values.country!,
      fullAddress: values.fullAddress?.trim() || null,
      consentedToVerify: true,
      acceptedPrivacyNotice: true,
    };

    await submitProfile.submit(payload);
    message.success("Professional access request submitted.");
  };

  return (
    <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
      <Title level={4} className="!mb-4 !text-[16px] !text-[#123966]">
        Request Professional Access
      </Title>
      <Alert
        className="!mb-5"
        type="info"
        showIcon
        icon={<InfoCircleOutlined />}
        message="Please complete your profile and request professional access to unlock HCP Access: Journal library, premium content."
      />
      {profile.verificationStatus === "pending" ? (
        <Alert
          className="!mb-5"
          type="warning"
          showIcon
          message="Your previous request is pending review. Submitting again will update the request."
        />
      ) : null}
      {profile.verificationStatus === "rejected" ? (
        <Alert
          className="!mb-5"
          type="error"
          showIcon
          message={profile.rejectionReason ?? "Your request needs an update."}
        />
      ) : null}

      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between">
          <Text className="text-[13px] font-semibold text-[#426083]">
            Profile Completeness
          </Text>
          <Text className="text-[13px] font-bold text-[#17a689]">
            {completeness}%
          </Text>
        </div>
        <Progress
          percent={completeness}
          showInfo={false}
          strokeColor="#17a689"
          trailColor="#e9eef5"
        />
      </div>

      <Form
        form={form}
        layout="vertical"
        onFinish={onFinish}
        className="product-form-surface"
      >
        <div className="grid gap-x-6 md:grid-cols-2">
          <Form.Item label="Full name">
            <Input disabled value={profile.fullName} />
          </Form.Item>
          <Form.Item label="Email">
            <Input disabled value={profile.email} />
          </Form.Item>
          <Form.Item
            name="professionalTitle"
            label="Professional Title"
            rules={[{ required: true, message: "Select professional title" }]}
          >
            <Select
              placeholder="Select professional title"
              options={professionalTitleOptions.map((value) => ({
                value,
                label: value,
              }))}
            />
          </Form.Item>
          {selectedTitle === "Doctor" ? (
            <Form.Item
              name="specialists"
              label="Specialist"
              rules={[{ required: true, message: "Select specialist" }]}
              extra="You can select max. 3 specialists"
            >
              <Select
                mode="multiple"
                maxCount={3}
                placeholder="Select Specialist"
                options={specialistOptions}
              />
            </Form.Item>
          ) : (
            <Form.Item
              name="licenseNumber"
              label="HCP/License Number"
              rules={[{ required: true, message: "Input license number" }]}
            >
              <Input placeholder="Input number" />
            </Form.Item>
          )}
          {selectedTitle === "Doctor" ? (
            <Form.Item
              name="licenseNumber"
              label="HCP/License Number"
              rules={[{ required: true, message: "Input license number" }]}
            >
              <Input placeholder="Input number" />
            </Form.Item>
          ) : null}
          <Form.Item name="phone" label="Phone Number">
            <Input placeholder="Input phone number" />
          </Form.Item>
          <Form.Item
            name="institution"
            label="Institution"
            rules={[{ required: true, message: "Input institution" }]}
          >
            <Input placeholder="Input hospital, clinic or pharmacy name" />
          </Form.Item>
          <Form.Item
            name="country"
            label="Country"
            rules={[{ required: true, message: "Select country" }]}
          >
            <Select placeholder="Select country" options={countryOptions} />
          </Form.Item>
          <Form.Item name="fullAddress" label="Full Address">
            <Input.TextArea rows={4} placeholder="Input address" />
          </Form.Item>
        </div>

        <Form.Item
          name="consentedToVerify"
          valuePropName="checked"
          rules={[
            {
              validator: (_, value) =>
                value
                  ? Promise.resolve()
                  : Promise.reject(new Error("Confirmation is required")),
            },
          ]}
        >
          <Checkbox>
            I Confirm I am a healthcare professional and consent to Dexa
            verifying my professional registration
          </Checkbox>
        </Form.Item>
        <Form.Item
          name="acceptedPrivacyNotice"
          valuePropName="checked"
          rules={[
            {
              validator: (_, value) =>
                value
                  ? Promise.resolve()
                  : Promise.reject(new Error("Privacy notice is required")),
            },
          ]}
        >
          <Checkbox>
            I have read the{" "}
            <a
              href={new URL("/privacy-notice", env.PUBLIC_URL).toString()}
              target="_blank"
              rel="noreferrer"
            >
              Privacy Notice
            </a>
          </Checkbox>
        </Form.Item>
        <Button
          htmlType="submit"
          type="primary"
          loading={submitProfile.isLoading}
          className="!h-11 w-full !rounded-full !bg-[#b72b27] !font-bold sm:w-auto sm:!min-w-[260px]"
        >
          Submit Request
        </Button>
      </Form>
    </Card>
  );
}

export function HcpProfilePage() {
  const profile = useHcpProfile();
  const apiError = profile.error ? toDashboardApiError(profile.error) : null;
  const data = profile.data?.data ?? null;
  const [editingPending, setEditingPending] = useState(false);
  // A (re)submitted request goes back to the "under review" view.
  useEffect(() => setEditingPending(false), [data?.submittedAt]);

  if (profile.isLoading) {
    return (
      <div className="grid gap-6">
        <Skeleton active paragraph={{ rows: 2 }} />
        <Skeleton active paragraph={{ rows: 10 }} />
      </div>
    );
  }

  if (apiError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError.message}
        action={
          <Button size="small" onClick={() => void profile.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto grid max-w-[1180px] gap-6">
      <ProfileHeader profile={data} />
      {data?.verificationStatus === "verified" ? (
        <VerifiedProfile profile={data} />
      ) : data?.verificationStatus === "pending" && !editingPending ? (
        <RequestUnderReview profile={data} onUpdate={() => setEditingPending(true)} />
      ) : data ? (
        <RequestForm profile={data} />
      ) : (
        <Card className="!rounded-xl !border-[#d9e2ea]">
          <div className="grid justify-items-center gap-3 py-12 text-center">
            <UserOutlined className="text-3xl text-slate-400" />
            <Title level={4} className="!mb-0">
              Profile unavailable
            </Title>
            <Paragraph className="!mb-0 text-slate-500">
              Refresh the page and try again.
            </Paragraph>
          </div>
        </Card>
      )}
    </div>
  );
}
