import { Card, Typography } from "antd";

const { Paragraph, Title } = Typography;

export function BlankDashboardPage({
  title,
  description
}: {
  title: string;
  description?: string;
}) {
  return (
    <Card>
      <Title level={2}>{title}</Title>
      <Paragraph type="secondary">
        {description ?? "This dashboard module is ready for its management workflow."}
      </Paragraph>
    </Card>
  );
}
