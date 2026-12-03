import assert from "node:assert/strict";
import test from "node:test";
import { getPreviewMedia } from "../app/preview-media.ts";

test("public lesson links use the matching video or embed player", () => {
  assert.deepEqual(getPreviewMedia("https://cdn.example.test/lesson.webm?version=2"), {
    type: "video",
    url: "https://cdn.example.test/lesson.webm?version=2",
  });
  assert.deepEqual(getPreviewMedia("https://www.youtube.com/watch?v=AbCdEfGhI12"), {
    type: "embed",
    url: "https://www.youtube-nocookie.com/embed/AbCdEfGhI12?autoplay=1",
    watchUrl: "https://www.youtube.com/watch?v=AbCdEfGhI12",
    thumbnailUrl: "https://i.ytimg.com/vi/AbCdEfGhI12/hqdefault.jpg",
  });
  assert.deepEqual(getPreviewMedia("https://vimeo.com/123456/9abc"), {
    type: "embed",
    url: "https://player.vimeo.com/video/123456?autoplay=1&h=9abc",
    watchUrl: "https://vimeo.com/123456/9abc",
  });
});

test("public previews skip unplayable and insecure links", () => {
  for (const url of [
    "http://example.test/lesson.mp4",
    "https://youtube.com.example.test/watch?v=AbCdEfGhI12",
    "https://www.youtube.com/",
    "https://example.test/article",
  ]) {
    assert.equal(getPreviewMedia(url), null);
  }
});
