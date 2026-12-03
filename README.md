# TrendPilot

A standalone, local-first creator studio. Trend examples are illustrative; no social accounts, external APIs, remote file uploads, or live trend sources are connected. Drafts and preferences are stored in the visitor's browser.

## Video creation

The renderer creates animated text-based motion graphics in the browser; it does not generate footage or automatically synthesize speech. This build lets you upload an audio voiceover or record one from your microphone. During recording, use **Mark next beat** as you begin each new script line for closer caption timing. Uploaded audio uses line-length timing as an estimate.

The exported WebM can mix the voiceover with the optional original instrumental soundtrack, with separate voice and music volume controls. If the voiceover is longer than the selected duration, the export extends to fit it, up to 60 seconds. The app processes audio locally in the browser. Voiceover audio is held in memory only, is not uploaded, and is not saved with a draft; select or record it again after reloading the app.

Microphone recording requires a secure page (HTTPS or localhost) and the visitor's permission. If recording is unavailable, upload an audio file instead. No AI voice provider or social-account connection is included.

## GitHub Pages

The app shell is designed for static hosting from the root folder. The service worker cache was bumped for this voiceover build.

## Install on mobile

Open the HTTPS site in a supported mobile browser and choose **Install app** or **Add to Home Screen** from the browser menu. On Android, TrendPilot also shows an **Install app** button when the browser makes its install prompt available. On iPhone/iPad, use Safari's Share menu and choose **Add to Home Screen**.

The app shell is cached for offline reopening after the first successful load. Browser-stored drafts remain on the same device and are not synced or included in the cache.
