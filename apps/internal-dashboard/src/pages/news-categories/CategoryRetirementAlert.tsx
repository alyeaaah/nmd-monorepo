import axios from "axios";
import { Alert } from "antd";
import { Link } from "react-router-dom";
import { newsCategoryInUseErrorSchema } from "@repo/shared-schema";
import { useAuthSession } from "../../hooks/useAuth";

export function categoryRetirementConflict(error: unknown) {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;
  const result = newsCategoryInUseErrorSchema.safeParse(error.response.data);
  return result.success ? result.data : null;
}

export type CategoryRetirementConflict = NonNullable<ReturnType<typeof categoryRetirementConflict>>;

export function CategoryRetirementAlert({ conflict }: { conflict: CategoryRetirementConflict }) {
  const { can } = useAuthSession();
  return (
    <Alert type="error" showIcon
      message={`Cannot retire this section: ${conflict.referenceCount} ${conflict.referenceCount === 1 ? "story" : "stories"} still use it.`}
      description={
        <div className="grid gap-2">
          <p className="m-0">Reassign affected working stories and approve the new live revision (or withdraw the live story), then retry. The saved category has not changed.</p>
          {can("news.view") ? (
            <Link className="font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
              to={`/news?categoryId=${encodeURIComponent(conflict.categoryId)}`}>
              View stories using this section
            </Link>
          ) : <p className="m-0">Ask a newsroom editor with article access to reassign them.</p>}
        </div>
      }
    />
  );
}
