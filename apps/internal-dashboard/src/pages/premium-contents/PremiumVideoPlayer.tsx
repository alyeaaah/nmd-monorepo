import { useRef, useState } from "react";
import { PlayCircleFilled } from "@ant-design/icons";
import { Alert } from "antd";
import { Button } from "@repo/ui";

export function PremiumVideoPlayer({
  id,
  title,
  url,
  poster,
}: {
  id: string;
  title: string;
  url: string;
  poster?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid gap-3">
      <div className="relative overflow-hidden rounded-lg bg-gray-darkCharcoal">
        <video
          ref={video}
          key={id}
          controls
          playsInline
          preload="metadata"
          poster={poster}
          className="aspect-video w-full"
          aria-label={title}
          src={url}
          onPlay={() => setStarted(true)}
          onError={() => setFailed(true)}
        >
          Your browser does not support video playback.
        </video>
        {!started && !failed && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center bg-black/20">
            <Button
              className="pointer-events-auto h-16 w-16 rounded-full p-0 !text-heading-2"
              aria-label={`Play ${title}`}
              onClick={() => {
                void video.current?.play().catch(() => setFailed(true));
              }}
              icon={<PlayCircleFilled aria-hidden="true" />}
            />
          </div>
        )}
      </div>
      {failed && (
        <Alert
          type="warning"
          message="Unable to play this video in your browser."
          description={
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-body-sm text-navy-500 underline"
            >
              Open the video directly
            </a>
          }
        />
      )}
    </div>
  );
}
