import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAfterRoleMutation, useCreateRole } from "../../hooks/roles";
import { RoleForm } from "./RoleForm";
import { toCreateRoleRequest, type RoleFormValues } from "./roleFormSchema";
import { roleListReturnPath } from "./roleNavigation";

const { Paragraph, Title } = Typography;

export function RoleCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = roleListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createRole = useCreateRole();
  const isSubmittingRef = useRef(false);

  const goBack = () => navigate(returnPath);

  const handleSubmit = async (values: RoleFormValues) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createRole.mutateAsync(toCreateRoleRequest(values));
      message.success(`${response.data.label} created.`);
      void refreshAfterRoleMutation(queryClient, { roleId: response.data.id }).catch(() => {
          message.warning("Role created. Refresh the list if the new role is not visible yet.");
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
          Role Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and manage role-based access control.
        </Paragraph>
      </div>

      <RoleForm
        mode="create"
        title="Add Role"
        returnPath={returnPath}
        isSubmitting={createRole.isLoading}
        submitError={createRole.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}
