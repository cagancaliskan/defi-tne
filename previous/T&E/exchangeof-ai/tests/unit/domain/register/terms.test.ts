/* The one list of commitment terms (B1-C0, 26 Sep 2026; BUILD-SPEC-W3-7 V5, §3.8).

   What it holds: `PENDING_TERMS` is `VERIFIABLE_TERMS` minus the basics a first save holds and
   the one term nobody enters; every row's label exists in both locales; every clause field the
   terms record carries (`CLAUSE_FIELDS`, lib/actions/register/commitment-core.ts — read from its
   source, so this test never loads the database client) is a verifiable term; and `termState`
   tells its four states apart. The database CHECK equal to `PENDING_TERMS` is B1-S's
   (tests/db/commitment-terms-pending.test.ts). */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  BASICS,
  CITABLE_TERMS,
  PENDING_TERMS,
  TERM_CHOICES,
  TERM_GROUP_LABEL,
  TERM_GROUPS,
  TERM_ORDER,
  VERIFIABLE_KEYS,
  VERIFIABLE_TERMS,
  firstPending,
  isPendingTerm,
  nextTerm,
  pendingAfterBasics,
  termOf,
  termState,
  termsIn,
} from '@/domain/register/terms'
import { ECONOMIC_STRUCTURE, ROLLOVER_TREATMENT } from '@/domain/enums'

const ROOT = process.cwd()

/** `CLAUSE_FIELDS` as the action module declares it, read from source. */
function clauseFields(): string[] {
  const src = readFileSync(join(ROOT, 'lib', 'actions', 'register', 'commitment-core.ts'), 'utf8')
  const m = /export const CLAUSE_FIELDS = \[([\s\S]*?)\] as const/.exec(src)
  if (!m) throw new Error('CLAUSE_FIELDS not found in commitment-core.ts')
  return [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1])
}

/** A message path resolved in one locale's namespace files. */
function message(locale: 'en' | 'tr', path: string): unknown {
  const [ns, ...rest] = path.split('.')
  let node: unknown = JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8'))
  for (const k of rest) node = node && typeof node === 'object' ? (node as Record<string, unknown>)[k] : undefined
  return node
}

describe('VERIFIABLE_TERMS — every row verify mode draws (V5)', () => {
  it('is every clause field, plus instrument, region, data class and promotional: twenty-two rows, each once', () => {
    const clause = clauseFields()
    expect(clause.length).toBeGreaterThan(10)
    for (const f of clause) expect(VERIFIABLE_KEYS, `${f} is a verifiable term`).toContain(f)
    // SR2 (B1-C0's hand-off): region and data class are clause fields now, cited like the rest.
    expect([...VERIFIABLE_KEYS].sort()).toEqual([...new Set([...clause, 'instrument', 'region', 'data_class', 'promotional'])].sort())
    expect(new Set(VERIFIABLE_KEYS).size).toBe(VERIFIABLE_TERMS.length)
    expect(VERIFIABLE_TERMS).toHaveLength(22)
  })

  it('draws in three groups, in order — The money, The exits, Where and how it can be used', () => {
    expect(TERM_GROUPS).toEqual(['money', 'exits', 'where'])
    const order = VERIFIABLE_TERMS.map((t) => TERM_GROUPS.indexOf(t.group))
    expect(order, 'no group interleaves another').toEqual([...order].sort((a, b) => a - b))
    expect(termsIn('money').map((t) => t.key)).toEqual(['amount', 'starts_on', 'ends_on', 'committed_rate', 'min_draw_per_period', 'overage_rate_basis', 'termination_fee'])
    expect(termsIn('where').map((t) => t.key)).toEqual(['instrument', 'region', 'data_class', 'scope_changeable', 'portable', 'promotional'])
    expect(termsIn('exits')).toHaveLength(9)
  })

  it('every clause field carries a citation; the capacity type never does (it follows the provider)', () => {
    for (const f of clauseFields()) expect(CITABLE_TERMS, f).toContain(f)
    expect(termOf('instrument')).toMatchObject({ kind: 'derived', clause: false })
    expect(CITABLE_TERMS).not.toContain('instrument')
  })

  it('every label and group heading exists, non-empty, in English and Turkish', () => {
    const keys = [...VERIFIABLE_TERMS.map((t) => t.label), ...Object.values(TERM_GROUP_LABEL)]
    for (const key of keys) {
      for (const locale of ['en', 'tr'] as const) {
        const v = message(locale, key)
        expect(typeof v === 'string' && v.trim() !== '', `${locale} ${key}`).toBe(true)
      }
    }
  })

  it('a choice term offers exactly its enum', () => {
    expect(TERM_CHOICES.rollover).toEqual(ROLLOVER_TREATMENT)
    expect(TERM_CHOICES.economic_structure).toEqual(ECONOMIC_STRUCTURE)
    expect(TERM_CHOICES.overage_rate_basis).toEqual(['list', 'contracted', 'unknown'])
    for (const key of Object.keys(TERM_CHOICES)) expect(termOf(key)?.kind, key).toBe('choice')
  })
})

