import { afterEach, describe, expect, it } from 'vitest'
import { log, redact, setLogSink } from '@/lib/log'

describe('lib/log redaction', () => {
  afterEach(() => setLogSink((l) => process.stdout.write(l + '\n')))

  it('redacts every recognised credential shape and keeps the prefix', () => {
    const cases: [string, RegExp][] = [
      ['key sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789', /sk-ant-api03-\[REDACTED\]/],
      ['key sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz', /sk-proj-\[REDACTED\]/],
      ['key sk-write-AbCdEfGhIjKl', /sk-write-\[REDACTED\]/],
      ['key sk-0123456789abcdef', /\[REDACTED\]/],
      ['g AIzaSyA1234567890abcdefghij', /AIza\[REDACTED\]/],
      ['gsk_abcdefghijklmnop', /gsk_\[REDACTED\]/],
      ['AKIAIOSFODNN7EXAMPLE', /AKIA\[REDACTED\]/],
      ['ASIAIOSFODNN7EXAMPLE', /ASIA\[REDACTED\]/],
      ['Authorization: Bearer abc.def-ghi_jkl', /Bearer \[REDACTED\]/],
      ['x-api-key: supersecretvalue', /x-api-key: \[REDACTED\]/],
      ['postgres://app_login:hunter2@127.0.0.1:5432/db', /postgres:\/\/app_login:\[REDACTED\]@/],
      ['password=hunter2&x=1', /password=\[REDACTED\]/],
    ]
    for (const [input, expected] of cases) {
      const out = redact(input)
      expect(out, input).toMatch(expected)
      expect(out, input).not.toMatch(/hunter2|EXAMPLE|supersecretvalue|AbCdEf/)
    }
  })

  it('redacts inside structured fields and by key name', () => {
    const lines: string[] = []
    setLogSink((l) => lines.push(l))
    log.info('connector.refusal', { prefix: 'sk-ant-', pasted: 'sk-ant-api03-SECRETSECRETSECRET', nested: { apiKey: 'anything' }, err: new Error('bad key sk-ant-api03-SECRETSECRETSECRET') })
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toMatch(/SECRETSECRET/)
    expect(lines[0]).toMatch(/"apiKey":"\[REDACTED\]"/)
    const parsed = JSON.parse(lines[0]) as { level: string; event: string }
    expect(parsed.level).toBe('info')
    expect(parsed.event).toBe('connector.refusal')
  })

  it('is idempotent', () => {
    const once = redact('sk-ant-api03-AbCdEfGhIjKlMnOp')
    expect(redact(once)).toBe(once)
  })
})
