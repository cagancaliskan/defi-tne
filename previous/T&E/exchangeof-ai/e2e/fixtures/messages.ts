/* The journeys press buttons by their visible names, and those names are the messages files'
   own strings — read from `messages/{en,tr}/<area>.json`, never retyped. A renamed button
   then fails here with the key it was looked up by, not with a timeout on a string that
   used to be true. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Locale = 'en' | 'tr'

const cache = new Map<string, unknown>()

function bundle(locale: Locale, area: string): unknown {
  const key = `${locale}/${area}`
  if (!cache.has(key)) cache.set(key, JSON.parse(readFileSync(join(__dirname, '..', '..', 'messages', locale, `${area}.json`), 'utf8')))
  return cache.get(key)
}

/** `msg('tr', 'transfers', 'settlement.sign')` → "Takas fiyatını imzala". */
export function msg(locale: Locale, area: string, path: string): string {
  let node: unknown = bundle(locale, area)
  for (const part of path.split('.')) {
    if (node && typeof node === 'object' && part in (node as Record<string, unknown>)) node = (node as Record<string, unknown>)[part]
    else throw new Error(`e2e/fixtures/messages: ${locale}/${area}.json has no ${path}`)
  }
  if (typeof node !== 'string') throw new Error(`e2e/fixtures/messages: ${locale}/${area}.json ${path} is not a string`)
  return node
}

/** An exact-match regex for a message, ignoring surrounding whitespace. */
export function exactly(text: string): RegExp {
  return new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`)
}
