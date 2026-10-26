"use client";

import { useEffect, useState, useTransition } from "react";
import { SEARCH_MAX_LENGTH } from "@/lib/listParams";
import { useRouter, useSearchParams } from "next/navigation";
import { SearchOutlined } from "@ant-design/icons";
import { startNavigationProgress } from "@/components/NavigationProgress";

type NewsSearchBoxProps = {
  defaultValue?: string;
  categoryId?: string;
};

export function NewsSearchBox({
  defaultValue = "",
  categoryId,
}: NewsSearchBoxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    setValue(defaultValue);
  }, [defaultValue]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const query = new URLSearchParams();
      const trimmedValue = value.trim();

      if (trimmedValue) query.set("q", trimmedValue);
      if (categoryId) query.set("categoryId", categoryId);

      const suffix = query.toString();
      if (suffix === searchParams.toString()) return;

      startNavigationProgress();
      startTransition(() => {
        router.push(suffix ? `/news?${suffix}` : "/news");
      });
    }, 400);

    return () => window.clearTimeout(timeout);
  }, [categoryId, router, searchParams, value]);

  return (
    <label className="relative block w-[260px] max-w-full">
      <SearchOutlined className="absolute left-4 top-1/2 -translate-y-1/2 text-[#8b9bb0]" />
      <input
        className="h-11 w-full rounded-full border border-[#dbe5ee] bg-white pl-11 pr-4 text-[12px] font-semibold text-[#15314e] outline-none placeholder:text-[#9ba8b7]"
        name="q"
        aria-label="Search news and insights"
        maxLength={SEARCH_MAX_LENGTH}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Search news & insight"
        type="search"
        value={value}
      />
    </label>
  );
}
