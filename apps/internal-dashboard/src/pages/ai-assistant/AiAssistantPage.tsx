import { env } from "@/config/env";
import { RobotOutlined } from "@ant-design/icons";

export function AiAssistantPage() {
  return (
    <div className="grid gap-6">

      {env.DEXAN_AI_URL ? (
        <div className="!bg-white shadow rounded-2xl overflow-hidden">
          <iframe
            src={env.DEXAN_AI_URL}
            title="AI Assistant"
            className="block min-h-96 sm:min-h-[75vh] rounded-xl w-full border-0 bg-white"
          />
        </div>
      ) : (
        <>
          <header>
            <h1 className="m-0 font-display text-heading-4 text-navy-500">
              AI Assistant
            </h1>
            <p className="mb-0 mt-2 text-body-md text-gray-captionGray">
              AI-assisted support for the medical affairs and content team.
            </p>
          </header>

          <section
            aria-label="AI Assistant workspace"
            className="min-h-96 rounded-xl border border-navy-200 bg-surface sm:min-h-[75vh]"
          >
            <div className="flex min-h-96 flex-col items-center justify-center px-6 py-12 text-center sm:min-h-[75vh]">
              <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-full bg-navy-50 text-heading-3 text-navy-500" aria-hidden="true">
                <RobotOutlined />
              </span>
              <h2 className="m-0 font-display text-heading-5 text-navy-500">
                AI Assistant is being prepared
              </h2>
              <p className="mb-0 mt-3 max-w-md text-body-md text-gray-captionGray">
                We’re getting the AI-assisted workspace ready. Please check back soon.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
