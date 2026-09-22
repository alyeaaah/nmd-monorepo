"use client";

import { Button, Typography } from "antd";

const { Title, Paragraph } = Typography;

type HomeHeroProps = {
  heading: string;
  body: string;
};

export function HomeHero({ heading, body }: HomeHeroProps) {
  return (
    <section className="rounded-lg bg-surface-subtle p-10">
      <Title level={1}>{heading}</Title>
      <Paragraph className="max-w-2xl text-base">{body}</Paragraph>
      <Button type="primary" size="large">
        Get started
      </Button>
    </section>
  );
}
