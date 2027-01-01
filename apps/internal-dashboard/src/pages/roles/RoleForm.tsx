import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined, SaveOutlined } from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Card,
  Checkbox,
  Form,
  Input,
  Space,
  Spin,
  Switch,
  Typography,
} from "antd";
import type { CheckboxChangeEvent } from "antd/es/checkbox";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Controller,
  FormProvider,
  type Path,
  useForm,
  useFormContext,
  useWatch,
} from "react-hook-form";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import type { RoleDto } from "@repo/shared-schema/v1/roles";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { usePermissionCatalogue } from "../../hooks/roles";
import {
  defaultRoleFormValues,
  isValidGeneratedRoleName,
  roleFormSchema,
  type RoleFormValues,
} from "./roleFormSchema";
import {
  resourcePermissionState,
  toggleAllResourcePermissions,
  togglePermissionCode,
} from "./rolePermissionMatrix";

const { Paragraph, Text } = Typography;
const permissionActionLabels: Record<string, string> = {
  publish: "Publish",
  upload: "Upload images",
  generate: "Generate AI draft",
  create: "Add",
  update: "Update",
  delete: "Delete",
  view: "View",
};
const permissionActionOrder = ["create", "update", "delete", "view", "publish", "upload", "generate"] as const;

type RoleFormProps = {
  mode: "create" | "edit";
  title: string;
  initialRole?: RoleDto;
  returnPath: string;
  isSubmitting: boolean;
  submitError?: unknown;
  readOnlyReason?: string;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (values: RoleFormValues) => Promise<void> | void;
};

function valuesFromRole(role?: RoleDto): RoleFormValues {
  if (!role) return defaultRoleFormValues;

  return {
    label: role.label,
    description: role.description ?? "",
    isActive: role.isActive,
    permissions: [...role.permissions].sort() as PermissionCode[],
  };
}

