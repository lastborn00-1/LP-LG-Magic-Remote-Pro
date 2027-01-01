/**
 * Local LAN Bridge & Static Host for LP LG Magic Remote Pro (by Loopvora Technologies)
 *
 * Solves EVERY browser restriction on LG webOS TVs (including UN73006LA `code 1008 | invalid origin`):
 *   1. Serves the built PWA directly over HTTP on your Wi-Fi (http://<PC_IP>:3010)
 *   2. Relays WebSocket traffic WITHOUT a blocked browser `Origin` header (/ws?target=...)
 *      and ignores LG's self-signed TV certificate automatically
 *   3. Real UDP SSDP auto-discovery (GET /api/discover)
 *   4. Real UDP Wake-on-LAN magic packets (POST /api/wol)
 *
 * Usage:
 *   npm run build
 *   npm run bridge
 *
 * Then open the printed http://192.168.x.x:3010 URL on your phone (same Wi-Fi).
 */
import dgram from 'node:dgram'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST_DIR = path.resolve(__dirname, '../dist')
const PORT = Number(process.argv[2] || process.env.PORT || 3010)
const SSDP_ADDRESS = '239.255.255.250'
const SSDP_PORT = 1900
const LG_ST = 'urn:lge-com:service:webos-second-screen:1'

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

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

function getLanIps() {
  const ips = []
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push(net.address)
      }
    }
  }
  return ips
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

function serveStatic(reqPath, res) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('dist/ not found. Run "npm run build" first.')
    return
  }
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '')
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath)
  if (!filePath.startsWith(DIST_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html')
  }
  const ext = path.extname(filePath).toLowerCase()
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
  fs.createReadStream(filePath).pipe(res)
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
    sendJson(res, 200, { ok: true, service: 'lp-lg-magic-remote-bridge', version: '1.1.0' })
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

  if (req.method === 'GET') {
    serveStatic(url.pathname, res)
    return
  }

  sendJson(res, 404, { error: 'Not found' })
})

// Local WebSocket relay (strictly restricted to private LAN/loopback IPs; omits browser Origin header)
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
    const queued = []
    const tvWs = new WebSocket(target, {
      rejectUnauthorized: false,
      origin: undefined, // Omit browser Origin header so LG TV does not reject with code 1008
    })

    tvWs.on('open', () => {
      while (queued.length > 0 && tvWs.readyState === WebSocket.OPEN) {
        const [data, isBinary] = queued.shift()
        tvWs.send(data, { binary: isBinary })
      }
    })
    tvWs.on('message', (data, isBinary) => {
      if (clientWs.readyState === WebSocket.OPEN) clientWs.send(data, { binary: isBinary })
    })
    clientWs.on('message', (data, isBinary) => {
      if (tvWs.readyState === WebSocket.OPEN) {
        tvWs.send(data, { binary: isBinary })
      } else if (tvWs.readyState === WebSocket.CONNECTING) {
        queued.push([data, isBinary])
      }
    })
    tvWs.on('close', (code, reason) => {
      if (clientWs.readyState === WebSocket.OPEN) clientWs.close(code, reason)
    })
    clientWs.on('close', () => {
      if (tvWs.readyState === WebSocket.OPEN || tvWs.readyState === WebSocket.CONNECTING) {
        tvWs.close()
      }
    })
    tvWs.on('error', () => {
      if (clientWs.readyState === WebSocket.OPEN) clientWs.close(1011, 'TV socket error')
    })
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n[LP LG Magic Remote Pro Bridge] Running on port ${PORT}`)
  for (const ip of getLanIps()) {
    console.log(`  Phone URL: http://${ip}:${PORT}`)
  }
  console.log(`  Local URL: http://127.0.0.1:${PORT}`)
  console.log('  Features: Static PWA + Origin-free WS Relay + SSDP Auto-Discovery + Wake-on-LAN\n')
})
