import assert from "node:assert/strict";
import { test } from "node:test";
import { parseVideoUrl } from "@repo/shared-schema";
import {
  defaultPremiumContentFormValues,
  premiumContentFormSchema,
  toCreatePremiumContentRequest,
} from "../src/pages/premium-contents/premiumContentFormSchema";

const youtubeEmbed =
  "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0";

test("YouTube links in their common shapes embed the same video", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com/watch?v=dQw4w9WgXcQ&t=42s",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
  ]) {
    const source = parseVideoUrl(url);
    assert.equal(source?.kind, "youtube", url);
    assert.equal(
      source?.kind === "youtube" ? source.embedUrl : null,
      youtubeEmbed,
      url,
    );
  }
});

test("public Google Drive links embed the Drive preview player", () => {
  const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
  for (const url of [
    `https://drive.google.com/file/d/${id}/view?usp=sharing`,
    `https://drive.google.com/file/d/${id}/preview`,
    `https://drive.google.com/file/d/${id}`,
    `https://drive.google.com/open?id=${id}`,
    `https://drive.google.com/uc?id=${id}&export=download`,
  ]) {
    const source = parseVideoUrl(url);
    assert.equal(source?.kind, "gdrive", url);
    assert.equal(
      source?.kind === "gdrive" ? source.embedUrl : null,
      `https://drive.google.com/file/d/${id}/preview`,
      url,
    );
  }
});

test("direct video files still play; other links are rejected", () => {
  assert.equal(
    parseVideoUrl("https://res.cloudinary.com/demo/video/upload/clip.mp4")?.kind,
    "file",
  );
  for (const url of [
    "",
    "not a url",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=short",
    "https://www.youtube.com/channel/UC123",
    "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp",
    "https://vimeo.com/123456",
    "https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ",
    "javascript:alert(1)",
  ]) {
    assert.equal(parseVideoUrl(url), null, url);
  }
});

test("the form rejects unsupported video links and sends information", () => {
  const video = {
    ...defaultPremiumContentFormValues,
    type: "VIDEO" as const,
    title: "PCI update",
    information: "  Recorded at the 2026 cardiology summit.  ",
  };
  const rejected = premiumContentFormSchema.safeParse({
    ...video,
    videoUrl: "https://vimeo.com/123456",
  });
  assert.equal(rejected.success, false);
  assert.match(
    rejected.success ? "" : rejected.error.issues[0]!.message,
    /YouTube link or a public Google Drive/,
  );

  const values = premiumContentFormSchema.parse({
    ...video,
    videoUrl: "https://youtu.be/dQw4w9WgXcQ",
  });
  const request = toCreatePremiumContentRequest(values, "DRAFT");
  assert.equal(request.information, "Recorded at the 2026 cardiology summit.");
  assert.equal(request.videoUrl, "https://youtu.be/dQw4w9WgXcQ");
});
