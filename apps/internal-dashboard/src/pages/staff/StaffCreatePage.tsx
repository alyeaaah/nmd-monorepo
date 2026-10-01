import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAfterStaffMutation, useCreateStaff } from "../../hooks/staff";
import { StaffForm } from "./StaffForm";
import { staffListReturnPath } from "./staffNavigation";
import { toCreateStaffRequest, type StaffFormValues } from "./staffFormSchema";

const { Paragraph, Title } = Typography;

export function StaffCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = staffListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createStaff = useCreateStaff();
  const isSubmittingRef = useRef(false);
  const goBack = () => navigate(returnPath);

  const handleSubmit = async (values: StaffFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createStaff.mutateAsync(toCreateStaffRequest(values));
      message.success("Data Added Successfully");
      void refreshAfterStaffMutation(queryClient, { staffId: response.data.id }).catch(() => {
        message.warning("Staff created. Refresh the list if the new staff member is not visible.");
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
        mode="create"
        title="Add CMS Staff"
        isSubmitting={createStaff.isLoading}
        submitError={createStaff.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
