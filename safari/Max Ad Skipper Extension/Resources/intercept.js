(function () {
  "use strict";

  const TAG = "[MaxAdSkipper:page]";
  const originalFetch = window.fetch;

  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url || "";
      if (url.includes("/playback/v1/playbackInfo")) {
        const clone = response.clone();
        clone.json().then(parsePlaybackInfo).catch(() => {});
      }
    } catch (_) {}
    return response;
  };

  function parsePlaybackInfo(data) {
    const timeline = data?.ssaiInfo?.forecastTimeline;
    if (!timeline || !Array.isArray(timeline)) {
      console.log(TAG, "No forecastTimeline found.");
      return;
    }

    const starts = new Map();
    const breaks = [];

    for (const entry of timeline) {
      const schema = entry.event?.schema;
      const action = entry.event?.action;
      const streamPos = entry.time?.streamPosition;
      const breakIndex = entry.event?.adBreakIndex;

      if (schema !== "adBreak" || breakIndex == null || streamPos == null)
        continue;

      if (action === "start") {
        starts.set(breakIndex, streamPos);
      } else if (action === "complete") {
        const startPos = starts.get(breakIndex);
        if (startPos != null && streamPos > startPos) {
          breaks.push({ start: startPos, end: streamPos });
          starts.delete(breakIndex);
        }
      }
    }

    if (breaks.length > 0) {
      console.log(TAG, "Ad breaks extracted:", breaks);
      window.postMessage(
        { type: "MAX_AD_SKIPPER_BREAKS", adBreaks: breaks },
        "*"
      );
    } else {
      console.log(TAG, "No ad breaks found in timeline.");
    }
  }

  console.log(TAG, "Fetch interceptor installed.");
})();
