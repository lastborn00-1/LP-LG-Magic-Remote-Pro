# LG UN73006LA Technical Compatibility Matrix & Architecture

**Target Device:** LG UN73006LA (2020 4K UHD Series, 43"/49"/50"/55"/65")  
**Expected OS:** LG webOS 5.x (verified dynamically via `hello` & `com.webos.service.update/getCurrentSWInformation` once paired)  
**Physical Reference Remote:** LG Magic Remote (AN-MR20GA family — *note: no reference photo file was staged in the workspace; layout follows the standard 2020 AN-MR20GA button hierarchy specified in the project brief*)  
**Primary Protocol:** LG webOS SSAP (Second Screen Application Protocol) over WebSocket  
- Plaintext LAN WebSocket: `ws://<TV_IP>:3000` (supported on webOS 5.x and compatible with HTTP/localhost PWA origins without self-signed TLS prompts)  
- TLS WebSocket: `wss://<TV_IP>:3001` (required on newer 2023+/webOS 23–26 firmware; uses LG's private self-signed PKI cert, so browsers require one-time manual cert trust via `https://<TV_IP>:3001` before `wss://` connects)  
- Pointer/Button Socket: secondary WebSocket URL returned by `ssap://com.webos.service.networkinput/getPointerInputSocket`, using line-delimited text frames (`type:button`, `type:move`, `type:click`, `type:scroll`).

---

## Classification Legend

1. **Directly supported** — Documented/standard SSAP endpoint or PointerInputSocket frame supported on webOS 5.x.
2. **Supported through an alternative command** — No dedicated single SSAP method; achieved via button key frame, app launch, keyboard injection, or composite command.
3. **Requires additional implementation** — Possible only with extra browser APIs, permissions, or user-side setup (e.g., iOS motion permission, HTTPS cert trust, SpeechRecognition).
4. **Requires infrared or Bluetooth hardware** — Physical remote uses IR or Bluetooth RF not exposed to local network WebSocket clients.
5. **Not available through the documented interface** — Blocked by browser sandbox or absent in LG's third-party SSAP API (no cloud bypass used).
6. **Needs physical TV verification** — Endpoint/key name depends on exact firmware version, region, or connected HDMI/STB hardware.

---

## Physical Remote Button Compatibility Matrix

| Remote Section | Button / Function | Classification | SSAP / Socket Mechanism | Notes & Limitations |
|---|---|---|---|---|
| **Power** | TV Power Off | Directly supported | `ssap://system/turnOff` | Reliably powers off/standby on webOS 5.x. |
| **Power** | TV Power On | Requires additional implementation / Not available in browser alone | Wake-on-LAN (UDP magic packet) | Browsers cannot send raw UDP broadcasts. TV's MAC address is auto-read via `com.webos.service.connectionmanager/getinfo` and shown with setup instructions ("Turn On via Wi-Fi / Mobile TV On") and an optional copyable WoL command/helper info. |
| **Power** | Set-Top Box (STB) Power | Requires infrared or Bluetooth hardware | — (Universal Control IR/CEC) | Physical Magic Remote sends IR blaster/RF signals to external STB. No public SSAP endpoint directly targets arbitrary STB power unless exposed via HDMI-CEC. |
| **Numeric Keypad** | Digits `0`–`9` | Supported through an alternative command | PointerSocket `type:button\nname:0`..`9` | Also used for Quick Access long-press where TV interprets button hold. |
| **Numeric Keypad** | `LIST` (Channel List) | Supported through an alternative command | PointerSocket `type:button\nname:LIST` (fallback: `ssap://tv/getChannelList` UI) | On-screen channel list key; app also provides a live in-app Channel Browser when `getChannelList` returns channels. |
| **Numeric Keypad** | `...` (More Actions / AD-SAP menu) | Supported through an alternative command | PointerSocket `type:button\nname:INFO` / `MORE` / `AD` / `MENU` | Key label behavior varies by active app/region on webOS 5.x. Needs physical verification on UN73006LA. |
| **Volume** | Volume Up | Directly supported | `ssap://audio/volumeUp` (fallback: `VOLUMEUP` button) | Real-time level tracked via `ssap://audio/getVolume` subscription. |
| **Volume** | Volume Down | Directly supported | `ssap://audio/volumeDown` (fallback: `VOLUMEDOWN` button) | Supports hold-to-repeat with safe throttle (≥ 75 ms). |
| **Volume** | Mute / Unmute | Directly supported | `ssap://audio/setMute` (`{ mute: boolean }`) | Queries/tracks current mute state before toggling. |
| **Volume** | Set Exact Volume Slider | Directly supported | `ssap://audio/setVolume` (`{ volume: number }`) | Only active when TV reports speaker/ARC volume support. |
| **Channel** | Channel Up | Directly supported | `ssap://tv/channelUp` (fallback: `CHANNELUP` button) | Effective on Live TV / tuner input. |
| **Channel** | Channel Down | Directly supported | `ssap://tv/channelDown` (fallback: `CHANNELDOWN` button) | Effective on Live TV / tuner input. |
| **Channel** | Direct Channel Jump | Directly supported | `ssap://tv/openChannel` (`{ channelId }` / `{ channelNumber }`) | Available from the in-app Channel Browser once `getChannelList` responds. |
| **Microphone** | LG ThinQ Voice Assistant (native audio stream) | Requires infrared or Bluetooth hardware / Not available through documented interface | — | The original AN-MR20GA streams raw compressed audio over Bluetooth RF to LG's voice pipeline. SSAP has no third-party raw audio stream endpoint. |
| **Microphone** | Voice-to-Text Search / Typing | Supported through an alternative command / Requires additional implementation | Web Speech API (`SpeechRecognition`) → `ssap://com.webos.service.ime/insertText` | Uses the phone's microphone for local speech-to-text and transmits the text into the TV's active input field (explicitly labeled as Phone Speech-to-Text, not native LG ThinQ voice). |
| **Navigation** | Up / Down / Left / Right | Directly supported | PointerSocket `type:button\nname:UP|DOWN|LEFT|RIGHT` | Requires `getPointerInputSocket` & `CONTROL_MOUSE_AND_KEYBOARD` permission. |
| **Navigation** | OK / Wheel Center Click | Directly supported | PointerSocket `ENTER` (and `type:click` in Pointer Mode) | Distinguishes D-pad confirm (`ENTER`) vs on-screen cursor click (`type:click`). |
| **Navigation** | Magic Wheel Scroll Up / Down | Directly supported | PointerSocket `type:scroll\ndx:0\ndy:±N` | Works in webOS browser, menus, and scrollable apps. |
| **Navigation** | Back | Directly supported | PointerSocket `type:button\nname:BACK` | Standard webOS back navigation. |
| **Navigation** | Home | Directly supported | PointerSocket `type:button\nname:HOME` | Opens the webOS 5.x launcher bar. |
| **Navigation** | Settings (Quick Settings / All Settings) | Supported through an alternative command | PointerSocket `QMENU` / `MENU` or `ssap://system.launcher/launch` (`com.palm.app.settings`) | Launches settings menu; `com.palm.app.settings` params for Picture/Sound sub-pages need physical TV verification on webOS 5.x. |
| **TV Controls** | Guide (EPG) | Supported through an alternative command | PointerSocket `type:button\nname:GUIDE` | Needs physical verification (depends on tuner/region broadcast setup). |
| **TV Controls** | Input / Source | Directly supported | `ssap://tv/getExternalInputList` + `ssap://tv/switchInput` (`{ inputId }`) + `INPUT_HUB` button | In-app source picker dynamically lists HDMI 1/2/3, Live TV, AV, etc. |
| **TV Controls** | Quick Access | Needs physical TV verification | Long-press `0`–`9` or `MENU` / app launch | Hardware remote triggers Quick Access overlay on long press of `0`; emulated hold behavior needs physical verification. |
| **TV Controls** | AD / SAP (Audio Description / Multi-audio) | Needs physical TV verification | PointerSocket `AD` / `SAP` / `CC` | Exact key acceptance varies by firmware/region (UK/EU `6LA` DVB tuner vs ATSC). |
| **TV Controls** | Subtitles / Closed Captions | Needs physical TV verification | PointerSocket `CC` | Effective only when the current broadcast/player supports subtitles. |
| **TV Controls** | Exit / Info | Directly supported | PointerSocket `EXIT` / `INFO` | Standard webOS remote button names. |
| **Shortcuts** | Netflix | Supported through an alternative command | `ssap://system.launcher/launch` (resolved from `listLaunchPoints`, fallback ID `netflix`) | ID verified dynamically against installed apps on the TV. |
| **Shortcuts** | Prime Video | Supported through an alternative command | `ssap://system.launcher/launch` (resolved from `listLaunchPoints`, fallback ID `amazon`) | ID verified dynamically against installed apps on the TV. |
| **Shortcuts** | Movies / Custom Shortcut | Supported through an alternative command | `ssap://system.launcher/launch` (user-configurable to any installed app) | Mapped to Rakuten/LG Content/Movies app if installed, or user's chosen app. |
| **Coloured Buttons** | Red / Green / Yellow / Blue | Directly supported | PointerSocket `RED` / `GREEN` / `YELLOW` / `BLUE` | Used by HbbTV, Teletext, and app-specific shortcuts. |
| **Media** | Play | Directly supported | `ssap://media.controls/play` (fallback: `PLAY` button) | Active during media playback/DLNA/apps that honor SSAP media controls. |
| **Media** | Pause | Directly supported | `ssap://media.controls/pause` (fallback: `PAUSE` button) | — |
| **Media** | Stop | Directly supported | `ssap://media.controls/stop` (fallback: `STOP` button) | — |
| **Media** | Rewind | Directly supported | `ssap://media.controls/rewind` (fallback: `REWIND` button) | — |
| **Media** | Fast Forward | Directly supported | `ssap://media.controls/fastForward` (fallback: `FASTFORWARD` button) | — |
| **Magic Pointer** | Gyroscopic Air-Mouse (Original) | Requires infrared or Bluetooth hardware (original RF) / Supported through an alternative command (SSAP) | PointerSocket `type:move\ndx:X\ndy:Y\ndown:0|1` | Original remote uses hardware IMU over Bluetooth. App replicates this using: (1) **Touchpad** deltas and (2) **Phone Gyroscope/DeviceOrientation** deltas sent over the TV's `getPointerInputSocket`. Note: relative movement only; no absolute `(x,y)` cursor readback exists in SSAP. |
| **Keyboard** | Text Entry, Enter, Backspace | Directly supported | `ssap://com.webos.service.ime/registerRemoteKeyboard`, `insertText`, `sendEnterKey`, `deleteCharacters` | Requires an editable text field to be focused on the TV. Some DRM/custom app keyboards (e.g., older Netflix UI) ignore IME injection. |
| **App Management** | List Installed Apps & Icons | Directly supported | `ssap://com.webos.applicationManager/listLaunchPoints` | Returns real app IDs, titles, and local icon URLs. |
| **App Management** | Launch / Close / Foreground App | Directly supported | `system.launcher/launch`, `system.launcher/close`, `com.webos.applicationManager/getForegroundAppInfo` | Close may be restricted for system apps. |
| **Discovery** | Automatic SSDP / mDNS Discovery | Not available through the documented browser interface | UDP multicast `239.255.255.250:1900` is blocked in standard web browsers | PWA provides manual IP entry, saved TVs list, and an optional user-initiated local subnet HTTP/WebSocket probe note. No fake discovery results are ever fabricated. |
| **Firmware Warning** | 2026 webOS 26 / fw 43.00.92+ handshake | Needs physical TV verification | Fallback unsigned manifest without legacy signature block | On UN73006LA (webOS 5.x) standard `PROMPT` pairing works cleanly; if a newer TV rejects the manifest signature, the pairing service automatically retries with an unsigned minimal manifest requesting `CONTROL_INPUT_TEXT` & `CONTROL_MOUSE_AND_KEYBOARD`. |

---

## Architecture Overview

```
src/
├── app/                     # App root, shell layout, mode state, context provider
├── components/              # Shared tactile UI primitives (Button, Dialog, StatusPill, NavBar)
├── features/
│   ├── connection/          # Saved TVs drawer/selector, manual IP modal, connection banner
│   ├── pairing/             # Native <dialog> pairing guide & authorization status
│   ├── remote/              # Full Remote (AN-MR20GA layout), D-Pad/Magic Wheel, NumPad, Color Row
│   ├── pointer/             # Touchpad canvas (1-finger move, tap, drag, 2-finger scroll) + Gyro motion
│   ├── keyboard/            # Native input sync + QWERTY/Symbols virtual keyboard
│   ├── voice/               # Web Speech API speech-to-text modal sending to TV IME
│   ├── applications/        # Installed apps grid, foreground badge, external inputs, channels
│   ├── media/               # Media transport bar & now-playing controls
│   └── settings/            # TV management, pointer/motion calibration, haptics, shortcuts, diagnostics
├── pages/                   # RemotePage, AppsPage, SettingsPage, DiagnosticsPage
├── services/
│   ├── webos/               # Protocol layer (zero React imports)
│   │   ├── constants.ts     # SSAP URIs, pairing manifest, button map, error codes
│   │   ├── WebOSConnectionManager.ts
│   │   ├── WebOSPairingService.ts
│   │   ├── WebOSCommandService.ts
│   │   ├── WebOSDiscoveryService.ts
│   │   ├── WebOSPointerService.ts
│   │   ├── WebOSKeyboardService.ts
│   │   ├── WebOSMediaService.ts
│   │   └── WebOSApplicationService.ts
│   ├── websocket/           # Reconnecting WebSocket wrapper with timeout & queue
│   ├── storage/             # TVStorageService (localStorage/IndexedDB, credential redaction)
│   └── feedback/            # Haptic (navigator.vibrate) & synthesized Web Audio click feedback
├── hooks/                   # useWebOS, useMotionPointer, useVoiceInput, useHoldRepeat
├── types/                   # Strict TypeScript interfaces for TVs, SSAP, state, diagnostics
├── utils/                   # IP validation, logger with credential redaction, throttle/debounce
└── styles/                  # Design tokens & tactile dark hardware surface styles (index.css)
```

### Browser Security & Deployment Notes

1. **HTTP vs HTTPS (Mixed Content):** Because LG webOS 5.x listens on plaintext `ws://<TV_IP>:3000` and self-signed TLS `wss://<TV_IP>:3001`, serving the built PWA locally over **HTTP on your LAN** (e.g., `npx vite preview --host` or a lightweight LAN static server) allows instant connection to `ws://<TV_IP>:3000` with zero certificate errors. When hosted on `https://`, modern browsers block `ws://` (mixed content) and require `wss://<TV_IP>:3001` after manually accepting the TV's self-signed certificate once in a browser tab. Note that **DeviceMotion/iOS gyroscope** and **Service Worker installation** require HTTPS or `localhost`.
2. **Offline Shell vs TV Control:** The Service Worker caches the app shell (`index.html`, JS/CSS bundles, icons, manifest) so the remote opens instantly without internet access. It never caches `clientKey` credentials or intercepts WebSocket traffic. Live remote control always requires phone and TV to share the same local Wi-Fi network.
3. **Credential Hygiene:** Pairing `clientKey` values are stored per-TV in local browser storage and **automatically redacted** (`[REDACTED]`) in all console output and in-app diagnostic logs.
