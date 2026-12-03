#!/usr/bin/env tsx
/* Pre-flight for anything that listens. Cagan's global rule: "Check the port before
   starting anything. If the usual port is busy, find out what is on it. Do not let the
   tool pick the next free one." Refuses (exit 1) when 3000 or 5432 is held by a process
   that is not this project's own dev server or this project's own compose database, and
   prints the lsof line so the human can decide. `pnpm ports -- 3000` checks one port. */
import { execSync } from 'node:child_process'
import { basename } from 'node:path'

const root = process.cwd()
const project = basename(root)
const args = process.argv.slice(2).filter((a) => /^\d+$/.test(a)).map(Number)
const ports = args.length ? args : [3000, 5432]

function sh(cmd: string): string {
  try {
    return execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    return ''
  }
}

let refuse = false
for (const port of ports) {
  const out = sh(`lsof -nP -iTCP:${port} -sTCP:LISTEN`).trim()
  if (!out) {
    console.log(`  ports: ${port} free`)
    continue
  }
  const lines = out.split('\n').slice(1)
  for (const line of lines) {
    const [cmd, pid] = line.split(/\s+/)
    const cwd = sh(`lsof -a -p ${pid} -d cwd -Fn`).split('\n').find((l) => l.startsWith('n'))?.slice(1) ?? ''
    const ours = cwd === root
    let composeOurs = false
    if (port === 5432 && /docker|com\.docker/i.test(cmd)) {
      const ps = sh(`docker compose -p ${project} ps --format json db`)
      composeOurs = /"State":\s*"running"/.test(ps) || /running/.test(ps)
    }
    if (ours || composeOurs) {
      console.log(`  ports: ${port} held by this project (${cmd} pid ${pid}) — reuse it, do not start a second one`)
    } else {
      refuse = true
      console.error(`  ports: ${port} is held by a process NOT from this project — refusing to start.`)
      console.error(`    ${line}`)
      console.error(`    cwd: ${cwd || '(unknown)'}`)
      console.error(`    Stop it yourself if it is yours and stale; never kill what you did not start.`)
    }
  }
}
process.exit(refuse ? 1 : 0)
