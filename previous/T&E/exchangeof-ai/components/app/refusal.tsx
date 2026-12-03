/* <Refusal> — one sentence, and the details behind a fold (Wave 1 quiet pass, 24 Sep 2026;
   BUILD-SPEC §2.2 item 4, R26, AM-W1-5; DESIGN-DIRECTION X3).

   A refusal is the one moment the product is guaranteed to be read carefully, so it says what
   happened and what to do in words: the message, then the one remedy. The reason CODE (never
   translated, rule 10), the rule's sentence and the audit id are for the person who quotes
   the refusal back to us — they sit in a closed native `<details>` ("Details"), still in the
   server HTML and the accessibility tree, and every refusal still writes its audit_event
   (product.md §0).

   It used to open with an uppercase tracked "REF · code" line and the rule under it, so the
   first thing a refused seller read was a snake_case code and a citation. Both are one click
   away now.

   THE TINT, NOT THE EDGE. A 10% --destructive tint on the neutral hairline, with the red mark
   beside the sentence — never a red edge (founder, 23 Sep 2026). The tint string is
   byte-identical to the one tests/unit/lib/contrast.test.ts reads (every word on it is
   foreground ink). The remedy is a stock `outline` Button: its edge is the neutral hairline,
   so no house control keeps a red edge (AM-W1-5; CONTROL_EDGES no longer lists this file).

   ONE STRUCTURAL CONSTRAINT, and it is load-bearing: e2e/journeys/smoke.spec.ts matches
   /role="alert"[^>]*>(?:(?!<\/div>)[\s\S])*?<code>([a-z_]+)<\/code>/ — the code must be
   reachable from the role="alert" element WITHOUT an intervening </div>. So nothing between
   the alert and the code is a <div>: the sentence is a <p>, the remedy is an <a>, and the
   fold is a <details>. tests/unit/components/app/refusal.test.ts holds it. (The fold's
   <FoldChevron> is an <svg> inside the <summary>, Round 4 §1.6: still no <div> on the way.)

   A CODE NO CATALOGUE KNOWS NEVER CRASHES THE PAGE (SECURITY-R1 hand-off, 25 Sep 2026). Every
   caller looks its rule up in its own area's catalogue (`refusalRule(code)`,
   `anyRefusalRule(code)`, …), and a code the server learned before the catalogue did — the
   step-up, two-step and suspension codes of SECURITY-R1 — came back `undefined`, so the first
   refused seat took the page down at `rule.indexOf`. Now a missing or empty rule is simply not
   printed, a missing sentence falls back to the caller's `fallback` (the area's generic
   refusal sentence) and then to `labels.audited`, and a "sentence" that is really an
   untranslated message-key path (next-intl prints the path in production) or the bare code
   counts as missing — the code is never the headline, it stays in the fold. */
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { FoldChevron } from './fold'

/** A message-key path (`auth.refusals.step_up_required`): what next-intl prints in production
 *  for a key nobody wrote. Never a sentence — a sentence has a space or ends in punctuation. */
const KEY_PATH = /^[A-Za-z_][\w-]*(?:\.[\w-]+)+$/

/** The text when it is a sentence a reader can use, else undefined. */
function sentenceOf(text: unknown, code: string): string | undefined {
  if (typeof text !== 'string') return undefined
  const t = text.trim()
  if (t === '' || t === code || KEY_PATH.test(t)) return undefined
  return t
}

export function Refusal({
  code,
  rule,
  message,
  fallback,
  auditId,
  action,
  labels,
}: {
  code: string
  /** The rule sentence from the caller's catalogue. `undefined`, `null` or `''` when the
   *  catalogue does not know the code yet: nothing is printed for it, and nothing throws. */
  rule: string | null | undefined
  /** The sentence the reader is owed, from the caller's own message map. A map that has no
   *  sentence for this code passes `undefined` — NEVER the code or the server's detail: the
   *  refusal then leads with `fallback`, else `labels.audited` ("This refusal is recorded…"),
   *  which is true of every refusal, and the code stays where it always is, in the fold (Wave 1
   *  closing gate). */
  message: string | null | undefined
  /** The area's generic refusal sentence, shown when `message` is missing. */
  fallback?: string
  auditId?: string
  /* WHAT TO DO NEXT. 85% of refusal messages once named only what failed; the remedy is the
     one button, directly under the sentence. A page-level refusal with no remedy of its own
     passes `{ label: c('refusal.back'), href: areaRoot }`. */
  action?: { label: string; href: string }
  /** `label` names the fold ("Details"), `rule` prefixes the rule sentence ("Rule"),
   *  `audited` is the closing sentence. */
  labels: { label: string; rule: string; audited: string }
}) {
  /* U+2014 EM DASH is the separator every rule map uses: `<citation> — <plain sentence>`.
     The citation ("20 §5 D10") is not for the reader — it goes in `title`, where an operator
     quoting the rule back can still find it, and into the audit row. A string with no em dash
     is shown whole: better a citation than a blank where the rule should be. */
  const ruleText = typeof rule === 'string' && rule.trim() !== code ? rule.trim() : ''
  const dash = ruleText.indexOf(' — ')
  const citation = dash > 0 ? ruleText.slice(0, dash) : null
  const sentence = dash > 0 ? ruleText.slice(dash + 3) : ruleText
  const own = sentenceOf(message, code)
  const said = own ?? sentenceOf(fallback, code) ?? labels.audited

  return (
    <div
      role="alert"
      data-refusal-code={code}
      className="rounded-md border border-border bg-[color-mix(in_srgb,var(--destructive)_10%,transparent)] px-4 py-3.5"
    >
      <p className="m-0 flex gap-2 text-body text-foreground">
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden focusable="false" className="mt-[3px] shrink-0 text-destructive">
          <circle cx="7" cy="7" r="6" fill="none" stroke="currentColor" strokeWidth="1.25" />
          <path d="M7 4v3.5M7 9.6v.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <span>{said}</span>
      </p>

      {action ? (
        <Button asChild variant="outline" size="sm" className="mt-2">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      ) : null}

      <details className="mt-2 text-caption text-foreground/70">
        <summary className="flex w-fit cursor-pointer items-center gap-1 rounded-md pr-1 font-medium transition-colors hover:bg-muted">
          <FoldChevron />
          {labels.label}
        </summary>
        <p className="m-0 mt-1">
          <code>{code}</code>
          {sentence ? (
            <>
              {' · '}
              <span title={citation ?? undefined}>
                {labels.rule}: {sentence}
              </span>
            </>
          ) : null}
          {auditId ? (
            <>
              {' · '}
              <code>{auditId}</code>
            </>
          ) : null}
          {/* Said once: when it is already the headline, the fold does not repeat it. */}
          {said !== labels.audited ? (
            <>
              {' · '}
              {labels.audited}
            </>
          ) : null}
        </p>
      </details>
    </div>
  )
}
