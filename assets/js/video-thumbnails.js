(() => {
  "use strict";

  const channels = {
    akane: {
      playlist: "UULFKq6TM9RgIOD_G0y60uECCA",
      label: "更科朱音の最新動画"
    },
    ws: {
      playlist: "UULFZMHOX-lMpAG3DbKSsgy42w",
      label: "ヴァイスシュヴァルツ部の最新動画"
    }
  };

  // YouTube's official oEmbed endpoint supports playlist URLs and CORS.
  // The normal-video uploads playlist supplies its newest video's thumbnail.
  // https://oembed.com/providers.json
  async function getMetadata(url) {
    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("url", url);
    endpoint.searchParams.set("format", "json");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    try {
      const response = await fetch(endpoint.href, {
        mode: "cors",
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal
      });
      if (!response.ok) throw new Error("YouTube metadata unavailable");
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  function videoIdFromThumbnail(value) {
    const url = new URL(value);
    if (url.protocol !== "https:" || !/^i\d*\.ytimg\.com$/.test(url.hostname)) {
      throw new Error("Unexpected YouTube thumbnail host");
    }
    const match = url.pathname.match(/^\/vi(?:_webp)?\/([A-Za-z0-9_-]{11})\//);
    if (!match) throw new Error("YouTube video ID unavailable");
    return match[1];
  }

  function preloadImage(url) {
    return new Promise((resolve, reject) => {
      const preview = new Image();
      const timeout = setTimeout(() => finish(false), 5000);
      function finish(ok) {
        clearTimeout(timeout);
        preview.onload = null;
        preview.onerror = null;
        if (ok) resolve(url);
        else reject(new Error("Thumbnail unavailable"));
      }
      // Some unavailable high-resolution thumbnails return a tiny placeholder.
      preview.onload = () => finish(preview.naturalWidth >= 480);
      preview.onerror = () => finish(false);
      preview.src = url;
    });
  }

  async function thumbnailFor(videoId) {
    const base = "https://i.ytimg.com/vi/" + videoId + "/";
    try {
      return await preloadImage(base + "maxresdefault.jpg");
    } catch {
      return await preloadImage(base + "hqdefault.jpg");
    }
  }

  async function updateLatest(card) {
    const channel = channels[card.dataset.youtubeLatest];
    const image = card.querySelector("img");
    if (!channel || !image) return;

    card.dataset.latestState = "loading";
    try {
      const playlistUrl = "https://www.youtube.com/playlist?list=" + channel.playlist;
      const playlist = await getMetadata(playlistUrl);
      const videoId = videoIdFromThumbnail(playlist.thumbnail_url);
      const watchUrl = "https://www.youtube.com/watch?v=" + videoId;
      const [thumbnail, video] = await Promise.all([
        thumbnailFor(videoId),
        getMetadata(watchUrl).catch(() => null)
      ]);
      const title = typeof video?.title === "string" && video.title.trim()
        ? video.title.trim()
        : channel.label;

      // Update the image and destination together after the new image loads.
      card.href = watchUrl;
      image.src = thumbnail;
      image.alt = title + "のサムネイル";
      card.setAttribute("aria-label", title + "をYouTubeで見る");
      card.dataset.latestState = "ready";
    } catch {
      // Keep the matching image and link provided in the HTML if offline.
      card.dataset.latestState = "fallback";
    }
  }

  document.querySelectorAll("a[data-youtube-latest]").forEach(updateLatest);
})();
