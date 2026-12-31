/**
 * Serves the test page (build/page) and its tiles over HTTPS to phones on this network, and
 * writes what they measure to build/results.jsonl. Its certificate is its own, so the phone
 * warns of it once: WebGPU works only on a secure page. It serves nothing else.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'

const here = import.meta.dirname
const PORT = Number(process.env.PORT ?? 5290)
const address = Object.values(os.networkInterfaces())
  .flat()
  .find((i) => i?.family === 'IPv4' && !i.internal)?.address
const [key, cert] = ['key', 'cert'].map((n) => path.join(here, `build/${n}.pem`))
execFileSync(
  'openssl',
  [
    ...[
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '7',
      '-subj',
      '/CN=city-tiles-test',
    ],
    ...[
      '-addext',
      `subjectAltName=DNS:localhost,IP:127.0.0.1${address ? `,IP:${address}` : ''}`,
    ],
    ...['-keyout', key, '-out', cert],
  ],
  { stdio: 'ignore' },
)
fs.chmodSync(key, 0o600)

const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.css': 'text/css',
}
const roots = { tiles: path.join(here, 'build/tiles'), page: path.join(here, 'build/page') }
const answer = (req, res) => {
  const url = new URL(req.url, 'https://x').pathname
  if (req.method === 'POST' && url === '/log') {
    let body = ''
    req.on('data', (d) => (body += d).length > 1e5 && req.destroy())
    req.on('end', () => {
      try {
        const line = JSON.stringify(JSON.parse(body))
        fs.appendFileSync(path.join(here, 'build/results.jsonl'), `${line}\n`)
        console.log(line)
      } catch {}
      res.writeHead(204).end()
    })
    return
  }
  const tiles = url.startsWith('/tiles/')
  const root = tiles ? roots.tiles : roots.page
  const name = tiles ? url.slice(6) : url === '/' ? '/index.html' : url
  const file = path.join(root, path.normalize(name))
  if (!file.startsWith(root + path.sep)) return res.writeHead(404).end()
  const packed = fs.existsSync(`${file}.br`)
  if (!packed && !(fs.existsSync(file) && fs.statSync(file).isFile()))
    return res.writeHead(404).end()
  const from = packed ? `${file}.br` : file
  res.writeHead(200, {
    'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
    'content-length': fs.statSync(from).size,
    'cache-control': 'no-store',
    ...(packed && { 'content-encoding': 'br' }),
  })
  fs.createReadStream(from).pipe(res)
}
// This Mac's own browsers, and the simulator's, take localhost as secure without a certificate.
http
  .createServer(answer)
  .listen(PORT + 1, '127.0.0.1', () =>
    console.log(`On this Mac:  http://localhost:${PORT + 1}/`),
  )
https
  .createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, answer)
  .listen(PORT, () => {
    if (address) console.log(`On the phone: https://${address}:${PORT}/`)
  })
