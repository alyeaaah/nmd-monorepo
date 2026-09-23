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
    <section className="public-auth-shell">
      <div className="public-auth-panel">
        <Text strong>MyCompany</Text>
        <Card className="public-auth-card" bordered={false}>
          <Title level={2}>{title}</Title>
          <Text type="secondary">{subtitle}</Text>
          <div className="public-auth-form">{children}</div>
        </Card>
      </div>
    </section>
  );
}

