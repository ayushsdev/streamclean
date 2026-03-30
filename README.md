# Max Ad Skipper

A browser extension that automatically skips ads on [Max](https://max.com) (formerly HBO Max). Works on both **Chrome** and **Safari**.

Max uses server-side ad insertion (SSAI) — ads are stitched directly into the video stream, so traditional ad blockers can't help. This extension intercepts the playback API response to get the exact timestamps of every ad break, then seeks past them automatically.

## How It Works

1. **Fetch Intercept** — Hooks into `window.fetch` (in the page context) to intercept `/playback/v1/playbackInfo` responses, extracting the `ssaiInfo.forecastTimeline` which contains precise stream positions for every ad break.
2. **Auto-Seek** — Polls `video.currentTime` every 500ms. When playback enters an ad break window, it seeks to the end of the break.
3. **Skip Button Fallback** — Watches for Max's native skip button (`player-ux-skip-button`) appearing in the DOM and auto-clicks it.
4. **Ad Overlay Fallback** — If no timeline data is available but an ad overlay is detected, seeks forward 60s as a last resort.
5. **Ad Tracker Blocking** — Blocks requests to 21 ad tracking/analytics domains (FreeWheel, DoubleClick, IAS, Innovid, etc.) via `declarativeNetRequest` rules. These don't affect playback since the ad video is baked into the stream.
6. **SPA-Aware** — Resets state on navigation so each new video gets fresh ad break data.

## Installation

### Chrome

1. Clone this repo
2. Go to `chrome://extensions/`
3. Enable **Developer mode** (top right)
4. Click **Load unpacked** and select the repo root folder

### Safari (macOS)

1. Clone this repo
2. Open `safari/Max Ad Skipper.xcodeproj` in Xcode
3. Build and run the project (Cmd+R)
4. Open **Safari > Settings > Extensions**
5. Enable **Max Ad Skipper**
6. Grant it permission for `max.com`

> **Note:** Safari requires the extension to be wrapped in a native macOS app. The Xcode project in `safari/` handles this. You need Xcode installed to build it.

## Project Structure

```
max-ad-skipper/
├── manifest.json       # Extension manifest (Manifest V3)
├── intercept.js        # Fetch interceptor (runs in page context via "world": "MAIN")
├── content.js          # Video monitor + DOM observers (runs in content script context)
├── background.js       # Minimal service worker (lifecycle only)
├── rules.json          # declarativeNetRequest rules to block ad tracking domains
├── safari/             # Safari Web Extension (Xcode project)
│   ├── Max Ad Skipper.xcodeproj/
│   ├── Max Ad Skipper/                  # Host app (Swift)
│   └── Max Ad Skipper Extension/
│       ├── Resources/                   # Extension files (copies of root)
│       │   ├── manifest.json
│       │   ├── intercept.js
│       │   ├── content.js
│       │   ├── background.js
│       │   └── rules.json
│       └── SafariWebExtensionHandler.swift
└── PLAN.md             # Technical design document
```

## Domains Blocked

Ad tracking and analytics domains blocked by `rules.json` (video playback is unaffected):

| Domain | Service |
|--------|---------|
| `2ecd5.v.fwmrm.net`, `user-sync.fwmrm.net` | FreeWheel (ad scheduler + beacons) |
| `pubads.g.doubleclick.net`, `ad.doubleclick.net` | Google ad targeting |
| `pagead2.googlesyndication.com`, `tpc.googlesyndication.com` | Google syndication |
| `dt/fw/jsconfig/static.adsafeprotected.com` | IAS / AdSafe |
| `ag/rtr.innovid.com` | Innovid |
| `pi.ispot.tv` | iSpot.tv |
| `sync-tm.everesttech.net` | The Trade Desk |
| `enduser/vam-bid.adsrvr.org` | The Trade Desk |
| `events/services.brightline.tv` | Brightline |
| `apps.rokt.com`, `pippio.com`, `pix.pub` | Other ad tech |

## Troubleshooting

Open the browser's developer console while playing a video on max.com. You should see:

```
[MaxAdSkipper:page] Fetch interceptor installed.
[MaxAdSkipper] Initialized. Waiting for playbackInfo...
[MaxAdSkipper:page] Ad breaks extracted: [{start: 0, end: 38.038}, ...]
[MaxAdSkipper] Ad breaks loaded: [{start: 0, end: 38.038}, ...]
[MaxAdSkipper] Video monitor started.
[MaxAdSkipper] Ad break detected at 0.51s. Seeking to 38.14s
```

If you don't see the "Fetch interceptor installed" message, the extension may not have permission to run on the page — check your browser's extension settings.

## Updating Safari After Changes

If you modify the Chrome extension files (root directory), copy the changed files into `safari/Max Ad Skipper Extension/Resources/` and rebuild in Xcode. Alternatively, re-run the converter:

```sh
xcrun safari-web-extension-converter . \
  --project-location /tmp/safari-rebuild \
  --app-name "Max Ad Skipper" \
  --bundle-identifier com.maxadskipper.safari \
  --swift --macos-only --copy-resources --no-open --force
```

## License

MIT
