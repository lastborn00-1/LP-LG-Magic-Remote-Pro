import { afterAll, beforeAll, describe, expect, it } from 'vitest'
// @ts-expect-error standalone JS mock server script
import { startMockLGTV as _startMockLGTV } from '../../../scripts/mock-lg-tv.mjs'

interface MockLGTVHandle {
  port: number
  state: {
    volume: number
    muted: boolean
    foregroundApp: string
    lastPointerFrames: string[]
    lastKeyboardText: string
  }
  close: () => Promise<void>
}
const startMockLGTV = _startMockLGTV as (port?: number) => Promise<MockLGTVHandle>
import { DEFAULT_SHORTCUTS } from '../storage/TVStorageService'
import { redactSensitiveData } from '../../utils/logger'
import {
  buildWebSocketUrl,
  formatMacAddress,
  generateWolCommand,
  isValidHost,
  normalizeHost,
} from '../../utils/network'
import { normalizeVolumePayload } from './WebOSCommandService'
import { WebOSConnectionManager } from './WebOSConnectionManager'

describe('Network & security helpers', () => {
  it('validates hosts and builds WebSocket URLs', () => {
    expect(isValidHost('192.168.1.50')).toBe(true)
    expect(isValidHost('127.0.0.1')).toBe(true)
    expect(isValidHost('999.1.1.1')).toBe(false)
    expect(isValidHost('bad host!')).toBe(false)
    expect(normalizeHost('ws://192.168.1.44:3000/')).toBe('192.168.1.44')
    expect(buildWebSocketUrl('192.168.1.44', 'ws', 3000)).toBe('ws://192.168.1.44:3000')
    expect(formatMacAddress('a823fe445566')).toBe('A8:23:FE:44:55:66')
    expect(generateWolCommand('a823fe445566')).toBe('wakeonlan -i 255.255.255.255 A8:23:FE:44:55:66')
  })

  it('redacts client keys and tokens from diagnostic logs', () => {
    const raw = JSON.stringify({
      type: 'registered',
      payload: { 'client-key': 'super_secret_tv_key_12345' },
    })
    const redacted = redactSensitiveData(raw)
    expect(redacted).not.toContain('super_secret_tv_key_12345')
    expect(redacted).toContain('[REDACTED]')
  })

  it('normalizes webOS 5.x and 6.x volume payloads', () => {
    expect(
      normalizeVolumePayload({
        volumeStatus: { volume: 24, muteStatus: true, maxVolume: 100 },
      }),
    ).toEqual({
      volume: 24,
      muted: true,
      maxVolume: 100,
      scenario: undefined,
      supportvolume: undefined,
      soundOutput: undefined,
    })

    expect(normalizeVolumePayload({ volume: 12, muted: false })).toMatchObject({
      volume: 12,
      muted: false,
      maxVolume: 100,
    })
  })
})

