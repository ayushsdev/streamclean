(function () {
  "use strict";

  const TAG = "[MaxAdSkipper]";
  let adBreaks = [];
  let monitorInterval = null;
  let lastSeekTime = 0;
  const SEEK_COOLDOWN = 2000;
  const POLL_INTERVAL = 500;

  // --- Listen for ad break data from page-context interceptor ---

  window.addEventListener("message", function (event) {
    if (event.source !== window) return;
    if (event.data?.type === "MAX_AD_SKIPPER_BREAKS") {
      adBreaks = event.data.adBreaks;
      console.log(TAG, "Ad breaks loaded:", adBreaks);
      startVideoMonitor();
    }
  });

  // --- Video monitor — poll currentTime and seek past ads ---

  function startVideoMonitor() {
    if (monitorInterval) return;
    monitorInterval = setInterval(checkAndSkip, POLL_INTERVAL);
    console.log(TAG, "Video monitor started.");
  }

  function stopVideoMonitor() {
    if (monitorInterval) {
      clearInterval(monitorInterval);
      monitorInterval = null;
    }
  }

  function checkAndSkip() {
    const video = document.querySelector("video");
    if (!video || video.paused) return;

    const now = Date.now();
    if (now - lastSeekTime < SEEK_COOLDOWN) return;

    const t = video.currentTime;
    for (const ab of adBreaks) {
      if (t >= ab.start && t < ab.end) {
        const target = ab.end + 0.1;
        console.log(
          TAG,
          `Ad break detected at ${t.toFixed(2)}s. Seeking to ${target.toFixed(2)}s`
        );
        video.currentTime = target;
        lastSeekTime = Date.now();
        return;
      }
    }
  }

  // --- Skip button fallback ---

  function setupSkipButtonObserver() {
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        for (const node of m.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          const btn =
            node.matches?.('[data-testid="player-ux-skip-button"]')
              ? node
              : node.querySelector?.('[data-testid="player-ux-skip-button"]');
          if (btn && btn.offsetParent !== null) {
            console.log(TAG, "Skip button appeared — clicking.");
            btn.click();
          }
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  // --- Ad overlay fallback ---

  function setupAdOverlayObserver() {
    const AD_SELECTORS = [
      '[data-testid="ad-ui"]',
      '[class*="AdBreak"]',
      '[class*="ad-break"]',
    ];

    const observer = new MutationObserver(() => {
      if (adBreaks.length > 0) return;

      for (const sel of AD_SELECTORS) {
        const el = document.querySelector(sel);
        if (el && el.offsetParent !== null) {
          const video = document.querySelector("video");
          if (video && !video.paused) {
            const now = Date.now();
            if (now - lastSeekTime < SEEK_COOLDOWN) return;
            console.log(TAG, "Ad overlay detected — seeking +60s.");
            video.currentTime += 60;
            lastSeekTime = Date.now();
          }
          return;
        }
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  // --- SPA navigation reset ---

  function setupSPANavigationWatcher() {
    let lastHref = location.href;
    const observer = new MutationObserver(() => {
      if (location.href !== lastHref) {
        console.log(TAG, "Navigation detected — resetting.");
        lastHref = location.href;
        adBreaks = [];
        stopVideoMonitor();
        lastSeekTime = 0;
      }
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  }

  // --- Bootstrap ---

  setupSkipButtonObserver();
  setupAdOverlayObserver();
  setupSPANavigationWatcher();
  console.log(TAG, "Initialized. Waiting for playbackInfo...");
})();
