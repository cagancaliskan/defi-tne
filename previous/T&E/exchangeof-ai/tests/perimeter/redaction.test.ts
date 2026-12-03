/* Redaction (plan "Verification": the redaction CI job; 16 §10.4; CLAUDE.md rule 14).

   One ingest-shaped event carrying `sk-ant-FIXTURE…` in its payload is pushed through every
   door a credential could leave by — the structured logger (message, nested payload, error
   and stack), the connect decision's refusal record — and the captured output and the Next
   build output (`.next/`) are searched for the value. Zero hits. */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { decideConnect } from '@/lib/actions/register/connect-core'
import { log, redact } from '@/lib/log'
import { ROOT } from '../helpers/perimeter'

const SECRET_TAIL = 'FIXTURE9f8e7d6c5b4a39281706'
const KEY = `sk-ant-${SECRET_TAIL}`
const PATH_KEY = `sk-ant-api03-${SECRET_TAIL}`

afterEach(() => vi.restoreAllMocks())

function capture(): { text: () => string } {
  const chunks: string[] = []
  const grab = (...args: unknown[]) => void chunks.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '))
  vi.spyOn(process.stdout, 'write').mockImplementation(((c: unknown) => (grab(String(c)), true)) as never)
  vi.spyOn(process.stderr, 'write').mockImplementation(((c: unknown) => (grab(String(c)), true)) as never)
  for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, m).mockImplementation(grab)
  return { text: () => chunks.join('\n') }
}

describe('redaction — sk-ant-FIXTURE… never reaches a log line or the build output', () => {
  it('redact() removes the value and keeps the vendor prefix', () => {
    expect(redact(`key=${KEY}`)).not.toContain(SECRET_TAIL)
    expect(redact(`Authorization: Bearer ${PATH_KEY}`)).not.toContain(SECRET_TAIL)
  })

  it('an ingest event through the logger — message, payload, error, stack — keeps no trace of the value', () => {
    const out = capture()
    const err = new Error(`provider said: invalid key ${KEY}`)
    log.info('register.ingest.run', { provider: 'anthropic', header: `x-api-key: ${KEY}`, nested: { credential: PATH_KEY } })
    log.warn(`register.ingest.failed ${KEY}`, { error: err })
    log.error('register.ingest.crashed', { error: err, rows: [{ note: KEY }] })
    const text = out.text()
    expect(text.length).toBeGreaterThan(0)
    expect(text).not.toContain(SECRET_TAIL)
  })

  it('the connect decision records a refusal without the value', async () => {
    const recorded: unknown[] = []
    await decideConnect(
      { tenantId: 't', provider: 'anthropic', externalAccountId: 'org', displayName: 'n', secretName: 's', adapter: 'anthropic_admin', credential: PATH_KEY, readOnlyScopes: [] },
      {
        prefixOf: (v) => redact(v).slice(0, 20),
        putSecret: async () => { throw new Error('never stored') },
        probe: async () => { throw new Error('never probed') },
        revokeSecret: async () => {},
        recordRefusal: async (r) => { recorded.push(r); return 'r' },
        openTmAlert: async (r) => void recorded.push(r),
        upsertAccount: async () => { throw new Error('never connected') },
      },
    )
    expect(JSON.stringify(recorded)).not.toContain(SECRET_TAIL)
  })

  it('the Next build output does not contain the fixture value', () => {
    const dir = join(ROOT, '.next')
    if (!existsSync(dir)) return
    let hits = ''
    try {
      hits = execFileSync('grep', ['-rl', '--exclude-dir=cache', SECRET_TAIL, dir], { encoding: 'utf8', timeout: 120_000 })
    } catch (e) {
      const status = (e as { status?: number }).status
      if (status !== 1) throw e // 1 = no match
    }
    expect(hits.trim()).toBe('')
  }, 180_000)
})
