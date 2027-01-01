/**
 * Optional Local LAN Companion Bridge for LG Magic Remote Pro
 *
 * Strictly optional — the PWA works directly over local Wi-Fi without this bridge.
 * Running this lightweight Node.js helper on your home PC / Raspberry Pi unlocks
 * the 3 features browsers sandbox away:
 *   1. Real UDP Wake-on-LAN magic packets (POST /api/wol)
 *   2. Real UDP SSDP auto-discovery for LG webOS TVs (GET /api/discover)
 *   3. Optional local WebSocket relay (/ws?target=ws://<TV_IP>:3000)
 *
 * Usage:
 *   node bridge/lg-bridge.mjs [port]
 *   Default port: 3010 (binds 0.0.0.0 for LAN access)
 */
import dgram from 'node:dgram'
import http from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'

const PORT = Number(process.argv[2] || process.env.PORT || 3010)
const SSDP_ADDRESS = '239.255.255.250'
const SSDP_PORT = 1900
const LG_ST = 'urn:lge-com:service:webos-second-screen:1'

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

function sendJson(res, status, data) {
  setCors(res)
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(data))
}

function buildMagicPacket(mac) {
  const clean = String(mac).replace(/[^a-fA-F0-9]/g, '')
  if (clean.length !== 12) {
    throw new Error('Invalid MAC address (expected 12 hex digits)')
  }
  const macBuf = Buffer.from(clean, 'hex')
  const packet = Buffer.alloc(6 + 16 * 6, 0xff)
  for (let i = 0; i < 16; i++) {
    macBuf.copy(packet, 6 + i * 6)
  }
  return packet
}

function sendWol(mac, broadcast = '255.255.255.255') {
  const packet = buildMagicPacket(mac)
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4')
    socket.once('error', (err) => {
      socket.close()
      reject(err)
    })
    socket.bind(() => {
      socket.setBroadcast(true)
      socket.send(packet, 0, packet.length, 9, broadcast, (err) => {
        socket.close()
        if (err) reject(err)
        else resolve()
      })
    })
  })
}

function discoverSSDP(timeoutMs = 2200) {
  return new Promise((resolve) => {
    const found = new Map()
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true })
    const query = Buffer.from(
      [
        'M-SEARCH * HTTP/1.1',
        `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
        'MAN: "ssdp:discover"',
        'MX: 2',
        `ST: ${LG_ST}`,
        '',
        '',
      ].join('\r\n'),
    )

    socket.on('message', (msg, rinfo) => {
      const text = msg.toString('utf8')
      if (!/lge|webos/i.test(text)) return
      const usnMatch = text.match(/USN:\s*(.+)/i)
      const serverMatch = text.match(/SERVER:\s*(.+)/i)
      const host = rinfo.address
      if (!found.has(host)) {
        found.set(host, {
          host,
          name: `LG webOS TV (${host})`,
          model: serverMatch ? serverMatch[1].trim() : 'webOS TV',
          usn: usnMatch ? usnMatch[1].trim() : undefined,
        })
      }
    })

    socket.on('error', () => {
      try {
        socket.close()
      } catch {
        // ignore
      }
      resolve(Array.from(found.values()))
    })

    socket.bind(() => {
      try {
        socket.send(query, 0, query.length, SSDP_PORT, SSDP_ADDRESS)
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          socket.close()
        } catch {
          // ignore
        }
        resolve(Array.from(found.values()))
      }, timeoutMs)
    })
  })
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    setCors(res)
    res.writeHead(204)
    res.end()
    return
  }

  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`)

  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, { ok: true, service: 'lg-magic-remote-bridge', version: '1.0.0' })
    return
  }

  if (req.method === 'GET' && url.pathname === '/api/discover') {
    const devices = await discoverSSDP()
    sendJson(res, 200, { devices })
    return
  }

  if (req.method === 'POST' && url.pathname === '/api/wol') {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
      if (body.length > 4096) req.destroy()
    })
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(body || '{}')
        await sendWol(parsed.mac, parsed.broadcast || '255.255.255.255')
        sendJson(res, 200, { ok: true, mac: parsed.mac })
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) })
      }
    })
    return
  }

  sendJson(res, 404, { error: 'Not found' })
})

// Optional local WebSocket relay (strictly restricted to ws/wss targets on local RFC1918/loopback IPs)
const wss = new WebSocketServer({ noServer: true })

function isPrivateLanTarget(targetUrl) {
  try {
    const u = new URL(targetUrl)
    if (u.protocol !== 'ws:' && u.protocol !== 'wss:') return false
    const host = u.hostname
    return (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      /^192\.168\./.test(host) ||
      /^10\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    )
  } catch {
    return false
  }
}

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://127.0.0.1:${PORT}`)
  if (url.pathname !== '/ws') {
    socket.destroy()
    return
  }
  const target = url.searchParams.get('target') || ''
  if (!isPrivateLanTarget(target)) {
    socket.destroy()
    return
  }
  wss.handleUpgrade(request, socket, head, (clientWs) => {
    const tvWs = new WebSocket(target, { rejectUnauthorized: false })
    tvWs.on('message', (data, isBinary) => {
      if (clientWs.readyState === WebSocket.OPEN) clientWs.send(data, { binary: isBinary })
    })
    clientWs.on('message', (data, isBinary) => {
      if (tvWs.readyState === WebSocket.OPEN) tvWs.send(data, { binary: isBinary })
    })
    tvWs.on('close', (code, reason) => clientWs.close(code, reason))
    clientWs.on('close', () => tvWs.close())
    tvWs.on('error', () => clientWs.close(1011, 'TV socket error'))
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[LG Remote Bridge] Listening on http://0.0.0.0:${PORT}`)
  console.log('  GET  /api/health    — Bridge health check')
  console.log('  GET  /api/discover  — Real SSDP LG webOS TV discovery')
  console.log('  POST /api/wol       — Real UDP Wake-on-LAN magic packet')
  console.log('  WS   /ws?target=... — Private LAN WebSocket relay')
})
