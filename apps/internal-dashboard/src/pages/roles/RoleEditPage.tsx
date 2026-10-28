import { Button } from "@repo/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useRef } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterRoleMutation,
  rolesKeys,
  useRoleDetail,
  useUpdateRole,
} from "../../hooks/roles";
import { RoleForm } from "./RoleForm";
import { toUpdateRoleRequest, type RoleFormValues } from "./roleFormSchema";
import { roleListReturnPath } from "./roleNavigation";

const { Paragraph, Title } = Typography;

export function RoleEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = roleListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = useRoleDetail(id);
  const updateRole = useUpdateRole(
    id ?? "00000000-0000-0000-0000-000000000000",
  );
  const isSubmittingRef = useRef(false);
  const apiError = role.error ? toDashboardApiError(role.error) : null;
  const navigateBack = () => navigate(returnPath);

  if (!id) {
    return (
      <RoleNotFoundState
        message="The role URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (role.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <RoleNotFoundState
        message="The requested role was not found."
        returnPath={returnPath}
      />
    );
  }

  if (role.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this role."}
      />
    );
  }

  if (!role.data) {
    return (
      <RoleNotFoundState
        message="The requested role was not found."
        returnPath={returnPath}
      />
    );
  }

  const roleData = role.data.data;

  const handleSubmit = async (values: RoleFormValues) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await updateRole.mutateAsync(
        toUpdateRoleRequest(values),
      );
      queryClient.setQueryData(rolesKeys.detail(id), response);
      message.success(`${response.data.label} updated.`);
      void refreshAfterRoleMutation(queryClient, { roleId: id }).catch(() => {
        message.warning(
          "Role updated. Refresh if permission changes are not visible yet.",
        );
      });
      navigateBack();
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

      {roleData.isSystem ? (
        <RoleForm
          mode="edit"
          title="Edit Role"
          initialRole={roleData}
          returnPath={returnPath}
          isSubmitting={false}
          readOnlyReason="Reserved system roles cannot be edited from Role Management."
          onBack={navigateBack}
          onCancel={navigateBack}
          onSubmit={async () => undefined}
        />
      ) : (
        <RoleForm
          mode="edit"
          title="Edit Role"
          initialRole={roleData}
          returnPath={returnPath}
          isSubmitting={updateRole.isLoading}
          submitError={updateRole.error}
          onBack={navigateBack}
          onCancel={navigateBack}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}

function RoleNotFoundState({
  message,
  returnPath,
}: {
  message: string;
  returnPath: string;
}) {
  return (
    <div className="grid gap-4">
      <Alert
        type="warning"
        showIcon
        message="Role not found"
        description={message}
      />
      <Link to={returnPath}>
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
        >
          Back to Role Management
        </Button>
      </Link>
    </div>
  );
}
