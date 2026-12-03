export type PreviewMedia =
  | { type: "video"; url: string }
  | { type: "embed"; url: string; watchUrl: string; thumbnailUrl?: string };

export function getPreviewMedia(value: string): PreviewMedia | null {
  let source: URL;
  try {
    source = new URL(value);
  } catch {
    return null;
  }

  if (source.protocol !== "https:" || source.username || source.password) return null;

  const parts = source.pathname.split("/").filter(Boolean);
  const host = source.hostname;
  let videoId: string | null | undefined;
  if (host === "youtu.be") videoId = parts[0];
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(host)) {
    if (parts[0] === "watch") videoId = source.searchParams.get("v");
    if (parts[0] === "embed" || parts[0] === "shorts") videoId = parts[1];
  }

  if (videoId && /^[\w-]{11}$/.test(videoId)) {
    return {
      type: "embed",
      url: "https://www.youtube-nocookie.com/embed/" + videoId + "?autoplay=1",
      watchUrl: "https://www.youtube.com/watch?v=" + videoId,
      thumbnailUrl: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    };
  }

  const isVimeoPlayer = host === "player.vimeo.com" && parts[0] === "video";
  const vimeoId = isVimeoPlayer ? parts[1] : ["vimeo.com", "www.vimeo.com"].includes(host) ? parts[0] : null;
  if (vimeoId && /^\d+$/.test(vimeoId)) {
    const clip = new URL("https://player.vimeo.com/video/" + vimeoId);
    clip.searchParams.set("autoplay", "1");
    const privacyId = isVimeoPlayer ? source.searchParams.get("h") : parts[1];
    const privatePath = privacyId && /^[a-z0-9]+$/i.test(privacyId) ? privacyId : null;
    if (privatePath) clip.searchParams.set("h", privatePath);
    return { type: "embed", url: clip.href, watchUrl: "https://vimeo.com/" + vimeoId + (privatePath ? "/" + privatePath : "") };
  }

  if (/\.(mp4|webm|og[gv])$/i.test(source.pathname)) return { type: "video", url: source.href };
  return null;
}
