/* Fakes for the real connectors' unit tests (Round 4 · Part 3 · Stage A, lane L10): a send that records every request and
   answers from a script, and a secret store holding one value. No network, no database. */
import type { ConnectorAnswer, ConnectorRequest, ConnectorSend } from '@/adapters/real/connectors/shared'
import type { SecretStore } from '@/adapters/types'

export type Scripted = { status?: number; json?: unknown; text?: string } | ((req: ConnectorRequest) => { status?: number; json?: unknown; text?: string })

/** A send answering each request with the next scripted answer (or the matcher's), recording what it was asked. */
export function scriptedSend(answers: Scripted[]): { send: ConnectorSend; sent: ConnectorRequest[] } {
  const sent: ConnectorRequest[] = []
  const queue = [...answers]
  const send: ConnectorSend = async (req): Promise<ConnectorAnswer> => {
    sent.push(req)
    const next = queue.shift()
    if (!next) throw new Error(`unexpected request ${req.method} ${req.url}`)
    const a = typeof next === 'function' ? next(req) : next
    const json = a.json ?? null
    return { status: a.status ?? 200, json, text: a.text ?? (json === null ? '' : JSON.stringify(json)), requestId: 'req_fake' }
  }
  return { send, sent }
}

/** A secret store with one value under any name; records the names read. */
export function oneSecret(value: string): SecretStore & { read: string[] } {
  const read: string[] = []
  return {
    read,
    async put() {},
    async exists() {
      return true
    },
    async revoke() {},
    async withSecret(name, fn) {
      read.push(name)
      return fn(value)
    },
  }
}

export const TODAY = () => '2026-10-12'
