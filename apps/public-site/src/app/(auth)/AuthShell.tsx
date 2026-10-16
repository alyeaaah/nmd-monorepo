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
    <section className="grid min-h-[calc(100vh_-_80px)] place-items-center bg-[#f3f6fc] px-5 py-8 sm:px-6 sm:py-12">
      <Card
        variant="borderless"
        className="w-full max-w-[460px] rounded-lg shadow-none [&_.ant-card-body]:p-5 sm:[&_.ant-card-body]:p-7"
      >
        <Title
          level={2}
          className="!mb-1 !font-poppins !text-xl !font-medium !text-[#b62924]"
        >
          {title}
        </Title>
        <Text className="block !font-poppins !text-xs !leading-5 !text-[#4f5969]">
          {subtitle}
        </Text>
        <div className="mt-4 grid gap-4 [&_.ant-alert]:rounded-md [&_.ant-form-item]:mb-0 [&_.ant-form]:grid [&_.ant-form]:gap-4">
          {children}
        </div>
      </Card>
    </section>
  );
}
