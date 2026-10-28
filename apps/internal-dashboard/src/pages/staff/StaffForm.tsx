import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined, SaveOutlined } from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Card, Form, Input, Select, Space, Typography } from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, type Path, useForm } from "react-hook-form";
import type {
  StaffRoleOptionDto,
  StaffUserDto,
} from "@repo/shared-schema/v1/users";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useStaffRoleOptions } from "../../hooks/staff";
import {
  defaultStaffFormValues,
  staffFormSchema,
  valuesFromStaff,
  type StaffFormValues,
} from "./staffFormSchema";

type StaffFormProps = {
  mode: "create" | "edit";
  title: string;
  initialStaff?: StaffUserDto;
  isSubmitting: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (values: StaffFormValues) => Promise<void> | void;
};

export function StaffForm({
  mode,
  title,
  initialStaff,
  isSubmitting,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: StaffFormProps) {
  const roleOptions = useStaffRoleOptions({
    pageSize: 100,
    includeInactive: mode === "edit",
  });
  const form = useForm<StaffFormValues>({
    resolver: zodResolver(staffFormSchema),
    defaultValues: valuesFromStaff(initialStaff),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setError } = form;
  const hydratedStaffId = useRef<string | null>(null);
  const hydratedStaffVersion = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const roleApiError = roleOptions.error
    ? toDashboardApiError(roleOptions.error)
    : null;
  const roleItems = roleOptions.data?.data ?? [];
  const roleNames = useMemo(
    () => new Set(roleItems.map((role) => role.name)),
    [roleItems],
  );
  const missingCurrentRoles =
    mode === "edit" && initialStaff && roleOptions.data
      ? initialStaff.roles.filter((role) => !roleNames.has(role))
      : [];
  const hasUnsafeRoleState = missingCurrentRoles.length > 0;
  const saveDisabled =
    isSubmitting ||
    roleOptions.isLoading ||
    roleOptions.isError ||
    hasUnsafeRoleState;
  const formDisabled =
    isSubmitting || roleOptions.isLoading || hasUnsafeRoleState;

  useEffect(() => {
    if (!initialStaff) return;

    const staffIdChanged = hydratedStaffId.current !== initialStaff.id;
    const staffVersionChanged =
      hydratedStaffVersion.current !== initialStaff.updatedAt;

    if (staffIdChanged) {
      reset(valuesFromStaff(initialStaff));
      hydratedStaffId.current = initialStaff.id;
      hydratedStaffVersion.current = initialStaff.updatedAt;
      setNewerDataAvailable(false);
      return;
    }

    if (!staffVersionChanged) return;
    if (formState.isDirty) {
      setNewerDataAvailable(true);
      return;
    }

    reset(valuesFromStaff(initialStaff));
    hydratedStaffVersion.current = initialStaff.updatedAt;
    setNewerDataAvailable(false);
  }, [formState.isDirty, initialStaff, reset]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!formState.isDirty || isSubmitting) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formState.isDirty, isSubmitting]);

  const reloadLatestStaff = () => {
    if (!initialStaff) return;
    reset(valuesFromStaff(initialStaff));
    hydratedStaffId.current = initialStaff.id;
    hydratedStaffVersion.current = initialStaff.updatedAt;
    setNewerDataAvailable(false);
  };

  const confirmIfDirty = (next: () => void) => {
    if (
      !formState.isDirty ||
      window.confirm("Discard unsaved staff changes?")
    ) {
      next();
    }
  };

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      const mappedError = toDashboardApiError(error);
      if (mappedError.kind === "validation") {
        applyServerValidationErrors(mappedError.issues, setError);
      }
      if (mappedError.kind === "conflict") {
        setError(
          "email",
          { type: "server", message: mappedError.message },
          { shouldFocus: true },
        );
      }
    }
  });

  const options = roleItems.map((role) => ({
    value: role.name,
    label: role.isActive ? role.label : `${role.label} (Inactive)`,
    disabled: !role.isActive && !initialStaff?.roles.includes(role.name),
  }));

  return (
    <Card
      className="[&_.ant-card-head-wrapper]:flex-wrap [&_.ant-card-head-wrapper]:gap-3 [&_.ant-card-extra]:ml-0"
      title={
        <Space>
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <span>{title}</span>
        </Space>
      }
      extra={
        <Space>
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans !font-semibold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            onClick={() => confirmIfDirty(onCancel)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            shape="round"
            className="font-sans !font-semibold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<SaveOutlined />}
            loading={isSubmitting}
            disabled={saveDisabled}
            onClick={() => void submit()}
          >
            Save
          </Button>
        </Space>
      }
    >
      <div className="grid gap-4">
        {apiError ? (
          <Alert type="error" showIcon message={apiError.message} />
        ) : null}
        {roleOptions.isError ? (
          <Alert
            type="error"
            showIcon
            message={
              roleApiError?.message ?? "Unable to load assignable roles."
            }
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void roleOptions.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}
        {hasUnsafeRoleState ? (
          <Alert
            type="warning"
            showIcon
            message="This staff member cannot be safely edited"
            description="One or more assigned roles are no longer available in the staff role lookup."
          />
        ) : null}
        {newerDataAvailable ? (
          <Alert
            type="info"
            showIcon
            message="Newer staff data is available"
            description="Your unsaved changes were preserved."
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={reloadLatestStaff}
              >
                Reload
              </Button>
            }
          />
        ) : null}

        <Form layout="vertical" className="grid max-w-[920px] gap-1">
          <div className="grid gap-x-5 md:grid-cols-2">
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Full Name"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    placeholder="Input full name"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="email"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Email"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    placeholder="Input email"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="phone"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Phone Number"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder="Input phone number"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="roles"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="User Role"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    mode="multiple"
                    value={field.value}
                    loading={roleOptions.isLoading}
                    placeholder="Select role"
                    disabled={formDisabled}
                    options={options}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="staffStatus"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="User Status"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    {...field}
                    disabled={formDisabled}
                    options={[
                      { value: "Waiting", label: "Waiting" },
                      {
                        value: "Active",
                        label: initialStaff?.staffProfile.acceptedAt
                          ? "Active"
                          : "Active (after the invitation is accepted)",
                        // QA #40: Active is reached by accepting the invitation.
                        disabled: !initialStaff?.staffProfile.acceptedAt,
                      },
                      { value: "Inactive", label: "Inactive" },
                    ]}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="mfaPolicy"
              render={({ field }) => (
                <Form.Item label="Approved MFA Policy">
                  <Select
                    {...field}
                    disabled
                    options={[
                      {
                        value: "role-based",
                        label: "Follow selected role policy",
                      },
                    ]}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="scopeType"
              render={({ field }) => (
                <Form.Item label="Approved Scope">
                  <Select
                    {...field}
                    disabled
                    options={[{ value: "all", label: "All Space" }]}
                  />
                </Form.Item>
              )}
            />
          </div>
        </Form>

        <Typography.Paragraph className="!mb-0 text-slate-500">
          Waiting staff receive an onboarding invitation and cannot use
          dashboard access until they accept it. Active staff have accepted
          access, while Inactive staff are disabled.
        </Typography.Paragraph>
      </div>
    </Card>
  );
}

function applyServerValidationErrors(
  issues: unknown,
  setError: ReturnType<typeof useForm<StaffFormValues>>["setError"],
) {
  if (!Array.isArray(issues)) return;

  issues.forEach((issue) => {
    if (!issue || typeof issue !== "object") return;
    const candidate = issue as { path?: unknown[]; message?: unknown };
    const firstPath = candidate.path?.[0];
    const message =
      typeof candidate.message === "string"
        ? candidate.message
        : "Invalid value.";
    const fieldName =
      firstPath === "name" ||
        firstPath === "email" ||
        firstPath === "phone" ||
        firstPath === "roles" ||
        firstPath === "staffStatus"
        ? firstPath
        : undefined;

    if (!fieldName) return;
    setError(
      fieldName as Path<StaffFormValues>,
      { type: "server", message },
      { shouldFocus: true },
    );
  });
}
