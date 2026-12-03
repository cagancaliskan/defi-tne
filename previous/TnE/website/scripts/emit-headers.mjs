#!/usr/bin/env node
/* Writes the §12 header set into both host formats, so the build is portable.
   §3: "Do not take a platform dependency you cannot walk away from." */
import { writeFileSync, readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { securityHeaders } from './headers.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const entries = Object.entries(securityHeaders)

// Cloudflare Pages / Netlify
const cf =
  '/*\n' +
  entries.map(([k, v]) => `  ${k}: ${v}`).join('\n') +
  '\n\n# Fonts and hashed chunks are immutable; the HTML is not.\n' +
  '/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n'
writeFileSync(join(root, 'out/_headers'), cf)

// Vercel
const vercel = {
  $schema: 'https://openapi.vercel.sh/vercel.json',
  headers: [
    { source: '/(.*)', headers: entries.map(([key, value]) => ({ key, value })) },
    {
      source: '/_next/static/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
  ],
}
const vp = join(root, 'vercel.json')
const next = JSON.stringify(vercel, null, 2) + '\n'
if (!existsSync(vp) || readFileSync(vp, 'utf8') !== next) writeFileSync(vp, next)

console.log(`  emit-headers: ${entries.length} headers -> out/_headers + vercel.json`)
