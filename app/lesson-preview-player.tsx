"use client";

import { useState } from "react";
import type { PreviewMedia } from "./preview-media";

export default function LessonPreviewPlayer({ media, title, poster }: { media: PreviewMedia; title: string; poster: string | null }) {
  const [started, setStarted] = useState(false);
  const image = (media.type === "embed" && media.thumbnailUrl) || poster || undefined;

  if (media.type === "video") {
    return <video className="preview-media" src={media.url} controls playsInline preload="metadata" poster={image} aria-label={title} />;
  }

  return started ? (
    <>
      <iframe
        className="preview-media"
        src={media.url}
        title={title}
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        ref={(frame) => frame?.focus()}
      />
      <a className="preview-open-external" href={media.watchUrl} target="_blank" rel="noopener noreferrer">افتح الفيديو في نافذة جديدة</a>
    </>
  ) : (
    <button
      className="preview-media preview-play"
      type="button"
      onClick={() => setStarted(true)}
      aria-label={`شغّل الدرس: ${title}`}
      style={image ? { backgroundImage: `url(${JSON.stringify(image)})` } : undefined}
    >
      <span aria-hidden="true">▶</span>
      <b>شغّل الدرس</b>
    </button>
  );
}
