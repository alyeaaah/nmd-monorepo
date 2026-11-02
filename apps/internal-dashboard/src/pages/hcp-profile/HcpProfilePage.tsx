import { Button } from "@repo/ui/button";
import {
  ArrowRightOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  InfoCircleOutlined,
  UserOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Card,
  Checkbox,
  Form,
  Input,
  Progress,
  Select,
  Skeleton,
  Typography,
  message,
} from "antd";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { env } from "../../config/env";
import type {
  HcpProfessionalTitle,
  HcpProfileDto,
  SubmitHcpProfileRequest,
} from "@repo/shared-schema";
import { useBookmarkList } from "../../hooks/bookmarks";
import {
  useHcpProfile,
  useSubmitHcpProfile,
  useUpdateHcpProfile,
} from "../../hooks/hcp-profile";
import { useRecentJournalReads } from "../../hooks/hcp-journals";
import {
  BookmarkItem,
  RecentReadItem,
} from "../hcp-overview/HcpOverviewPage";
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

const cardClass =
  "!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]";

function formatLongDate(value: string | null | undefined) {
  if (!value) return null;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(value));
}

/** "Dr." is shown once a Doctor's professional access is verified. */
function greetingName(profile: HcpProfileDto | null) {
  const name = profile?.fullName?.trim() || "there";
  const isVerifiedDoctor =
    profile?.verificationStatus === "verified" &&
    profile.professionalTitle === "Doctor";
  return isVerifiedDoctor && !/^dr\.?\s/i.test(name) ? `Dr. ${name}` : name;
}

function ProfileHeader({ profile }: { profile: HcpProfileDto | null }) {
  return (
    <Card className={cardClass}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Title level={2} className="!mb-0 !text-[24px] !text-[#123966]">
          <span aria-hidden="true">👋 </span>Hi, {greetingName(profile)}
        </Title>
        {profile?.verificationStatus === "verified" ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-[#43c6a8] bg-[#ecfffa] px-4 py-2 text-[12px] !font-semibold text-[#2f9d84]">
            <CheckCircleOutlined /> Verified professional
          </span>
        ) : null}
      </div>
    </Card>
  );
}

