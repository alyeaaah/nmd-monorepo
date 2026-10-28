import { Button } from "@repo/ui/button";
import { useQueryClient } from "@tanstack/react-query";
import { Alert, Spin, Typography, message } from "antd";
import { useRef } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  journalKeys,
  refreshAfterJournalMutation,
  useJournalDetail,
  usePublishJournal,
  useUpdateJournal,
} from "../../hooks/journals";
import { JournalForm, type JournalSubmitIntent } from "./JournalForm";
import { journalListReturnPath } from "./journalNavigation";
import {
  toPublishJournalRequest,
  toUpdateJournalRequest,
  type JournalFormValues,
} from "./journalFormSchema";

const { Paragraph, Title } = Typography;

export function JournalEditPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = journalListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const journal = useJournalDetail(id);
  const updateJournal = useUpdateJournal(id ?? "0");
  const publishJournal = usePublishJournal(id ?? "0");
  const isSubmittingRef = useRef(false);
  const apiError = journal.error ? toDashboardApiError(journal.error) : null;
  const goBack = () => navigate(returnPath);

  if (!id) {
    return (
      <JournalNotFoundState
        message="The journal URL is missing an id."
        returnPath={returnPath}
      />
    );
  }

  if (journal.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return (
      <JournalNotFoundState
        message="The requested journal was not found."
        returnPath={returnPath}
      />
    );
  }

  if (journal.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this journal."}
      />
    );
  }

  if (!journal.data) {
    return (
      <JournalNotFoundState
        message="The requested journal was not found."
        returnPath={returnPath}
      />
    );
  }

  const journalData = journal.data.data;

  const handleSubmit = async (
    values: JournalFormValues,
    intent: JournalSubmitIntent,
  ) => {
    if (!id || isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response =
        intent === "publish"
          ? await publishJournal.mutateAsync(
              toPublishJournalRequest(values, {
                expectedUpdatedAt: journalData.updatedAt ?? undefined,
              }),
            )
          : await updateJournal.mutateAsync(
              toUpdateJournalRequest(values, {
                expectedUpdatedAt: journalData.updatedAt ?? undefined,
              }),
            );
      queryClient.setQueryData(journalKeys.detail(id), response);
      message.success(
        intent === "publish"
          ? `${response.data.title} published.`
          : `${response.data.title} updated.`,
      );
      void refreshAfterJournalMutation(queryClient, { journalId: id }).catch(
        () => {
          message.warning(
            "Journal saved. Refresh if the changes are not visible yet.",
          );
        },
      );
      goBack();
    } catch (error) {
      isSubmittingRef.current = false;
      throw error;
    }
  };

  return (
    <JournalForm
      mode="edit"
      title="Edit Journal Library"
      initialJournal={journalData}
      isSubmitting={updateJournal.isLoading}
      isPublishing={publishJournal.isLoading}
      submitError={updateJournal.error ?? publishJournal.error}
      onBack={goBack}
      onCancel={goBack}
      onSubmit={handleSubmit}
    />
  );
}

function JournalNotFoundState({
  message: messageText,
  returnPath,
}: {
  message: string;
  returnPath: string;
}) {
  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Journal Library
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage scientific journals, articles, and publications for HCP access.
        </Paragraph>
      </div>
      <Alert
        type="warning"
        showIcon
        message={messageText}
        action={
          <Link to={returnPath}>
            <Button
              variant="outline"
              size="md"
              shape="round"
              className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            >
              Back to list
            </Button>
          </Link>
        }
      />
    </div>
  );
}
