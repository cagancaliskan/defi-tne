/* Homonyms (plan v4.1 §2.5; 22 Sep 2026).

   Four pairs of labels that meet on the same screen of the market workspace and mean
   different things. In Turkish three of them collapsed into one word before 22 Sep:

     · `browse.bidLift` was "Kaldır" — which is also `paymentMethod.deactivate`, "remove".
       A buyer's one CTA on the ticket read as "delete" beside the payment-method row that
       the preflight links to. It is "Al" (buy) now.
     · `board.offers` is a NEW key beside `nav.quotes`: "Teklif" is both an offer on the
       board and a seller's quote on a request, so the board says "Satış ilanları".
     · `rfq.deadline` and `rfq.transferBy` are two dates on one request record — the quote
       deadline and the transfer-by date — and the request sheet shows both. They were
       nearly renamed to one "Deadline" globally (v3 step 9); two dates need two names.
     · `common.thread.lane.listing` (TR) was the same word as `nav.quotes`; it is "İlan".

   The values were fixed in messages/**; key paths did not change. This test pins that
   they stay different, in the MERGED bundles the app actually loads
   (`.generated/messages/{en,tr}.json`, written by `pnpm merge-messages`, the same files
   tests/perimeter/inv-24-message-keys.test.ts reads). It compares the two values of each
   pair and nothing else — it does not pin the words, so a better translation later is
   free to land; collapsing a pair back into one word is not. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..', '..', '..')
const LOCALES = ['en', 'tr'] as const
type Locale = (typeof LOCALES)[number]

type Tree = { [k: string]: string | Tree }
const bundle = (l: Locale): Tree => JSON.parse(readFileSync(join(ROOT, '.generated', 'messages', `${l}.json`), 'utf8')) as Tree

/** The string at a dotted path (`market-buyer.browse.bidLift`); throws on a missing or
 *  non-string leaf, so a renamed key fails loudly here instead of comparing two undefineds
 *  (which are equal, and would fail for the wrong reason) or two objects. */
function at(tree: Tree, path: string): string {
  let node: string | Tree | undefined = tree
  for (const k of path.split('.')) node = typeof node === 'object' ? node[k] : undefined
  if (typeof node !== 'string') throw new Error(`${path}: no message string at this key`)
  return node
}

/** Pairs that must differ in BOTH locales. */
const BOTH: [string, string, string][] = [
  ['market-buyer.browse.bidLift', 'market-buyer.paymentMethod.deactivate', 'the lift CTA is not the word for removing a payment method'],
  ['market-buyer.rfq.deadline', 'market-buyer.rfq.transferBy', 'a request carries two dates, and they need two names'],
  ['market-common.board.offers', 'market-common.nav.quotes', 'an offer on the board is not a quote on a request'],
]

/** Pairs that must differ in one locale (they may legitimately coincide in the other). */
const ONE: [Locale, string, string, string][] = [
  ['tr', 'common.thread.lane.listing', 'market-common.nav.quotes', 'the listing lane of a thread is not the quotes rail item'],
]

describe('Turkish homonyms stay resolved (plan v4.1 §2.5)', () => {
  const bundles = Object.fromEntries(LOCALES.map((l) => [l, bundle(l)])) as Record<Locale, Tree>

  for (const l of LOCALES) {
    for (const [a, b, why] of BOTH) {
      it(`${l}: ${a} ≠ ${b} — ${why}`, () => {
        const va = at(bundles[l], a)
        const vb = at(bundles[l], b)
        expect(va.trim().toLowerCase(), `${l}: "${va}" is both ${a} and ${b}`).not.toBe(vb.trim().toLowerCase())
      })
    }
  }

  for (const [l, a, b, why] of ONE) {
    it(`${l}: ${a} ≠ ${b} — ${why}`, () => {
      const va = at(bundles[l], a)
      const vb = at(bundles[l], b)
      expect(va.trim().toLowerCase(), `${l}: "${va}" is both ${a} and ${b}`).not.toBe(vb.trim().toLowerCase())
    })
  }
})
