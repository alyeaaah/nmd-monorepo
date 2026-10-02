import { useQueryClient } from "@tanstack/react-query";
import { message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAfterJournalMutation, useCreateJournal } from "../../hooks/journals";
import { JournalForm, type JournalSubmitIntent } from "./JournalForm";
import { journalListReturnPath } from "./journalNavigation";
import {
  toCreateJournalRequest,
  type JournalFormValues,
} from "./journalFormSchema";

export function JournalCreatePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnPath = journalListReturnPath(searchParams);
  const queryClient = useQueryClient();
  const createJournal = useCreateJournal();
  const isSubmittingRef = useRef(false);
  const goBack = () => navigate(returnPath);

  const handleSubmit = async (
    values: JournalFormValues,
    intent: JournalSubmitIntent,
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createJournal.mutateAsync(
        toCreateJournalRequest(
          values,
          intent === "publish" ? "PUBLISHED" : "DRAFT",
        ),
      );
      message.success(
        intent === "publish"
          ? "Data Added Successfully"
          : "Draft saved successfully",
      );
      void refreshAfterJournalMutation(queryClient, {
        journalId: response.data.id,
      }).catch(() => {
        message.warning(
          "Journal created. Refresh the list if the new item is not visible.",
        );
      });
      goBack();
    } catch (error) {
      isSubmittingRef.current = false;
      throw error;
    }
  };

  return (
    <JournalForm
      mode="create"
      title="Add Journal Library"
      isSubmitting={createJournal.isLoading}
      submitError={createJournal.error}
      onBack={goBack}
      onCancel={goBack}
      onSubmit={handleSubmit}
    />
  );
}
