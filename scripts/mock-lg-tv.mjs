/**
 * Standalone Mock LG UN73006LA (webOS 5.x) SSAP WebSocket Server
 *
 * FOR TESTING & DEVELOPMENT ONLY (never shipped inside the PWA bundle).
 * Speaks real LG webOS SSAP JSON frames on port 3000 and real
 * PointerInputSocket line-delimited frames on /pointer.
 *
 * Usage: node scripts/mock-lg-tv.mjs [port]
 */
import http from 'node:http'
import { WebSocketServer } from 'ws'

export function startMockLGTV(port = Number(process.argv[2] || 3000)) {
  const state = {
    modelName: '55UN73006LA',
    deviceOSReleaseVersion: '5.5.0',
    firmwareMajor: '04',
    firmwareMinor: '50.56',
    clientKey: 'mock_client_key_un73006la_9f3c',
    volume: 18,
    muted: false,
    channelIndex: 0,
    foregroundApp: 'com.webos.app.home',
    lastPointerFrames: [],
    lastKeyboardText: '',
    lastToast: '',
    launchPoints: [
      { id: 'netflix', title: 'Netflix', vendor: 'Netflix', icon: '' },
      { id: 'amazon', title: 'Prime Video', vendor: 'Amazon', icon: '' },
      { id: 'youtube.leanback.v4', title: 'YouTube', vendor: 'Google', icon: '' },
      { id: 'com.webos.app.browser', title: 'Web Browser', vendor: 'LG', icon: '' },
      { id: 'com.webos.app.discovery', title: 'LG Content Store', vendor: 'LG', icon: '' },
      { id: 'com.palm.app.settings', title: 'Settings', vendor: 'LG', icon: '' },
    ],
    inputs: [
      { id: 'HDMI_1', label: 'HDMI 1 (PS5)', connected: true, port: 1 },
      { id: 'HDMI_2', label: 'HDMI 2 (ARC Soundbar)', connected: true, port: 2 },
      { id: 'HDMI_3', label: 'HDMI 3', connected: false, port: 3 },
      { id: 'AV_1', label: 'AV', connected: false },
    ],
    channels: [
      { channelId: 'ch_1', channelNumber: '1', channelName: 'BBC One HD', channelType: 'Terrestrial' },
      { channelId: 'ch_2', channelNumber: '2', channelName: 'BBC Two HD', channelType: 'Terrestrial' },
      { channelId: 'ch_3', channelNumber: '3', channelName: 'ITV1 HD', channelType: 'Terrestrial' },
      { channelId: 'ch_4', channelNumber: '101', channelName: 'Channel 4 HD', channelType: 'Terrestrial' },
    ],
  }

  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ status: 'mock-lg-tv-running', model: state.modelName }))
  })

  const ssapWss = new WebSocketServer({ noServer: true })
  const pointerWss = new WebSocketServer({ noServer: true })

  let boundPort = port

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', `http://127.0.0.1:${boundPort}`).pathname
    if (pathname === '/pointer') {
      pointerWss.handleUpgrade(request, socket, head, (ws) => pointerWss.emit('connection', ws))
    } else {
      ssapWss.handleUpgrade(request, socket, head, (ws) => ssapWss.emit('connection', ws))
    }
  })

  const subscriptions = new Map()

  const broadcastVolume = () => {
    for (const [ws, subs] of subscriptions.entries()) {
      for (const [id, uri] of subs.entries()) {
        if (uri === 'ssap://audio/getVolume' && ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              type: 'response',
              id,
              payload: {
                returnValue: true,
                volumeStatus: {
                  volume: state.volume,
                  muteStatus: state.muted,
                  maxVolume: 100,
                  soundOutput: 'tv_speaker',
                },
              },
            }),
          )
        }
      }
    }
  }

  pointerWss.on('connection', (ws) => {
    ws.on('message', (data) => {
      const frame = data.toString('utf8')
      state.lastPointerFrames.push(frame)
      if (state.lastPointerFrames.length > 50) state.lastPointerFrames.shift()
    })
  })

  ssapWss.on('connection', (ws) => {
    const subs = new Map()
    subscriptions.set(ws, subs)

    ws.send(
      JSON.stringify({
        type: 'hello',
        payload: {
          protocolVersion: 1,
          deviceType: 'tv',
          deviceOS: 'webOS',
          deviceOSVersion: '5.5.0',
          deviceOSReleaseVersion: state.deviceOSReleaseVersion,
          deviceUUID: 'un73006la-mock-uuid',
          pairingTypes: ['PROMPT'],
        },
      }),
    )

    ws.on('close', () => {
      subscriptions.delete(ws)
    })

    ws.on('message', (raw) => {
      let msg
      try {
        msg = JSON.parse(raw.toString('utf8'))
      } catch {
        return
      }

      const send = (payload) => ws.send(JSON.stringify(payload))

      if (msg.type === 'register') {
        const providedKey = msg.payload?.['client-key']
        if (providedKey === state.clientKey) {
          send({ type: 'registered', id: msg.id, payload: { 'client-key': state.clientKey } })
          return
        }
        send({ type: 'response', id: msg.id, payload: { pairingType: 'PROMPT', returnValue: true } })
        setTimeout(() => {
          if (ws.readyState === 1) {
            send({ type: 'registered', id: msg.id, payload: { 'client-key': state.clientKey } })
          }
        }, 250)
        return
      }

      if (msg.type === 'subscribe') {
        subs.set(msg.id, msg.uri)
      }

      if (msg.type === 'unsubscribe') {
        subs.delete(msg.id)
        return
      }

      const respond = (payload) =>
        send({ type: 'response', id: msg.id, payload: { returnValue: true, ...payload } })

      switch (msg.uri) {
        case 'ssap://system/getSystemInfo':
          respond({
            modelName: state.modelName,
            receiverType: 'DVB',
            programMode: true,
            features: { dvr: true },
          })
          break
        case 'ssap://com.webos.service.update/getCurrentSWInformation':
          respond({
            product_name: 'webOSTV 5.0',
            major_ver: state.firmwareMajor,
            minor_ver: state.firmwareMinor,
          })
          break
        case 'ssap://com.webos.service.connectionmanager/getinfo':
          respond({
            wiredInfo: { macAddress: 'A8:23:FE:11:22:33' },
            wifiInfo: { macAddress: 'A8:23:FE:44:55:66' },
          })
          break
        case 'ssap://com.webos.service.tvpower/power/getPowerState':
          respond({ state: state.screenOff ? 'Screen Off' : 'Active' })
          break
        case 'ssap://com.webos.service.tvpower/power/turnOffScreen':
          state.screenOff = true
          respond({})
          break
        case 'ssap://com.webos.service.tvpower/power/turnOnScreen':
          state.screenOff = false
          respond({})
          break
        case 'ssap://audio/getSoundOutput':
        case 'ssap://com.webos.service.apiadapter/audio/getSoundOutput':
          respond({ soundOutput: state.soundOutput || 'tv_speaker' })
          break
        case 'ssap://audio/changeSoundOutput':
          state.soundOutput = String(msg.payload?.output ?? 'tv_speaker')
          respond({})
          break
        case 'ssap://system/turnOff':
          respond({})
          break
        case 'ssap://system.notifications/createToast':
          state.lastToast = String(msg.payload?.message ?? '')
          respond({})
          break
        case 'ssap://audio/getVolume':
          respond({
            volumeStatus: {
              volume: state.volume,
              muteStatus: state.muted,
              maxVolume: 100,
              soundOutput: 'tv_speaker',
            },
          })
          break
        case 'ssap://audio/volumeUp':
          state.volume = Math.min(100, state.volume + 1)
          respond({ volume: state.volume })
          broadcastVolume()
          break
        case 'ssap://audio/volumeDown':
          state.volume = Math.max(0, state.volume - 1)
          respond({ volume: state.volume })
          broadcastVolume()
          break
        case 'ssap://audio/setVolume':
          state.volume = Math.max(0, Math.min(100, Number(msg.payload?.volume ?? state.volume)))
          respond({ volume: state.volume })
          broadcastVolume()
          break
        case 'ssap://audio/setMute':
          state.muted = Boolean(msg.payload?.mute)
          respond({ muted: state.muted })
          broadcastVolume()
          break
        case 'ssap://tv/channelUp':
          state.channelIndex = (state.channelIndex + 1) % state.channels.length
          respond({})
          break
        case 'ssap://tv/channelDown':
          state.channelIndex = (state.channelIndex - 1 + state.channels.length) % state.channels.length
          respond({})
          break
        case 'ssap://tv/getCurrentChannel':
          respond(state.channels[state.channelIndex])
          break
        case 'ssap://tv/getChannelList':
          respond({ channelList: state.channels })
          break
        case 'ssap://tv/openChannel': {
          const idx = state.channels.findIndex(
            (c) => c.channelId === msg.payload?.channelId || c.channelNumber === msg.payload?.channelNumber,
          )
          if (idx >= 0) state.channelIndex = idx
          respond({})
          break
        }
        case 'ssap://tv/getExternalInputList':
          respond({ devices: state.inputs })
          break
        case 'ssap://tv/switchInput':
          state.foregroundApp = `com.webos.app.${String(msg.payload?.inputId ?? 'hdmi1').toLowerCase()}`
          respond({})
          break
        case 'ssap://com.webos.service.networkinput/getPointerInputSocket':
          respond({ socketPath: `ws://127.0.0.1:${boundPort}/pointer` })
          break
        case 'ssap://com.webos.service.ime/registerRemoteKeyboard':
          respond({ currentWidget: { focus: true } })
          break
        case 'ssap://com.webos.service.ime/insertText':
          if (msg.payload?.replace === 1) {
            state.lastKeyboardText = String(msg.payload?.text ?? '')
          } else {
            state.lastKeyboardText += String(msg.payload?.text ?? '')
          }
          respond({})
          break
        case 'ssap://com.webos.service.ime/deleteCharacters': {
          const count = Number(msg.payload?.count ?? 1)
          state.lastKeyboardText = state.lastKeyboardText.slice(0, -count)
          respond({})
          break
        }
        case 'ssap://com.webos.service.ime/sendEnterKey':
          respond({})
          break
        case 'ssap://com.webos.applicationManager/listLaunchPoints':
          respond({ launchPoints: state.launchPoints })
          break
        case 'ssap://com.webos.applicationManager/getForegroundAppInfo':
          respond({ appId: state.foregroundApp })
          break
        case 'ssap://system.launcher/launch':
          state.foregroundApp = String(msg.payload?.id ?? state.foregroundApp)
          respond({ id: state.foregroundApp, sessionId: 'mock_session' })
          break
        case 'ssap://system.launcher/close':
          state.foregroundApp = 'com.webos.app.home'
          respond({})
          break
        case 'ssap://media.controls/play':
        case 'ssap://media.controls/pause':
        case 'ssap://media.controls/stop':
        case 'ssap://media.controls/rewind':
        case 'ssap://media.controls/fastForward':
          respond({})
          break
        default:
          send({ type: 'error', id: msg.id, error: `404 no such service or method: ${msg.uri}` })
      }
    })
  })

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => {
      const address = server.address()
      const actualPort = typeof address === 'object' && address ? address.port : port
      boundPort = actualPort
      resolve({
        port: actualPort,
        state,
        close: () =>
          new Promise((done) => {
            ssapWss.close()
            pointerWss.close()
            server.close(() => done())
          }),
      })
    })
  })
}

// Run directly when executed from CLI
if (import.meta.url === `file://${process.argv[1]}`) {
  startMockLGTV().then((mock) => {
    console.log(`[Mock LG UN73006LA] SSAP listening on ws://127.0.0.1:${mock.port} (pointer: /pointer)`)
  })
}