function DetailField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid min-w-0 content-start gap-1 ${className ?? ""}`}>
      <Text className="!text-[11px] !text-slate-500">{label}</Text>
      <div className="break-words text-[14px] text-[#17304d]">{children}</div>
    </div>
  );
}

/** Read-only submitted details, shared by the under-review and verified views. */
function ProfileDetails({ profile }: { profile: HcpProfileDto }) {
  return (
    <div className="grid gap-x-8 gap-y-5 sm:grid-cols-2">
      <DetailField label="Full Name">{profile.fullName}</DetailField>
      <DetailField label="Email">{profile.email}</DetailField>
      <DetailField label="Professional Title">
        {profile.professionalTitle ?? "-"}
      </DetailField>
      {profile.professionalTitle === "Doctor" ? (
        <DetailField label="Specialist">
          {profile.specialists.length ? (
            <div className="flex flex-wrap gap-2">
              {profile.specialists.map((specialist) => (
                <span
                  key={specialist}
                  className="rounded border border-[#d9e2ea] px-2 py-0.5 text-[12px] text-[#17304d]"
                >
                  {specialist}
                </span>
              ))}
            </div>
          ) : (
            "-"
          )}
        </DetailField>
      ) : (
        <div className="hidden sm:block" />
      )}
      <DetailField label="HCP/License Number">
        {profile.licenseNumber ?? "-"}
      </DetailField>
      <DetailField label="Phone Number">{profile.phone ?? "-"}</DetailField>
      <DetailField label="Institution">
        {profile.institution ?? "-"}
      </DetailField>
      <DetailField label="Country">{profile.country ?? "-"}</DetailField>
      <DetailField label="Full Address">
        {profile.fullAddress ?? "-"}
      </DetailField>
      <DetailField label="CREATED ACCOUNT">
        {formatLongDate(profile.createdAt) ?? "-"}
      </DetailField>
    </div>
  );
}

function UnderReviewProfile({
  profile,
  onUpdate,
}: {
  profile: HcpProfileDto;
  onUpdate: () => void;
}) {
  const submitted = formatLongDate(profile.submittedAt);
  return (
    <Card className={cardClass}>
      <Title level={4} className="!mb-4 !text-[16px] !text-[#123966]">
        Request Professional Access
      </Title>
      <div
        role="status"
        className="mb-6 flex items-start gap-3 rounded-lg border border-[#f6dcc0] bg-[#fdf4ea] px-4 py-3"
      >
        <ClockCircleOutlined
          aria-hidden="true"
          className="shrink-0 pt-[3px] text-[16px] leading-none text-[#e48a2f]"
        />
        <div className="grid gap-1">
          <Text strong className="!text-[13px] !text-[#17304d]">
            Access request under review
          </Text>
          <Text className="!text-[13px] !text-[#5b6b7f]">
            {submitted ? `Submitted ${submitted}. ` : ""}Our team reviews every
            request manually. You will be able to see professional product
            information here once your registration is verified.
          </Text>
        </div>
      </div>
      <div className="border-t border-[#e9eef5] pt-6">
        <ProfileDetails profile={profile} />
      </div>
      <div className="mt-6 flex justify-end">
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          onClick={onUpdate}
        >
          Update request
        </Button>
      </div>
    </Card>
  );
}

type EditProfileFormValues = HcpProfileFormValues & { fullName?: string };

/** Verified HCPs edit their details in place; the email stays read-only. */
function EditProfileForm({
  profile,
  onDone,
}: {
  profile: HcpProfileDto;
  onDone: () => void;
}) {
  const [form] = Form.useForm<EditProfileFormValues>();
  const updateProfile = useUpdateHcpProfile();

  const onFinish = async (values: EditProfileFormValues) => {
    try {
      await updateProfile.update({
        fullName: values.fullName!,
        professionalTitle: values.professionalTitle!,
        specialists:
          values.professionalTitle === "Doctor"
            ? (values.specialists ?? [])
            : [],
        licenseNumber: values.licenseNumber!,
        phone: values.phone?.trim() || null,
        institution: values.institution!,
        country: values.country!,
        fullAddress: values.fullAddress?.trim() || null,
      });
      message.success("Profile updated.");
      onDone();
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <Form
      form={form}
      layout="vertical"
      onFinish={onFinish}
      initialValues={{ ...initialValues(profile), fullName: profile.fullName }}
      className="product-form-surface"
    >
      <div className="grid gap-x-6 md:grid-cols-2">
        <Form.Item
          name="fullName"
          label="Full name"
          rules={[
            { required: true, whitespace: true, message: "Input full name" },
          ]}
        >
          <Input placeholder="Input full name" maxLength={255} />
        </Form.Item>
        <Form.Item label="Email" extra="Email can't be changed.">
          <Input disabled value={profile.email} />
        </Form.Item>
        <ProfessionalFields />
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500"
          disabled={updateProfile.isLoading}
          onClick={onDone}
        >
          Cancel
        </Button>
        <Button
          variant="primary"
          size="lg"
          shape="round"
          type="submit"
          className="font-sans !font-semibold text-body-md !px-6"
          loading={updateProfile.isLoading}
        >
          Save changes
        </Button>
      </div>
    </Form>
  );
}

function VerifiedProfile({ profile }: { profile: HcpProfileDto }) {
  const [editing, setEditing] = useState(false);

  return (
    <Card className={cardClass}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Title level={4} className="!mb-0 !text-[16px] !text-[#123966]">
          {editing ? "Edit Professional Details" : "Professional Details"}
        </Title>
        {editing ? null : (
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500"
            icon={<EditOutlined />}
            onClick={() => setEditing(true)}
          >
            Edit profile
          </Button>
        )}
      </div>
      {editing ? (
        <EditProfileForm profile={profile} onDone={() => setEditing(false)} />
      ) : (
        <VerifiedProfileSummary profile={profile} />
      )}
    </Card>
  );
}

function VerifiedProfileSummary({ profile }: { profile: HcpProfileDto }) {
  return (
    <>
      <div className="mb-6">
        <Text className="!text-[12px] font-semibold !text-[#426083]">
          Profile Completeness
        </Text>
        <div className="flex items-center gap-3">
          <Progress
            className="!mb-0 flex-1"
            percent={100}
            showInfo={false}
            strokeColor="#17a689"
            trailColor="#e9eef5"
          />
          <Text className="!text-[12px] !font-semibold !text-[#17a689]">
            100%
          </Text>
        </div>
      </div>
      <ProfileDetails profile={profile} />
    </>
  );
}

function SideCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className={cardClass} styles={{ body: { padding: 20 } }}>
      <Text className="mb-2 block !text-[15px] !font-semibold !text-[#123966]">
        {title}
      </Text>
      {children}
    </Card>
  );
}

function VerifiedSidePanel() {
  const bookmarks = useBookmarkList({ page: 1, pageSize: 4 });
  const rows = bookmarks.data?.data ?? [];
  // Same source and items as the overview's "Recently Read" panel.
  const recentReads = useRecentJournalReads(4);
  const recentRows = recentReads.data?.data ?? [];
  return (
    <aside className="grid content-start gap-4">
      {recentReads.isLoading ? (
        <Card className={cardClass}>
          <Skeleton active paragraph={{ rows: 2 }} title={false} />
        </Card>
      ) : recentRows.length > 0 ? (
        <SideCard title="Recently Read">
          <div className="grid gap-3">
            {recentRows.map((read) => (
              <RecentReadItem key={read.journalId} read={read} />
            ))}
          </div>
        </SideCard>
      ) : (
        <SideCard title="No Reading History Yet">
          <Paragraph className="!mb-3 !text-[13px] leading-5 text-slate-500">
            Start exploring our library to find articles and educational
            materials.
          </Paragraph>
          <Link
            to="/hcp/journals"
            className="inline-flex items-center gap-2 text-[13px] !font-semibold text-[#b72b27]"
          >
            Browse The Library <ArrowRightOutlined />
          </Link>
        </SideCard>
      )}
      {bookmarks.isLoading ? (
        <Card className={cardClass}>
          <Skeleton active paragraph={{ rows: 2 }} title={false} />
        </Card>
      ) : rows.length > 0 ? (
        <SideCard title="Saved for Later">
          <div className="grid gap-3">
            {rows.map((bookmark) => (
              <BookmarkItem key={bookmark.id} bookmark={bookmark} />
            ))}
          </div>
        </SideCard>
      ) : (
        <SideCard title="No Bookmarks Yet">
          <Paragraph className="!mb-0 !text-[13px] text-slate-500">
            Save content to find it here later.
          </Paragraph>
        </SideCard>
      )}
    </aside>
  );
}

/**
 * Professional fields shared by the access request and the verified edit
 * form. Must render inside an antd `Form`.
 */
function ProfessionalFields() {
  const form = Form.useFormInstance<HcpProfileFormValues>();
  const selectedTitle = Form.useWatch("professionalTitle", form);

  useEffect(() => {
    if (selectedTitle && selectedTitle !== "Doctor") {
      form.setFieldValue("specialists", []);
    }
  }, [form, selectedTitle]);

  const licenseField = (
    <Form.Item
      name="licenseNumber"
      label="HCP/License Number"
      rules={[{ required: true, message: "Input license number" }]}
    >
      <Input placeholder="Input number" />
    </Form.Item>
  );

  return (
    <>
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
        <>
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
          {licenseField}
        </>
      ) : (
        licenseField
      )}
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
    </>
  );
}

function RequestForm({ profile }: { profile: HcpProfileDto }) {
  const [form] = Form.useForm<HcpProfileFormValues>();
  const submitProfile = useSubmitHcpProfile();
  const values = Form.useWatch([], form) ?? {};
  const completeness = useMemo(() => profileCompleteness(values), [values]);

  useEffect(() => {
    form.setFieldsValue(initialValues(profile));
  }, [form, profile]);

  const onFinish = async (values: HcpProfileFormValues) => {
    const payload: SubmitHcpProfileRequest = {
      professionalTitle: values.professionalTitle!,
      specialists:
        values.professionalTitle === "Doctor" ? (values.specialists ?? []) : [],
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
          <Text className="text-[13px] !font-semibold text-[#17a689]">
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
          <ProfessionalFields />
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
          variant="primary"
          size="lg"
          shape="round"
          type="submit"
          className="font-sans text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-11 w-full !rounded-full !bg-[#b72b27] !!font-semibold sm:w-auto sm:!min-w-[260px]"
          loading={submitProfile.isLoading}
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
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            onClick={() => void profile.refetch()}
          >
            Retry
          </Button>
        }
      />
    );
  }

  if (data?.verificationStatus === "verified") {
    return (
      <div className="mx-auto grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="grid min-w-0 gap-6">
          <ProfileHeader profile={data} />
          <VerifiedProfile profile={data} />
        </div>
        <VerifiedSidePanel />
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1180px] gap-6">
      <ProfileHeader profile={data} />
      {data?.verificationStatus === "pending" && !editingPending ? (
        <UnderReviewProfile
          profile={data}
          onUpdate={() => setEditingPending(true)}
        />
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
