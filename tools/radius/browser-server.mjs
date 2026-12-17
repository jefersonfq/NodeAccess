import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { realpath, readFile, stat } from 'node:fs/promises'
import { isIPv4 } from 'node:net'

const directory = fileURLToPath(new URL('../../apps/frontend/dist/', import.meta.url))
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' }

// The caller supplies only the address inspected from its disposable API container.
export async function startBrowserServer(apiUrl) {
  const target = new URL(apiUrl), parts = target.hostname.split('.').map(Number)
  if (target.protocol !== 'http:' || !isIPv4(target.hostname) || target.port !== '3000'
    || target.pathname !== '/' || target.search || target.hash || target.username || target.password
    || !(parts[0] === 10 || (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) || (parts[0] === 192 && parts[1] === 168))) throw new Error('INVALID_LAB_API')
  const base = await realpath(directory)
  let port
  const server = http.createServer(async (request, response) => {
    const reject = status => { response.writeHead(status); response.end() }
    if (request.headers.host !== `127.0.0.1:${port}` || !request.url?.startsWith('/') || request.url.startsWith('//')) return reject(403)
    if (request.url.startsWith('/api/v1/')) {
      const upstream = http.request(new URL(request.url, target), { method: request.method,
        headers: { ...request.headers, host: target.host }, timeout: 15_000 }, incoming => {
        response.writeHead(incoming.statusCode ?? 502, incoming.headers); incoming.pipe(response)
      })
      upstream.on('timeout', () => upstream.destroy())
      upstream.on('error', () => { if (!response.headersSent) reject(502); else response.destroy() })
      request.on('aborted', () => upstream.destroy())
      response.on('close', () => upstream.destroy())
      request.pipe(upstream)
      return
    }
    if (!['GET', 'HEAD'].includes(request.method)) return reject(405)
    try {
      const pathname = decodeURIComponent(request.url.split('?')[0])
      if (pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').includes('..')) return reject(403)
      let candidate = path.resolve(base, `.${pathname}`)
      if (candidate !== base && !candidate.startsWith(base + path.sep)) return reject(403)
      try { if (!(await stat(candidate)).isFile()) candidate = path.join(base, 'index.html') }
      catch { if (path.extname(pathname)) return reject(404); candidate = path.join(base, 'index.html') }
      const actual = await realpath(candidate)
      if (!actual.startsWith(base + path.sep)) return reject(403)
      const content = await readFile(actual)
      response.writeHead(200, { 'content-type': mime[path.extname(actual)] ?? 'application/octet-stream',
        'content-length': content.length, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      response.end(request.method === 'HEAD' ? undefined : content)
    } catch { reject(404) }
  })
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve) })
  port = server.address().port
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve()); server.closeAllConnections()
  }) }
}