describe('PENDING_TERMS — what can be "Not entered yet" (F5, V5)', () => {
  it('is VERIFIABLE_TERMS minus amount, starts, ends and instrument: eighteen keys, in verify order', () => {
    const expected = VERIFIABLE_KEYS.filter((k) => !['amount', 'starts_on', 'ends_on', 'instrument'].includes(k))
    expect(PENDING_TERMS).toEqual(expected)
    expect(PENDING_TERMS).toHaveLength(18)
    // A3's sixteen, plus region and data class.
    expect(PENDING_TERMS).toContain('region')
    expect(PENDING_TERMS).toContain('data_class')
    expect(PENDING_TERMS).toContain('promotional')
  })

  it('no basic is ever pending, and a first save leaves every pending term open', () => {
    for (const b of BASICS) expect(isPendingTerm(b), b).toBe(false)
    expect(pendingAfterBasics()).toEqual([...PENDING_TERMS])
    expect(isPendingTerm('nonsense')).toBe(false)
    expect(isPendingTerm('rollover')).toBe(true)
  })

  it('the flow walks the two sell terms first, then the rest in verify order (walk Z5–Z7)', () => {
    expect(TERM_ORDER.slice(0, 2)).toEqual(['committed_rate', 'model_locked'])
    expect(TERM_ORDER.slice(2)).toEqual(PENDING_TERMS.filter((k) => k !== 'committed_rate' && k !== 'model_locked'))
    expect([...TERM_ORDER].sort()).toEqual([...PENDING_TERMS].sort())
    // After the committed rate, "Save and next" goes to the model lock, not "Minimum draw per period".
    expect(nextTerm('committed_rate', ['model_locked', 'min_draw_per_period'], 'finish')).toBe('model_locked')
  })
})

describe('termState — four states, never confused (A3 W3-D1)', () => {
  const refs = {
    committed_rate: { page: 2, quote: 'USD 0.024 per million tokens', unknown: false },
    rollover: { unknown: true },
    region: { page: null, quote: '  ', unknown: false },
  }

  it('pending: still in terms_pending, whatever its column holds', () => {
    expect(termState(['committed_rate'], refs, 'committed_rate', '0.024')).toBe('pending')
  })

  it('silent: marked "the Order Form doesn\'t say", or a value that is that answer', () => {
    expect(termState([], refs, 'rollover')).toBe('silent')
    expect(termState([], {}, 'overage_rate_basis', 'unknown')).toBe('silent')
    expect(termState([], {}, 'true_up_right', null)).toBe('silent')
  })

  it('uncited: entered, with no page or sentence — a blank quote is no quote', () => {
    expect(termState([], refs, 'region', 'US-East')).toBe('uncited')
    expect(termState([], {}, 'termination_fee', '5000')).toBe('uncited')
  })

  it('entered: cited, or a term that carries no citation', () => {
    expect(termState([], refs, 'committed_rate', '0.024')).toBe('entered')
    expect(termState([], {}, 'promotional', false)).toBe('entered')
    expect(termState([], {}, 'instrument', 'openai_gc')).toBe('entered')
    expect(termState([], {}, 'not_a_term')).toBe('entered')
  })
})

describe('the term flow — firstPending, nextTerm', () => {
  it('firstPending is the first pending term in flow order, or null', () => {
    expect(firstPending(['promotional', 'rollover', 'committed_rate'])).toBe('committed_rate')
    expect(firstPending([])).toBeNull()
  })

  it('finish: the next PENDING term after this one, never wrapping back', () => {
    const pending = ['committed_rate', 'rollover', 'promotional']
    expect(nextTerm('basics', pending, 'finish')).toBe('committed_rate')
    expect(nextTerm('committed_rate', pending, 'finish')).toBe('rollover')
    expect(nextTerm('rollover', pending, 'finish')).toBe('promotional')
    expect(nextTerm('promotional', pending, 'finish')).toBeNull()
    expect(nextTerm('region', ['committed_rate'], 'finish'), 'a skipped term waits for the record').toBeNull()
  })

  it('edit: the next term whatever its state, from the basics to the last', () => {
    expect(nextTerm('basics', [], 'edit')).toBe(TERM_ORDER[0])
    expect(nextTerm(TERM_ORDER[0], [], 'edit')).toBe(TERM_ORDER[1])
    expect(nextTerm(TERM_ORDER[TERM_ORDER.length - 1], [], 'edit')).toBeNull()
  })
})

/* Round 3 · Stage 4 (founder, 9 Oct 2026; plan 3a): the two terms a transfer reads. */
describe('SELL_TERMS — the only "Not entered yet" that stops a sale', () => {
  it('is the committed rate and the model lock, both pending-able terms', async () => {
    const t = await import('@/domain/register/terms')
    expect([...t.SELL_TERMS]).toEqual(['committed_rate', 'model_locked'])
    for (const k of t.SELL_TERMS) expect(t.PENDING_TERMS).toContain(k)
  })

  it('DETAIL_TERMS is every other pending-able term, in flow order, and the two lists split PENDING_TERMS', async () => {
    const t = await import('@/domain/register/terms')
    expect(t.DETAIL_TERMS).toHaveLength(t.PENDING_TERMS.length - t.SELL_TERMS.length)
    expect([...t.SELL_TERMS, ...t.DETAIL_TERMS].sort()).toEqual([...t.PENDING_TERMS].sort())
    expect(t.DETAIL_TERMS).toEqual(t.PENDING_TERMS.filter((k) => !(t.SELL_TERMS as readonly string[]).includes(k)))
  })

  it('sellTermsPending keeps SELL_TERMS order and ignores every other term', async () => {
    const t = await import('@/domain/register/terms')
    expect(t.sellTermsPending(['region', 'model_locked', 'committed_rate'])).toEqual(['committed_rate', 'model_locked'])
    expect(t.sellTermsPending(['rollover', 'region'])).toEqual([])
    expect(t.sellTermsPending(undefined)).toEqual([])
  })
})
