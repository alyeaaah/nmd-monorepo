import { useRef, useState } from "react";
import { PlayCircleFilled } from "@ant-design/icons";
import { Alert } from "antd";
import { Button } from "@repo/ui";
import { parseVideoUrl } from "@repo/shared-schema";

function OpenVideoLink({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-body-sm text-navy-500 underline"
    >
      Open the video directly
    </a>
  );
}

/**
 * Plays a premium video: YouTube and public Google Drive links through the
 * provider's embed player, direct video files in a native <video>.
 */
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
  const source = parseVideoUrl(url);

  if (!source) {
    return (
      <Alert
        type="warning"
        message="This video link is not supported."
        description={<OpenVideoLink href={url} />}
      />
    );
  }

  if (source.kind !== "file") {
    return (
      <div className="grid gap-2">
        <div className="overflow-hidden rounded-lg bg-gray-darkCharcoal">
          <iframe
            key={id}
            src={source.embedUrl}
            title={title}
            className="block aspect-video w-full border-0"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        {source.kind === "gdrive" ? (
          // Drive only plays files shared as "Anyone with the link".
          <p className="m-0 text-caption text-gray-captionGray">
            Video not loading? <OpenVideoLink href={source.watchUrl} />
          </p>
        ) : null}
      </div>
    );
  }

  return <NativeVideoPlayer id={id} title={title} url={source.url} poster={poster} />;
}

function NativeVideoPlayer({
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
          description={<OpenVideoLink href={url} />}
        />
      )}
    </div>
  );
}
