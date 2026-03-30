# Max Ad Skipper — Chrome Extension Plan

## Context

Building an unpacked Chrome extension (Manifest V3) that automatically skips ads on Max (HBO Max) at `max.com` and `play.hbomax.com`. HAR analysis confirmed Max uses **SSAI (server-side ad insertion)** — ads are baked into the DASH manifest served from `akm.prd.media.h264.io`, the same CDN as content. Blocking the CDN would break playback. However, the `playbackInfo` API response includes `ssaiInfo.forecastTimeline` with exact stream positions for every ad break, which we can use to seek past them.

---

## File Structure

```
max-ad-skipper/
├── manifest.json
├── rules.json       ← declarativeNetRequest blocking rules
├── content.js       ← fetch intercept + video seek logic
└── background.js    ← minimal service worker (lifecycle only)
```

---

## Layer 1: `rules.json` — Block Ad Tracking

Block all ad tracking/scheduling domains via `declarativeNetRequest`. These don't affect video playback since the ad video is already in the SSAI stream.

Domains to block:
- `2ecd5.v.fwmrm.net`, `user-sync.fwmrm.net` (FreeWheel scheduler + beacons)
- `pubads.g.doubleclick.net`, `ad.doubleclick.net` (Google ad targeting)
- `pagead2.googlesyndication.com`, `tpc.googlesyndication.com`
- `dt.adsafeprotected.com`, `fw.adsafeprotected.com`, `jsconfig.adsafeprotected.com`, `static.adsafeprotected.com` (AdSafe/IAS)
- `ag.innovid.com`, `rtr.innovid.com`
- `pi.ispot.tv`
- `sync-tm.everesttech.net` (The Trade Desk)
- `enduser.adsrvr.org`, `vam-bid.adsrvr.org`
- `events.brightline.tv`, `services.brightline.tv`
- `apps.rokt.com`, `pippio.com`, `pix.pub`

Rule format: `{ "urlFilter": "||domain^", "action": { "type": "block" }, "resourceTypes": [...] }` — omit `"media"` type to avoid breaking CDN video segments.

---

## Layer 2: `content.js` — Ad Break Skipping (Primary Logic)

**Runs at `document_start`** (before Max player JS loads).

### Step 1: Intercept `window.fetch`
Monkey-patch `window.fetch` before player code runs. When a request to `/playback/v1/playbackInfo` is intercepted, clone the response and parse `ssaiInfo.forecastTimeline` to extract ad break positions:

```js
adBreaks = [{ start: 0, end: 38.038 }, { start: 782.748, end: 797.748 }]
```

Timeline entries: match `schema === 'adBreak'` + `action === 'start'`/`'complete'` pairs, using `streamPosition` (not `contentPosition`) since `video.currentTime` counts stream time.

### Step 2: Video Monitor (500ms poll)
Once adBreaks is populated, poll `video.currentTime` every 500ms. If `currentTime` falls within an ad break window, seek to `end + 0.1s`. Use a 2-second cooldown after each seek to prevent oscillation.

### Step 3: Skip Button Fallback (MutationObserver)
Watch for `button[data-testid="player-ux-skip-button"]` appearing in the DOM and auto-click it. Covers dynamic ad insertions not in the forecast.

### Step 4: Ad Overlay Fallback
Watch for ad overlay selectors (`[data-testid="ad-ui"]`, `[class*="AdBreak"]`, etc.). If overlay appears without adBreaks data, seek forward aggressively by 60s as last resort.

### Step 5: SPA Navigation Reset
Max is a React SPA. Watch `location.href` changes via MutationObserver. On navigation, clear `adBreaks` and reset monitors so fresh `playbackInfo` data is used for the new video.

---

## Layer 3: `background.js` — Minimal Service Worker

Only handles `chrome.runtime.onInstalled` lifecycle. All blocking is static via `rules.json`; all skip logic lives in `content.js`.

---

## `manifest.json` Key Config

```json
{
  "manifest_version": 3,
  "permissions": ["declarativeNetRequest", "scripting", "storage"],
  "host_permissions": ["*://*.max.com/*", "*://*.hbomax.com/*", "*://*.discomax.com/*", "...ad domains..."],
  "declarative_net_request": { "rule_resources": [{ "id": "block_ad_domains", "path": "rules.json" }] },
  "content_scripts": [{ "matches": ["*://*.max.com/*", "*://play.hbomax.com/*"], "js": ["content.js"], "run_at": "document_start" }],
  "background": { "service_worker": "background.js" }
}
```

---

## How It Works End-to-End

1. Player fetches SSAI DASH manifest from `h264.io` → not blocked, loads normally
2. Player calls `POST /playbackInfo` → fetch interceptor extracts ad break schedule
3. `video.currentTime` hits `0s` → seek to `38.138s` → pre-roll skipped
4. FreeWheel tracking calls → blocked by `rules.json`
5. Mid-roll at `782.748s` → seek to `797.848s` → mid-roll skipped

---

## Loading & Testing

1. `chrome://extensions/` → Enable Developer mode → Load unpacked → select `max-ad-skipper/`
2. Open `max.com`, play any episode, open DevTools console
3. Expected logs:
   ```
   [MaxAdSkipper] Ad breaks loaded: [{start: 0, end: 38.038}, ...]
   [MaxAdSkipper] Ad break detected at 0.51s. Seeking to 38.138s
   ```
4. Network tab: filter `fwmrm.net` → all requests show as blocked
