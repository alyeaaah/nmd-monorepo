import { redirect } from "next/navigation";

type RegisterPageProps = {
  searchParams?: {
    next?: string;
  };
};

export default function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = new URLSearchParams({ mode: "register" });

  if (searchParams?.next) {
    params.set("next", searchParams.next);
  }

  redirect(`/auth/login?${params.toString()}`);
}