describe('LG webOS SSAP integration against mock UN73006LA server', () => {
  let mock: Awaited<ReturnType<typeof startMockLGTV>>
  let manager: WebOSConnectionManager

  beforeAll(async () => {
    mock = await startMockLGTV(0)
    manager = new WebOSConnectionManager()
  })

  afterAll(async () => {
    manager.disconnect()
    await mock.close()
  })

  it('completes PROMPT pairing, retrieves TV info & MACs, and opens PointerInputSocket', async () => {
    let sawPrompt = false
    const unsub = manager.subscribe((snap) => {
      if (snap.connectionState === 'awaiting_pairing') sawPrompt = true
    })

    await manager.connect({
      id: 'tv_test',
      name: 'Test UN73006LA',
      host: '127.0.0.1',
      protocol: 'ws',
      port: mock.port,
      createdAt: Date.now(),
    })

    unsub()
    expect(sawPrompt).toBe(true)
    const snap = manager.getSnapshot()
    expect(snap.connectionState).toBe('connected')
    expect(snap.activeTV?.clientKey).toBe('mock_client_key_un73006la_9f3c')

    const info = await manager.refreshTVInfo()
    expect(info.modelName).toBe('55UN73006LA')
    expect(info.wifiMac).toBe('A8:23:FE:44:55:66')
    expect(info.firmwareMajor).toBe('04')

    await manager.pointer.connect(manager.socket)
    expect(manager.pointer.isConnected).toBe(true)
  })

  it('executes volume, mute, navigation button, pointer move, click, and scroll commands', async () => {
    await manager.commands.volumeUp()
    await manager.commands.volumeUp()
    expect(mock.state.volume).toBe(20)

    await manager.commands.setMute(true)
    expect(mock.state.muted).toBe(true)

    await manager.commands.sendButton('UP')
    manager.pointer.sendMove(18, -9, false)
    manager.pointer.sendClick()
    manager.pointer.sendScroll(0, 5)

    // Allow WebSocket frames to flush to the mock server
    await new Promise((r) => setTimeout(r, 80))

    expect(mock.state.lastPointerFrames.some((f) => f === 'type:button\nname:UP\n\n')).toBe(true)
    expect(mock.state.lastPointerFrames.some((f) => f === 'type:move\ndx:18\ndy:-9\ndown:0\n\n')).toBe(true)
    expect(mock.state.lastPointerFrames.some((f) => f === 'type:click\n\n')).toBe(true)
    expect(mock.state.lastPointerFrames.some((f) => f === 'type:scroll\ndx:0\ndy:5\n\n')).toBe(true)
  })

  it('discovers apps, resolves shortcuts dynamically, switches inputs, and injects keyboard text', async () => {
    const apps = await manager.apps.listLaunchPoints()
    expect(apps.length).toBeGreaterThanOrEqual(5)

    const resolvedNetflix = manager.apps.resolveShortcutAppId(DEFAULT_SHORTCUTS[0], apps)
    expect(resolvedNetflix).toBe('netflix')

    await manager.apps.launchApp(resolvedNetflix)
    expect(mock.state.foregroundApp).toBe('netflix')

    const inputs = await manager.apps.getExternalInputs()
    expect(inputs.map((i) => i.id)).toContain('HDMI_1')

    await manager.apps.switchInput('HDMI_2')
    expect(mock.state.foregroundApp).toContain('hdmi_2')

    await manager.keyboard.insertText('LG webOS 5', true)
    await manager.keyboard.deleteCharacters(2)
    await manager.keyboard.insertText(' 5.5', false)
    await manager.keyboard.sendEnterKey()
    expect(mock.state.lastKeyboardText).toBe('LG webOS 5.5')
  })

  it('supports capability probing, volume safety cap, screen off, sound output, and macros', async () => {
    const report = await manager.probeCapabilities()
    expect(report.pointerSocket).toBe(true)
    expect(report.soundOutput).toBe(true)
    expect(report.appList).toBe(true)

    await manager.setSoundOutput('external_arc')
    expect(manager.getSnapshot().soundOutput).toBe('external_arc')

    const nowOff = await manager.toggleScreenOff()
    expect(nowOff).toBe(true)
    const nowOn = await manager.toggleScreenOff()
    expect(nowOn).toBe(false)

    await expect(manager.commands.volumeUp(30, 30)).rejects.toThrow(/capped at 30/)

    await manager.runMacro({
      id: 'm_test',
      name: 'Test Scene',
      steps: [
        { type: 'app', value: 'youtube.leanback.v4' },
        { type: 'volume', value: '22' },
        { type: 'toast', value: 'Scene ready' },
      ],
    })
    expect(mock.state.foregroundApp).toBe('youtube.leanback.v4')
    expect(mock.state.volume).toBe(22)
  })

  it('stays in error state instead of reconnecting when an initial connection fails', async () => {
    const failingManager = new WebOSConnectionManager()
    await expect(
      failingManager.connect({
        id: 'tv_unreachable',
        name: 'Unreachable TV',
        host: '127.0.0.1',
        protocol: 'ws',
        port: 1,
        createdAt: Date.now(),
      }),
    ).rejects.toThrow()
    await new Promise((r) => setTimeout(r, 50))
    expect(failingManager.getSnapshot().connectionState).toBe('error')
    failingManager.disconnect()
  })

  it('pauses retries in background and silently reconnects on resume', async () => {
    const resumeManager = new WebOSConnectionManager()
    await resumeManager.connect({
      id: 'tv_resume',
      name: 'Resume Test UN73006LA',
      host: '127.0.0.1',
      protocol: 'ws',
      port: mock.port,
      clientKey: 'mock_client_key_un73006la_9f3c',
      createdAt: Date.now(),
    })
    expect(resumeManager.getSnapshot().connectionState).toBe('connected')

    resumeManager.setBackgrounded(true)
    resumeManager.socket.disconnect()
    await new Promise((r) => setTimeout(r, 40))
    expect(resumeManager.getSnapshot().connectionState).toBe('reconnecting')

    resumeManager.setBackgrounded(false)
    await resumeManager.ensureConnected(3000)
    expect(resumeManager.getSnapshot().connectionState).toBe('connected')
    resumeManager.disconnect()
  })
})