export function RoleForm({
  mode,
  title,
  initialRole,
  isSubmitting,
  submitError,
  readOnlyReason,
  onBack,
  onCancel,
  onSubmit,
}: RoleFormProps) {
  const catalogue = usePermissionCatalogue();
  const { permissions: actorPermissions } = useAuthSession();
  const form = useForm<RoleFormValues>({
    resolver: zodResolver(roleFormSchema),
    defaultValues: valuesFromRole(initialRole),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setError } = form;
  const hydratedRoleId = useRef<string | null>(null);
  const hydratedRoleVersion = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const catalogueCodes = useMemo(
    () => new Set((catalogue.data?.data ?? []).flatMap((item) => item.codes)),
    [catalogue.data?.data],
  );
  const actorPermissionSet = useMemo(
    () => new Set(actorPermissions),
    [actorPermissions],
  );
  const initialPermissions = initialRole?.permissions ?? [];
  const unknownInitialPermissions = initialPermissions.filter(
    (code) => !catalogueCodes.has(code),
  );
  const ungrantableInitialPermissions = initialPermissions.filter(
    (code) => catalogueCodes.has(code) && !actorPermissionSet.has(code),
  );
  const hasBlockingPermissionMismatch =
    Boolean(catalogue.data) &&
    (unknownInitialPermissions.length > 0 ||
      ungrantableInitialPermissions.length > 0);
  const catalogueReady =
    Boolean(catalogue.data) && !catalogue.isError && !catalogue.isLoading;
  const isReadOnly = Boolean(readOnlyReason);
  const formDisabled =
    isSubmitting || hasBlockingPermissionMismatch || isReadOnly;
  const saveDisabled =
    isSubmitting ||
    !catalogueReady ||
    hasBlockingPermissionMismatch ||
    isReadOnly;

  useEffect(() => {
    if (!initialRole) return;

    const roleIdChanged = hydratedRoleId.current !== initialRole.id;
    const roleVersionChanged =
      hydratedRoleVersion.current !== initialRole.updatedAt;

    if (roleIdChanged) {
      reset(valuesFromRole(initialRole));
      hydratedRoleId.current = initialRole.id;
      hydratedRoleVersion.current = initialRole.updatedAt;
      setNewerDataAvailable(false);
      return;
    }

    if (!roleVersionChanged) return;

    if (formState.isDirty) {
      setNewerDataAvailable(true);
      return;
    }

    reset(valuesFromRole(initialRole));
    hydratedRoleVersion.current = initialRole.updatedAt;
    setNewerDataAvailable(false);
  }, [formState.isDirty, initialRole, reset]);

  const reloadLatestRole = () => {
    if (!initialRole) return;
    reset(valuesFromRole(initialRole));
    hydratedRoleId.current = initialRole.id;
    hydratedRoleVersion.current = initialRole.updatedAt;
    setNewerDataAvailable(false);
  };

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!formState.isDirty || isSubmitting) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formState.isDirty, isSubmitting]);

  const confirmIfDirty = (next: () => void) => {
    if (!formState.isDirty || window.confirm("Discard unsaved role changes?")) {
      next();
    }
  };

  const submit = handleSubmit(async (values) => {
    if (mode === "create" && !isValidGeneratedRoleName(values.label)) {
      setError(
        "label",
        {
          type: "validate",
          message:
            "Role Name must include letters or numbers and start with a letter.",
        },
        { shouldFocus: true },
      );
      return;
    }

    try {
      await onSubmit(values);
    } catch (error) {
      const mappedError = toDashboardApiError(error);
      if (mappedError.kind === "validation") {
        applyServerValidationErrors(mappedError.issues, setError);
      }
      if (mappedError.kind === "conflict") {
        setError(
          "label",
          {
            type: "server",
            message:
              mode === "create"
                ? "A role with this generated name already exists."
                : mappedError.message,
          },
          { shouldFocus: true },
        );
      }
    }
  });

  return (
    <FormProvider {...form}>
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
        <div className="grid gap-6">
          {apiError ? (
            <Alert
              type="error"
              showIcon
              message={apiError.message}
              description={
                apiError.kind === "schema"
                  ? "Please refresh and try again."
                  : undefined
              }
            />
          ) : null}
          {readOnlyReason ? (
            <Alert
              type="warning"
              showIcon
              message="Read-only role"
              description={readOnlyReason}
            />
          ) : null}
          {newerDataAvailable ? (
            <Alert
              type="info"
              showIcon
              message="Newer role data is available"
              description="Your unsaved changes were preserved."
              action={
                <Button
                  variant="outline"
                  size="md"
                  shape="round"
                  className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                  onClick={reloadLatestRole}
                >
                  Reload
                </Button>
              }
            />
          ) : null}

          <Form layout="vertical" className="grid max-w-[920px] gap-1">
            <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
              <Controller
                control={control}
                name="label"
                render={({ field, fieldState }) => (
                  <Form.Item
                    label="Role Name"
                    required
                    validateStatus={fieldState.error ? "error" : undefined}
                    help={fieldState.error?.message}
                  >
                    <Input
                      {...field}
                      placeholder="Input role name"
                      disabled={formDisabled}
                    />
                  </Form.Item>
                )}
              />

              <Controller
                control={control}
                name="isActive"
                render={({ field }) => (
                  <Form.Item label="Status">
                    <Space>
                      <Switch
                        checked={field.value}
                        disabled={formDisabled}
                        onChange={(checked) => field.onChange(checked)}
                      />
                      <span>{field.value ? "Active" : "Inactive"}</span>
                    </Space>
                  </Form.Item>
                )}
              />
            </div>

            <Controller
              control={control}
              name="description"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Short Description"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.TextArea
                    {...field}
                    rows={4}
                    placeholder="Describe about this role..."
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
          </Form>

          <div>
            <Typography.Title level={4} className="!mb-2 !text-[#06396b]">
              Role-Based Access Control
            </Typography.Title>
            {formState.errors.permissions?.message ? (
              <Alert
                className="mb-4"
                type="error"
                showIcon
                message={formState.errors.permissions.message}
              />
            ) : null}
            {hasBlockingPermissionMismatch ? (
              <Alert
                className="mb-4"
                type="warning"
                showIcon
                message="This role cannot be safely edited"
                description={
                  unknownInitialPermissions.length > 0
                    ? "The role contains permissions that are no longer in the catalogue."
                    : "The role contains permissions outside your effective grants."
                }
              />
            ) : null}

            {catalogue.isLoading ? (
              <div className="grid min-h-[180px] place-items-center">
                <Spin />
              </div>
            ) : catalogue.isError ? (
              <Alert
                type="error"
                showIcon
                message={toDashboardApiError(catalogue.error).message}
                action={
                  <Button
                    variant="outline"
                    size="md"
                    shape="round"
                    className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                    onClick={() => void catalogue.refetch()}
                  >
                    Retry
                  </Button>
                }
              />
            ) : (
              <PermissionMatrix
                actorPermissions={actorPermissionSet}
                disabled={formDisabled}
                items={catalogue.data?.data ?? []}
              />
            )}
          </div>
        </div>
      </Card>
    </FormProvider>
  );
}

function applyServerValidationErrors(
  issues: unknown,
  setError: ReturnType<typeof useForm<RoleFormValues>>["setError"],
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
      firstPath === "name"
        ? "label"
        : firstPath === "label" ||
          firstPath === "description" ||
          firstPath === "isActive" ||
          firstPath === "permissions"
          ? firstPath
          : undefined;

    if (!fieldName) return;
    setError(
      fieldName as Path<RoleFormValues>,
      { type: "server", message },
      { shouldFocus: true },
    );
  });
}

