"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Form, Input } from "antd";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { Button } from "@/components/Button";
import { clientEnv } from "@/config/env";
import { axiosInstance } from "@/utils/axios";
import { dashboardUrlForReturnPath } from "../login/returnPath";

const formSchema = z
  .object({
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .regex(/^(?=.*[A-Za-z])(?=.*[0-9]).+$/, "Use both letters and numbers."),
    confirmPassword: z.string().min(1, "Please repeat your password."),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords don't match.",
  });

type FormValues = z.infer<typeof formSchema>;

export default function AcceptInvitationPage() {
  return (
    <Suspense>
      <AcceptInvitationContent />
    </Suspense>
  );
}

/**
 * Staff onboarding: the invitation email links here. Accepting sets the
 * password, activates the staff profile and signs the user in (HttpOnly
 * session cookie set by the API), then opens the dashboard.
 */
function AcceptInvitationContent() {
  const token = useSearchParams().get("token") ?? "";
  const [error, setError] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: FormValues) => {
    setError(null);
    try {
      await axiosInstance.post("/api/v1/auth/staff-invitations/accept", {
        token,
        password: values.password,
      });
      window.location.replace(dashboardUrlForReturnPath(null, clientEnv.DASHBOARD_URL));
    } catch (err) {
      setError(getAuthErrorMessage(err));
    }
  };

  return (
    <AuthShell
      title="Accept Invitation"
      subtitle="Create your password to activate your dashboard access."
    >
      {!token || token.length < 32 ? (
        <Alert type="error" showIcon message="This invitation link is invalid." />
      ) : (
        <Form layout="vertical" requiredMark={false} onFinish={handleSubmit(onSubmit)}>
          {error ? <Alert className="!mb-4" type="error" showIcon message={error} /> : null}
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <Form.Item
                label="Password"
                validateStatus={errors.password ? "error" : ""}
                help={errors.password?.message}
              >
                <Input.Password {...field} autoComplete="new-password" size="large" />
              </Form.Item>
            )}
          />
          <Controller
            name="confirmPassword"
            control={control}
            render={({ field }) => (
              <Form.Item
                label="Repeat Password"
                validateStatus={errors.confirmPassword ? "error" : ""}
                help={errors.confirmPassword?.message}
              >
                <Input.Password {...field} autoComplete="new-password" size="large" />
              </Form.Item>
            )}
          />
          <Button className="w-full !h-11 !font-semibold" disabled={isSubmitting} size="lg" type="submit">
            {isSubmitting ? "Activating..." : "Accept Invitation"}
          </Button>
        </Form>
      )}
    </AuthShell>
  );
}
