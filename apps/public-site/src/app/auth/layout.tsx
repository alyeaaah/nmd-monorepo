import type { ReactNode } from "react";
import { AuthQueryProvider } from "./AuthQueryProvider";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <AuthQueryProvider>{children}</AuthQueryProvider>;
}
