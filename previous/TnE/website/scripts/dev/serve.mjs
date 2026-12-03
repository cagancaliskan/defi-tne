#!/usr/bin/env node
/* A static server for out/ that behaves like the hosts this deploys to.

   Needed because `python3 -m http.server` maps /method to a DIRECTORY listing rather than
   to method.html, so a local check would test something no visitor will ever see. This
   also applies the real §12 header set from scripts/headers.mjs, so the CSP is exercised
   locally instead of only in production — which matters when the whole point is that the
   CSP is strict enough to break a mistake. */
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { join, extname } from 'node:path'
import { securityHeaders } from '../headers.mjs'

/* Two production headers are actively harmful over plain HTTP on loopback, and both are
   stripped here — the shipped set in scripts/headers.mjs is untouched.

   upgrade-insecure-requests tells the browser to rewrite every subresource request to
   https://. Against a plain-HTTP dev server nothing answers on TLS, so the stylesheet, the
   fonts and the scripts all fail while the HTML the user typed still loads — a completely
   unstyled page. Chrome exempts loopback as a "potentially trustworthy" origin; not every
   browser does, and relying on that is how a local check tests something the user is not
   seeing.

   Strict-Transport-Security is worse: a browser that honours it against 127.0.0.1 forces
   HTTPS on that origin for TWO YEARS, breaking every other project on the machine that
   serves over http on loopback. It is meaningless without TLS and dangerous with it.

   Everything else — the full strict CSP included — is served exactly as production does,
   because the CSP is the part worth exercising locally. */
const LOCAL_HEADERS = Object.fromEntries(
  Object.entries(securityHeaders)
    .filter(([k]) => k !== 'Strict-Transport-Security')
    .map(([k, v]) => [
      k,
      k === 'Content-Security-Policy'
        ? v.split('; ').filter((d) => d !== 'upgrade-insecure-requests').join('; ')
        : v,
    ]),
)

const ROOT = join(process.cwd(), 'out')
const PORT = Number(process.env.PORT ?? 4321)
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

async function resolve(pathname) {
  const p = decodeURIComponent(pathname)
  const candidates = p.endsWith('/')
    ? [join(ROOT, p, 'index.html'), join(ROOT, p.replace(/\/$/, '') + '.html')]
    : [join(ROOT, p), join(ROOT, p + '.html'), join(ROOT, p, 'index.html')]
  for (const c of candidates) {
    try {
      if ((await stat(c)).isFile()) return c
    } catch {}
  }
  return null
}

const handler = async (req, res) => {
  const url = new URL(req.url, 'http://localhost')
  const file = await resolve(url.pathname)
  for (const [k, v] of Object.entries(LOCAL_HEADERS)) res.setHeader(k, v)
  if (!file) {
    const nf = join(ROOT, '404.html')
    try {
      const body = await readFile(nf)
      res.writeHead(404, { 'Content-Type': TYPES['.html'] })
      return res.end(body)
    } catch {
      res.writeHead(404)
      return res.end('not found')
    }
  }
  const body = await readFile(file)
  res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' })
  res.end(body)
}

/* Bound on BOTH loopback stacks, and only loopback — never 0.0.0.0, which would put the
   build on the local network.

   Two listeners rather than one because `localhost` resolves to ::1 on macOS while
   127.0.0.1 is v4, and a browser that has cached an HSTS entry against one of those origins
   from some other project will force HTTPS on it forever. Serving both means there is
   always a clean origin to fall back to. */
const hosts = ['127.0.0.1', '::1']
let up = 0
for (const host of hosts) {
  createServer(handler)
    .listen(PORT, host, () => {
      if (++up === 1) {
        console.log(`  serving out/ on http://127.0.0.1:${PORT}  and  http://localhost:${PORT}`)
        console.log('  production headers, minus HSTS and upgrade-insecure-requests (see the note above)')
      }
    })
    .on('error', (e) => {
      if (e.code !== 'EADDRINUSE' && e.code !== 'EAFNOSUPPORT') throw e
    })
}
