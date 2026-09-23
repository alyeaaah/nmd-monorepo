import type { ReactNode } from "react";
import { Result } from "antd";

export type NotFoundPageProps = {
  title?: string;
  description?: string;
  action?: ReactNode;
};

export function NotFoundPage({
  title = "Page not found",
  description = "The page you are looking for does not exist or may have been moved.",
  action
}: NotFoundPageProps) {
  return (
    <div
      style={{
        minHeight: "60vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px"
      }}
    >
      <Result status="404" title={title} subTitle={description} extra={action} />
    </div>
  );
}
