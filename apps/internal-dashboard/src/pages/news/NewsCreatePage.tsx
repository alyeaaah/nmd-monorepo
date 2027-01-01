import { useQueryClient } from "@tanstack/react-query";
import { Typography, message } from "antd";
import { useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { refreshAfterNewsMutation, useCreateNews } from "../../hooks/news";
import { NewsForm, type NewsSubmitIntent } from "./NewsForm";
import { newsListReturnPath } from "./newsNavigation";
import { toCreateNewsRequest, type NewsFormValues } from "./newsFormSchema";

const { Paragraph, Title } = Typography;

export function NewsCreatePage() {
  const [searchParams] = useSearchParams();
  const returnPath = newsListReturnPath(searchParams);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const createNews = useCreateNews();
  const isSubmittingRef = useRef(false);
  const goBack = () => navigate(returnPath);

  const handleSubmit = async (
    values: NewsFormValues,
    intent: NewsSubmitIntent,
  ) => {
    if (isSubmittingRef.current) return;
    isSubmittingRef.current = true;

    try {
      const response = await createNews.mutateAsync(
        toCreateNewsRequest(
          values,
          intent === "publish" ? "PUBLISHED" : "DRAFT",
        ),
      );
      message.success(
        intent === "publish"
          ? "Data Added Successfully"
          : "Draft saved successfully",
      );
      void refreshAfterNewsMutation(queryClient, {
        newsId: response.data.id,
      }).catch(() => {
        message.warning(
          "News created. Refresh the list if the new item is not visible.",
        );
      });
      goBack();
    } catch (error) {
      isSubmittingRef.current = false;
      throw error;
    }
  };

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          News &amp; Insight
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Create, edit, and publish articles with categories, thumbnails, and
          content.
        </Paragraph>
      </div>

      <NewsForm
        mode="create"
        title="Add News & Insight"
        isSubmitting={createNews.isLoading}
        submitError={createNews.error}
        onBack={goBack}
        onCancel={goBack}
        onSubmit={handleSubmit}
        onSaveForAi={async values=>{
          if(isSubmittingRef.current)throw new Error("A save is already in progress.");
          isSubmittingRef.current=true;
          try{
            const response=await createNews.mutateAsync(toCreateNewsRequest(values,"DRAFT"));
            message.success("Private draft saved. Continue to Generate draft.");
            const params=new URLSearchParams({returnTo:returnPath});
            navigate(`/news/${encodeURIComponent(response.data.id)}/edit?${params}`,{state:{openAiDraft:true}});
            void refreshAfterNewsMutation(queryClient,{newsId:response.data.id}).catch(()=>undefined);
          }finally{isSubmittingRef.current=false;}
        }}
      />
    </div>
  );
}
