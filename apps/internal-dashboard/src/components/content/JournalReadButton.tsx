import {
  CheckCircleFilled,
  CheckCircleOutlined,
  ReloadOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { message } from "antd";
import { Button } from "@repo/ui/button";
import { HcpJournalApiClient } from "../../hooks/hcp-journals";
import { toDashboardApiError } from "../../hooks/roles/apiError";

export function JournalReadButton({ journalId }: { journalId: string }) {
  const cache = useQueryClient();
  const key = ["journal-read-status", journalId];
  const status = useQuery({
    queryKey: key,
    queryFn: () =>
      HcpJournalApiClient.getJournalReadStatus({ params: { id: journalId } }),
    meta: { showGlobalLoading: false },
  });
  const update = useMutation({
    mutationFn: (isRead: boolean) =>
      HcpJournalApiClient.setJournalReadStatus(
        { isRead },
        { params: { id: journalId } },
      ),
    meta: { showGlobalLoading: false },
    onSuccess: (result) => {
      cache.setQueryData(key, result);
    },
    onError: (error) => {
      void message.error(toDashboardApiError(error).message);
    },
  });
  const isRead = status.data?.data.isRead ?? false;
  return (
    <Button
      size="sm"
      variant={isRead ? "success" : "outline"}
      className={`rounded-full !text-caption ${isRead ? "!border-emerald-100 !bg-emerald-100 !text-emerald-800" : "border-brand-500 text-brand-500"}`}
      aria-pressed={isRead}
      title={
        status.isError
          ? "Unable to load reading status. Click to retry."
          : undefined
      }
      icon={
        status.isError ? (
          <ReloadOutlined />
        ) : isRead ? (
          <CheckCircleFilled />
        ) : (
          <CheckCircleOutlined />
        )
      }
      disabled={status.isLoading}
      loading={update.isLoading}
      onClick={() =>
        status.isError ? void status.refetch() : update.mutate(!isRead)
      }
    >
      {isRead ? "Marked As Read" : "Mark As Read"}
    </Button>
  );
}
