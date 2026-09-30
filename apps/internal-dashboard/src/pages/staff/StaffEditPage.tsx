import { useQueryClient } from "@tanstack/react-query";
import { Alert, Button, Spin, Typography, message } from "antd";
import { useRef } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterStaffMutation,
  staffKeys,
  useStaffDetail,
  useUpdateStaff
} from "../../hooks/staff";
import { StaffForm } from "./StaffForm";
import { staffListReturnPath } from "./staffNavigation";
import { toUpdateStaffRequest, type StaffFormValues } from "./staffFormSchema";

const { Paragraph, Title } = Typography;

export function StaffEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = staffListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const staff = useStaffDetail(id);
  const updateStaff = useUpdateStaff(id ?? "00000000-0000-0000-0000-000000000000");
  const isSubmittingRef = useRef(false);
  const apiError = staff.error ? toDashboardApiError(staff.error) : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return <StaffNotFoundState message="The staff URL is missing an id." returnPath={returnPath} />;
  }

  if (staff.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <StaffNotFoundState message="The requested staff member was not found." returnPath={returnPath} />
    );
  }

  if (staff.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this staff member."}
      />
    );
  }

  if (!staff.data) {
    return (
      <StaffNotFoundState message="The requested staff member was not found." returnPath={returnPath} />
    );
  }

  const staffData = staff.data.data;

  const handleSubmit = async (values: StaffFormValues) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateStaff.mutateAsync(toUpdateStaffRequest(values));
      queryClient.setQueryData(staffKeys.detail(id), response);
      message.success(`${response.data.name} updated.`);
      void refreshAfterStaffMutation(queryClient, { staffId: id }).catch(() => {
        message.warning("Staff updated. Refresh if the changes are not visible yet.");
      });
      goBack();
    } catch (error) {
      isSubmittingRef.current = false;
      throw error;
    }
  };

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          CMS Staff
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage dashboard staff access, lifecycle status, and role visibility.
        </Paragraph>
      </div>

      <StaffForm
        mode="edit"
        title="Edit CMS Staff"
        initialStaff={staffData}
        isSubmitting={updateStaff.isLoading}
        submitError={updateStaff.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

function StaffNotFoundState({ message, returnPath }: { message: string; returnPath: string }) {
  return (
    <div className="grid gap-4">
      <Alert type="warning" showIcon message="Staff not found" description={message} />
      <Link to={returnPath}>
        <Button>Back to CMS Staff</Button>
      </Link>
    </div>
  );
}
