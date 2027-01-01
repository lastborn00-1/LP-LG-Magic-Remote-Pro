# LP LG Magic Remote Pro

**By Loopvora Technologies**

A mobile-first, installable Progressive Web Application (PWA) built specifically for the **2020 LG UN73006LA (webOS 5.x)** and extensible to other LG webOS televisions over local Wi-Fi.

- **Live Demo (GitHub Pages):** https://lastborn00-1.github.io/LP-LG-Magic-Remote-Pro/
- **No cloud backend · No Firebase · No paid APIs · Zero subscription dependencies**
- Communicates directly from your phone/browser to the TV using LG's **SSAP WebSocket protocol** (`ws://<TV_IP>:3000` or `wss://<TV_IP>:3001`) and `getPointerInputSocket` line-based frames.

See [`docs/lg-un73006la-compatibility.md`](docs/lg-un73006la-compatibility.md) for the complete button-by-button compatibility matrix.

## Features

- **4 Remote Modes:** Full Remote (AN-MR20GA layout), **Couch Gesture Mode** (eyes-free swipe + edge volume drag), **Magic Pointer** (touchpad w/ velocity acceleration + Air Mouse gyroscope), and **Virtual Keyboard** (native input + Live Sync + recent query history).
- **Phone Voice-to-Text Input:** Uses Web Speech API to dictate directly into TV search fields (disclosed as speech-to-text, not proprietary Bluetooth RF audio).
- **Live Apps, Inputs, Channels & Scenes:** Dynamic app/input/channel discovery, pin favorite apps to the remote, multi-step **Scenes/Macros**, Sound Output switcher, Screen Off (audio-only) toggle, Sleep Timer, URL Cast (`share_target`), and TV Toast alerts.
- **Channel Dial Buffer & Quick Access:** Live `CH` dial readout on digit taps and customizable hold-to-launch Quick Access on digits `1–9`.
- **Reliability & Multi-TV:** Instant resume on phone unlock (`visibilitychange`), Keep Screen Awake (`Wake Lock`), desktop keyboard shortcuts, per-TV Volume Safety Cap, live **Capability Auto-Probe**, JSON Backup Export/Import, and sanitized SSAP wire logs (`client-key` automatically redacted).
- **Real Installable PWA:** PNG icons (`192`, `512`, `apple-touch-icon`), offline app-shell Service Worker, and GitHub Pages subpath compatibility.

## Testing on Phone via GitHub Pages (HTTPS)

Because GitHub Pages serves over **HTTPS**:
1. Modern mobile browsers allow **PWA install** and **iOS Air Mouse gyroscope permissions** directly.
2. Insecure `ws://` connections are blocked by HTTPS mixed-content policy. In **Connect TV**, keep protocol set to **`wss://` (Port `3001`)** and tap the **"Open TV certificate page once"** link to accept LG's self-signed TV certificate once in your phone browser.
3. For older webOS 5.x TVs where you prefer plaintext `ws://:3000`, run the app over local HTTP (`npm run dev -- --host`) or use the optional local bridge below.

## Optional Local LAN Companion Bridge

Run the zero-cloud Node.js helper on a PC or Raspberry Pi on your home Wi-Fi to unlock:
- Real UDP **Wake-on-LAN** power-on packets (`POST /api/wol`)
- Real UDP **SSDP auto-discovery** (`GET /api/discover`)
- Private-LAN **WebSocket relay** (`/ws?target=ws://<TV_IP>:3000`)

```bash
npm run bridge
```

Then enter `http://<YOUR_PC_LAN_IP>:3010` under **Settings → Optional Local Companion Bridge**.

## Development & Verification

```bash
npm install
npm test      # Unit + real WebSocket SSAP integration tests against mock UN73006LA
npm run build # TypeScript check + Vite production bundle
npm run lint  # Oxlint
npm run dev   # Local dev server (binds 0.0.0.0)
```
