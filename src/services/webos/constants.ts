export const SSAP_URIS = {
  // System & Info
  getSystemInfo: 'ssap://system/getSystemInfo',
  getCurrentSWInformation: 'ssap://com.webos.service.update/getCurrentSWInformation',
  getConnectionInfo: 'ssap://com.webos.service.connectionmanager/getinfo',
  turnOff: 'ssap://system/turnOff',
  getPowerState: 'ssap://com.webos.service.tvpower/power/getPowerState',
  turnOffScreen: 'ssap://com.webos.service.tvpower/power/turnOffScreen',
  turnOnScreen: 'ssap://com.webos.service.tvpower/power/turnOnScreen',
  createToast: 'ssap://system.notifications/createToast',

  // Audio
  volumeUp: 'ssap://audio/volumeUp',
  volumeDown: 'ssap://audio/volumeDown',
  setMute: 'ssap://audio/setMute',
  getVolume: 'ssap://audio/getVolume',
  setVolume: 'ssap://audio/setVolume',
  getSoundOutput: 'ssap://audio/getSoundOutput',
  changeSoundOutput: 'ssap://audio/changeSoundOutput',
  getSoundOutputFallback: 'ssap://com.webos.service.apiadapter/audio/getSoundOutput',

  // TV / Channels / Inputs
  channelUp: 'ssap://tv/channelUp',
  channelDown: 'ssap://tv/channelDown',
  getCurrentChannel: 'ssap://tv/getCurrentChannel',
  getChannelList: 'ssap://tv/getChannelList',
  openChannel: 'ssap://tv/openChannel',
  getExternalInputList: 'ssap://tv/getExternalInputList',
  switchInput: 'ssap://tv/switchInput',

  // Pointer & Buttons
  getPointerInputSocket: 'ssap://com.webos.service.networkinput/getPointerInputSocket',

  // Keyboard / IME
  registerRemoteKeyboard: 'ssap://com.webos.service.ime/registerRemoteKeyboard',
  insertText: 'ssap://com.webos.service.ime/insertText',
  deleteCharacters: 'ssap://com.webos.service.ime/deleteCharacters',
  sendEnterKey: 'ssap://com.webos.service.ime/sendEnterKey',

  // Media Controls
  mediaPlay: 'ssap://media.controls/play',
  mediaPause: 'ssap://media.controls/pause',
  mediaStop: 'ssap://media.controls/stop',
  mediaRewind: 'ssap://media.controls/rewind',
  mediaFastForward: 'ssap://media.controls/fastForward',

  // Applications & Launcher
  listLaunchPoints: 'ssap://com.webos.applicationManager/listLaunchPoints',
  getForegroundAppInfo: 'ssap://com.webos.applicationManager/getForegroundAppInfo',
  launchApp: 'ssap://system.launcher/launch',
  closeApp: 'ssap://system.launcher/close',
  openUrl: 'ssap://system.launcher/open',
} as const

export const SSAP_PERMISSIONS = [
  'LAUNCH',
  'LAUNCH_WEBAPP',
  'APP_TO_APP',
  'CLOSE',
  'TEST_OPEN',
  'TEST_PROTECTED',
  'CONTROL_AUDIO',
  'CONTROL_DISPLAY',
  'CONTROL_INPUT_JOYSTICK',
  'CONTROL_INPUT_MEDIA_RECORDING',
  'CONTROL_INPUT_MEDIA_PLAYBACK',
  'CONTROL_INPUT_TV',
  'CONTROL_POWER',
  'READ_APP_STATUS',
  'READ_CURRENT_CHANNEL',
  'READ_INPUT_DEVICE_LIST',
  'READ_NETWORK_STATE',
  'READ_RUNNING_APPS',
  'READ_TV_CHANNEL_LIST',
  'WRITE_NOTIFICATION_TOAST',
  'READ_POWER_STATE',
  'READ_COUNTRY_INFO',
  'CONTROL_INPUT_TEXT',
  'CONTROL_MOUSE_AND_KEYBOARD',
  'READ_INSTALLED_APPS',
  'READ_LGE_SDX',
  'READ_NOTIFICATIONS',
  'SEARCH',
  'WRITE_SETTINGS',
  'WRITE_NOTIFICATION_ALERT',
  'CONTROL_POWER_ONLY',
  'READ_SETTINGS',
  'READ_STORAGE_DEVICE_LIST',
  'READ_LGE_TV_INPUT_EVENTS',
]

export const PAIRING_MANIFEST_BASE = {
  manifestVersion: 1,
  appVersion: '1.2',
  appId: 'com.loopvora.lplgmagicremotepro',
  vendorName: 'Loopvora Technologies',
  appName: 'LP LG Magic Remote Pro',
  localizedAppNames: {
    '': 'LP LG Magic Remote Pro',
  },
  localizedVendorNames: {
    '': 'Loopvora Technologies',
  },
  permissions: SSAP_PERMISSIONS,
}

export const WELL_KNOWN_APP_IDS = {
  settings: 'com.palm.app.settings',
  browser: 'com.webos.app.browser',
  liveTv: 'com.webos.app.livetv',
  netflix: 'netflix',
  primeVideo: 'amazon',
  youtube: 'youtube.leanback.v4',
  discovery: 'com.webos.app.discovery',
} as const

export const SOUND_OUTPUT_OPTIONS = [
  { id: 'tv_speaker', label: 'TV Speaker' },
  { id: 'external_arc', label: 'HDMI ARC' },
  { id: 'external_optical', label: 'Optical' },
  { id: 'bt_soundbar', label: 'Bluetooth' },
  { id: 'tv_external_speaker', label: 'TV + Optical' },
] as const

export const TIMING = {
  connectTimeoutMs: 10000,
  requestTimeoutMs: 8000,
  pairingTimeoutMs: 60000,
  minButtonIntervalMs: 55,
  pointerMoveThrottleMs: 16,
  maxReconnectDelayMs: 30000,
} as const
