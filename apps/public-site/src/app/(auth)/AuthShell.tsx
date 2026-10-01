"use client";

import type { ReactNode } from "react";
import { Card, Typography } from "antd";

const { Text, Title } = Typography;

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <section className="grid min-h-[calc(100vh_-_160px)] place-items-center px-0 py-6">
      <div className="grid w-[min(100%,420px)] gap-4">
        <Text strong>MyCompany</Text>
        <Card className="rounded-lg shadow-[0_20px_60px_rgba(15,23,42,0.1)] [&_.ant-card-body]:p-8 max-[480px]:[&_.ant-card-body]:p-6" bordered={false}>
          <Title level={2}>{title}</Title>
          <Text type="secondary">{subtitle}</Text>
          <div className="mt-6 grid gap-5 [&_.ant-form-item]:mb-0 [&_.ant-form]:grid [&_.ant-form]:gap-4">{children}</div>
        </Card>
      </div>
    </section>
  );
}
