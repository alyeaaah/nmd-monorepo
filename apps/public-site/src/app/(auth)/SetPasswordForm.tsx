"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircleFilled } from "@ant-design/icons";
import { Alert, Form, Input, Typography } from "antd";
import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import { newPasswordSchema } from "@repo/shared-schema/v1/auth";
import { z } from "zod";
import { Button } from "@/components/Button";

const { Text } = Typography;

const formSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: z.string().min(1, "Please repeat your new password"),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

type FormValues = z.infer<typeof formSchema>;

/**
 * "Set New Password" form shared by password reset and staff invitation:
 * read-only email, new + repeated password, and live requirement checks.
 */
export function SetPasswordForm({
  email,
  submitLabel,
  pendingLabel,
  pending,
  error,
  notice,
  onSubmit,
}: {
  email: string;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  error?: string | null;
  /** Optional message above the form (e.g. "couldn't check this link"). */
  notice?: ReactNode;
  onSubmit: (password: string) => Promise<void>;
}) {
  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting, isValid },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: "", confirmPassword: "" },
    mode: "onChange",
  });
  const password = watch("password");
  const confirmPassword = watch("confirmPassword");
  const hasMinimumLength = password.length >= 8;
  const hasRequiredCharacters =
    /[A-Za-z]/.test(password) && /[0-9]/.test(password);
  const passwordsDoNotMatch =
    confirmPassword.length > 0 && password !== confirmPassword;
  const busy = pending || isSubmitting;

  return (
    <>
      {notice}
      {error ? <Alert type="error" showIcon message={error} /> : null}
      {passwordsDoNotMatch ? (
        <Alert type="error" showIcon message="Passwords don't match." />
      ) : null}
      <Form
        layout="vertical"
        requiredMark={false}
        onFinish={handleSubmit((values) => onSubmit(values.password))}
      >
        <Form.Item label="Email">
          <Input
            disabled
            size="large"
            value={email || "Account email"}
            className="[&.ant-input-disabled]:!bg-[#f1f3f5] [&.ant-input-disabled]:!text-[#4f5969]"
          />
        </Form.Item>
        <Controller
          name="password"
          control={control}
          render={({ field }) => (
            <Form.Item
              label={<span>New Password <span className="text-[#b62924]">*</span></span>}
              validateStatus={errors.password && password ? "error" : ""}
            >
              <Input.Password
                {...field}
                autoComplete="new-password"
                placeholder="Input new password"
                size="large"
              />
            </Form.Item>
          )}
        />
        <Controller
          name="confirmPassword"
          control={control}
          render={({ field }) => (
            <Form.Item
              label={<span>Repeat New Password <span className="text-[#b62924]">*</span></span>}
              validateStatus={passwordsDoNotMatch ? "error" : ""}
            >
              <Input.Password
                {...field}
                autoComplete="new-password"
                placeholder="Re-Input new password"
                size="large"
              />
            </Form.Item>
          )}
        />

        <div className="grid gap-2 text-xs leading-5">
          <Text className={hasMinimumLength ? "!text-[#18864b]" : "!text-[#667085]"}>
            <CheckCircleFilled className="mr-2" />
            The password must contain at least 8 characters.
          </Text>
          <Text className={hasRequiredCharacters ? "!text-[#18864b]" : "!text-[#667085]"}>
            <CheckCircleFilled className="mr-2 align-top leading-5" />
            A combination of letters and numbers.
          </Text>
        </div>

        <Button
          className="w-full !h-11 !font-semibold"
          disabled={!isValid || busy}
          size="lg"
          type="submit"
        >
          {busy ? pendingLabel : submitLabel}
        </Button>
      </Form>
    </>
  );
}
