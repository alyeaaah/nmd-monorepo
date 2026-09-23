import Link from "next/link";
import { Button } from "antd";
import { NotFoundPage } from "@repo/ui/not-found";

export default function PublicNotFoundPage() {
  return (
    <NotFoundPage
      title="Page not found"
      description="The page you are looking for does not exist or may have been moved."
      action={
        <Link href="/" passHref>
          <Button type="primary">Back to home</Button>
        </Link>
      }
    />
  );
}