function PermissionMatrix({
  actorPermissions,
  disabled,
  items,
}: {
  actorPermissions: Set<PermissionCode>;
  disabled: boolean;
  items: Array<{
    resource: string;
    label: string;
    parentGroup: "administrator-dashboard" | "nmd-dashboard";
    grouping: string;
    displayOrder: number;
    actions: Array<"view" | "create" | "update" | "delete" | "publish" | "upload" | "generate">;
    codes: PermissionCode[];
  }>;
}) {
  const groupedItems = useMemo(() => {
    const groups = new Map<string, Map<string, typeof items>>();
    [...items]
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .forEach((item) => {
        const parent =
          groups.get(item.parentGroup) ?? new Map<string, typeof items>();
        const current = parent.get(item.grouping) ?? [];
        current.push(item);
        parent.set(item.grouping, current);
        groups.set(item.parentGroup, parent);
      });
    return [...groups.entries()];
  }, [items]);

  return (
    <div className="grid gap-6">
      {groupedItems.map(([parentGroup, groups]) => (
        <div key={parentGroup} className="grid gap-4">
          <Text strong className="!text-base !capitalize !text-[#092a40]">
            {parentGroup.replace("-", " ")}
          </Text>
          {[...groups.entries()].map(([grouping, resources]) => (
            <div key={grouping} className="grid gap-2">
              <Text strong className="!text-[#b72b27]">
                {grouping}
              </Text>
              <div className="overflow-x-auto">
                <div className="min-w-[720px]">
                  {resources.map((resource) => (
                    <PermissionRow
                      key={resource.resource}
                      actorPermissions={actorPermissions}
                      disabled={disabled}
                      resource={resource}
                    />
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function PermissionRow({
  actorPermissions,
  disabled,
  resource,
}: {
  actorPermissions: Set<PermissionCode>;
  disabled: boolean;
  resource: {
    resource: string;
    label: string;
    actions: Array<"view" | "create" | "update" | "delete" | "publish" | "upload" | "generate">;
    codes: PermissionCode[];
  };
}) {
  const { control, setValue } = useFormContext<RoleFormValues>();
  const permissions = useWatch({ control, name: "permissions" }) ?? [];
  const selected = new Set(permissions);
  const resourceCodes = new Set(resource.codes);
  const selectableActions = permissionActionOrder.filter((action) =>
    resourceCodes.has(`${resource.resource}.${action}` as PermissionCode),
  );
  const viewCode = `${resource.resource}.view` as PermissionCode;
  const canGrantView = actorPermissions.has(viewCode);
  const grantableCodes = resource.codes.filter((code) => {
    const action = code.split(".")[1];
    return actorPermissions.has(code) && (action === "view" || canGrantView);
  });
  const { checked: allSelected, indeterminate: isIndeterminate } =
    resourcePermissionState(permissions, grantableCodes);

  const setPermissions = (next: Set<PermissionCode>) => {
    setValue("permissions", [...next].sort() as PermissionCode[], {
      shouldDirty: true,
      shouldTouch: true,
      shouldValidate: true,
    });
  };

  const toggleCode = (code: PermissionCode, checked: boolean) => {
    setPermissions(
      new Set(togglePermissionCode(permissions, resource, code, checked)),
    );
  };

  const toggleAll = (event: CheckboxChangeEvent) => {
    setPermissions(
      new Set(
        toggleAllResourcePermissions(
          permissions,
          grantableCodes,
          event.target.checked,
        ),
      ),
    );
  };

  return (
    <div className="grid grid-cols-[minmax(180px,1fr)_repeat(6,96px)] items-center gap-3 border-b border-slate-100 bg-slate-50 px-4 py-3 even:bg-white">
      <div className="text-sm text-slate-600">- {resource.label}</div>
      <Checkbox
        checked={allSelected}
        disabled={disabled || grantableCodes.length === 0}
        indeterminate={isIndeterminate}
        onChange={toggleAll}
      >
        All
      </Checkbox>
      {permissionActionOrder.map((action) => {
        const code = `${resource.resource}.${action}` as PermissionCode;
        const isAvailable = selectableActions.includes(action);
        const isGrantable = grantableCodes.includes(code);
        if (!isAvailable) {
          return <span key={action} aria-hidden="true" />;
        }

        return (
          <Checkbox
            key={action}
            checked={selected.has(code)}
            disabled={disabled || !isGrantable}
            onChange={(event) => toggleCode(code, event.target.checked)}
          >
            {permissionActionLabels[action]}
          </Checkbox>
        );
      })}
    </div>
  );
}
