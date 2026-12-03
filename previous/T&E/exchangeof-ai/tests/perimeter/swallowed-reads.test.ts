/* NO READ SWALLOWS ITS OWN FAILURE (debt-register #37, Round 4 · Part 2).

   THE SHAPE. `query().catch(() => [])` makes "the query failed" and "there is nothing" the same
   answer. A job that does it reports success having done nothing (five in lib/jobs/compliance.ts),
   a page that does it shows an empty queue where it should show that it could not be read, and
   nobody is told. The 21 Sep 2026 sweep removed the shape from the read models it found; the
   23 Sep Drizzle sweep found the rest. This test is the ratchet that keeps them gone.

   WHAT IT READS. Every `.catch(` with an INLINE handler (an arrow or a function) in the read
   territory — lib/queries, lib/jobs, lib/db and app — with comments blanked. A handler is one of:

     · it RETHROWS (`throw` in it)                   — fine: a job fails, a page shows its error
                                                        state, `job_run` records `failed`;
     · it LOGS (`log.warn|error|info(…)`) and goes on — someone is told, so it is not a swallow.
                                                        A DOCUMENTED DEGRADE is such a handler with
                                                        the words in the comment above it; only the
                                                        four in DEGRADE_ALLOW may carry them, each with
                                                        a dotted event code in its log line;
     · it does neither                               — SILENT: a finding, unless it is a named
                                                        BEST_EFFORT (not a read the reader sees) or
                                                        CARRIED (found outside the register's 18
                                                        sites; the list only shrinks).

   The register named 18 sites in 12 files: compliance ×5, desk ×2, reverification ×2, holds,
   concentration, friday, workspace, the activity sheet, password, the settings read sheet and the
   db client. Jobs now throw; page reads show the error state; four reads degrade on purpose and say
   so (DEGRADE_ALLOW); `lib/db/client.ts` excuses only 42P01 (tests/db/clock-coherence.test.ts);
   `lib/actions/auth/password.ts` logs and still sends the person's own notice — a try/catch around
   a mail, not a read, so it is not this test's shape (its comment still says DOCUMENTED DEGRADE).

   WHAT IT CANNOT SEE. A handler passed by name that this file does not declare (`.catch(noop)`
   imported); a bare `try { … } catch { return [] }`
   (the other spelling of the same defect, which a block-level scan cannot tell from a legitimate
   cleanup); a failure swallowed one call up (`await f().catch(…)` where `f` itself hides it);
   `lib/actions/**`, `lib/report/**` and `components/**`, which are not read territory. Negative
   controls at the foot prove each classification fires. */
import { describe, expect, it } from 'vitest'

import { lex } from '../helpers/lex'
import { read, repoFiles } from '../helpers/perimeter'

const TERRITORY = ['lib/queries', 'lib/jobs', 'lib/db', 'app']

/** Reads that degrade on purpose: the failure is logged with an event code and the reader sees the
 *  honest absence. Exactly four. Each is one `.catch` in its file. */
export const DEGRADE_ALLOW: readonly { file: string; why: string }[] = [
  { file: 'lib/queries/market/workspace.ts', why: 'the "Price chart →" link is a nicety: without the published series the sheet opens without the link, which says nothing false' },
  { file: 'app/[locale]/(customer)/market/_sheets/activity.tsx', why: "the index's published series only decides whether the chart link is drawn; the sheet's own figures do not depend on it" },
  { file: 'app/[locale]/(customer)/settings/_sheets/read.tsx', why: 'an NDA acceptance that cannot be read shows as not accepted, the safe side: the person is asked again, never told they signed what they did not' },
  { file: 'lib/queries/compliance/holds.ts', why: 'the capacity-use column of the hold list: when it cannot be read the cell shows an em dash, never a guessed percentage' },
]

/** Not a read the reader sees as data: a stream cancelled after a body cap, a check that fails CLOSED. */
export const BEST_EFFORT: readonly { file: string; fragment: string; why: string }[] = [
  { file: 'app/[locale]/(staff)/admin/orgs/find/route.ts', fragment: 'reader.cancel().catch(() => undefined)', why: 'the response stream is being abandoned after the body cap; a failed cancel leaves nothing to report' },
  { file: 'lib/queries/desk/transfer.ts', fragment: ".catch(() => ['settlement_check_failed'])", why: 'fails CLOSED: a check that could not run is returned as a blocker code, so the slice cannot settle on it' },
]

/** Silent swallows found OUTSIDE the register's 18 sites while writing this test (12 Oct 2026). Each is
 *  decided by whoever owns the file; the list only shrinks (a stale row fails). A new silent swallow
 *  does NOT go here: it throws, or it becomes a documented degrade. */
export const CARRIED: readonly { file: string; fragment: string; why: string }[] = [
  { file: 'app/[locale]/(customer)/settings/_sheets/member.tsx', fragment: 'twoStepEnabled(m.userId).catch(() => false)', why: 'a failed read hides the reset button; should log' },
  { file: 'app/[locale]/(customer)/market/_components/market-frame.tsx', fragment: 'loadClockOverride().catch(() => null)', why: 'the clock refresh; with lib/db/client.ts now throwing on anything but 42P01 this swallows it again' },
  { file: 'app/[locale]/(customer)/market/_regions/capacity.tsx', fragment: 'myWants(gate.tenant).catch(() => null)', why: 'a failed read of the seat\'s own wants draws as "none"' },
  { file: 'app/[locale]/(index)/index/governance/page.tsx', fragment: 'readDocumentText(p.storageKey).catch(() => null)', why: 'an object-store read, not a query: a document that cannot be read shows without its text' },
  { file: 'app/[locale]/(index)/index/governance/page.tsx', fragment: 'readDocumentText(data.policies[0].storageKey).catch(() => null)', why: 'an object-store read, not a query' },
  { file: 'app/[locale]/(index)/index/rules/page.tsx', fragment: 'readDocumentText(p.storageKey).catch(() => null)', why: 'an object-store read, not a query' },
  { file: 'app/[locale]/(index)/index/_sheets/proposal.tsx', fragment: 'readDocumentText(found.p.storageKey).catch(() => null)', why: 'an object-store read, not a query' },
  { file: 'app/[locale]/(index)/index/_sheets/cessation.tsx', fragment: 'readDocumentText(docs[0].storageKey).catch(() => null)', why: 'an object-store read, not a query' },
  { file: 'lib/queries/work.ts', fragment: 'countCommitments(ctx).catch(() => 1)', why: 'a failed count reads as one commitment, which only decides which empty state is drawn' },
]

type Kind = 'rethrows' | 'logs' | 'silent'
export type Site = { file: string; line: number; at: number; kind: Kind; lineText: string; event?: string; marked: boolean }

/** The balanced text of the call's argument list starting just after `(`. */
function argsAt(text: string, inString: Uint8Array, open: number): string {
  let depth = 1
  let k = open
  for (; k < text.length; k++) {
    if (inString[k]) continue
    const c = text[k]
    if (c === '(') depth++
    else if (c === ')' && --depth === 0) break
  }
  return text.slice(open, k)
}

/** The text of a `{ … }` block, given the index just after its `{`. */
function argsAtBrace(text: string, inString: Uint8Array, open: number): string {
  let depth = 1
  let k = open
  for (; k < text.length; k++) {
    if (inString[k]) continue
    const c = text[k]
    if (c === '{') depth++
    else if (c === '}' && --depth === 0) break
  }
  return text.slice(open, k)
}

/** The words `DOCUMENTED DEGRADE` in a comment above this handler, nearer than 2200 characters and with
 *  no other `.catch(` between the comment and it (so one comment excuses one handler). */
function markedAbove(src: string, text: string, at: number): boolean {
  const mark = src.lastIndexOf('DOCUMENTED DEGRADE', at)
  return mark >= 0 && at - mark <= 2200 && !text.slice(mark, at).includes('.catch(')
}

/** Every `.catch(` with an inline handler in one source. */
export function sitesOf(file: string, src: string): Site[] {
  const { text, inString } = lex(src)
  const out: Site[] = []
  for (const m of text.matchAll(/\.catch\(/g)) {
    if (inString[m.index!]) continue
    const open = m.index! + m[0].length
    let args = argsAt(text, inString, open)
    let declAt = m.index!
    const named = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(args)
    if (named) {
      // a handler passed by name: judge the function it names, when this file declares it
      const decl = new RegExp(`(?:\\bfunction\\s+|\\b(?:const|let)\\s+)${named[1]!.replace(/\$/g, '\\$')}\\b`).exec(text)
      if (!decl) continue
      declAt = decl.index
      const brace = text.indexOf('{', decl.index)
      const nl = text.indexOf('\n', decl.index)
      args = brace >= 0 && (nl < 0 || brace < nl + 400) ? argsAtBrace(text, inString, brace + 1) : text.slice(decl.index, nl < 0 ? undefined : nl)
    }
    if (!/=>|\bfunction\b/.test(args) && !named) continue
    const kind: Kind = /\bthrow\b/.test(args) ? 'rethrows' : /\b(?:log\.(?:warn|error|info|debug)|console\.(?:warn|error))\(/.test(args) ? 'logs' : 'silent'
    const line = text.slice(0, m.index!).split('\n').length
    const lineStart = text.lastIndexOf('\n', m.index!) + 1
    const event = /\blog\.\w+\(\s*(['"`])([a-z0-9_.]+)\1/.exec(args)?.[2]
    out.push({
      file,
      line,
      at: m.index!,
      kind,
      lineText: src.slice(lineStart, src.indexOf('\n', m.index!) < 0 ? undefined : src.indexOf('\n', m.index!)).trim(),
      event,
      marked: markedAbove(src, text, declAt),
    })
  }
  return out
}

const FILES = repoFiles(TERRITORY)
const ALL = FILES.flatMap((f) => sitesOf(f, read(f)))
const once = (file: string, fragment: string) => ALL.filter((s) => s.file === file && s.lineText.includes(fragment))

describe('no read swallows its own failure (debt #37)', () => {
  it('reads lib/queries, lib/jobs, lib/db and app', () => {
    for (const f of ['lib/jobs/compliance.ts', 'lib/queries/compliance/holds.ts', 'lib/db/client.ts', 'app/[locale]/(customer)/market/_sheets/activity.tsx']) expect(FILES, f).toContain(f)
    expect(ALL.length, 'the scan finds handlers').toBeGreaterThan(5)
  })

  it('DEGRADE_ALLOW is four, each with a reason', () => {
    expect(DEGRADE_ALLOW).toHaveLength(4)
    expect(new Set(DEGRADE_ALLOW.map((d) => d.file)).size).toBe(4)
    for (const d of DEGRADE_ALLOW) expect(d.why.length, d.file).toBeGreaterThan(20)
  })

  it('a logged handler is not a swallow (someone is told); the DOCUMENTED degrades are exactly the four on DEGRADE_ALLOW — each marked, with a dotted event code', () => {
    const logged = ALL.filter((s) => s.kind === 'logs')
    const allowed = new Set(DEGRADE_ALLOW.map((d) => d.file))
    expect(
      logged.filter((s) => s.marked && !allowed.has(s.file)).map((s) => `${s.file}:${s.line}  claims DOCUMENTED DEGRADE but is not on DEGRADE_ALLOW`),
      'a fifth documented degrade needs the founder: a read that cannot be read should show the error state',
    ).toEqual([])
    for (const d of DEGRADE_ALLOW) {
      const mine = logged.filter((s) => s.file === d.file && s.marked)
      expect(mine.length, `${d.file}: exactly one marked, logged handler (a stale row, or a second degrade)`).toBe(1)
      expect(mine[0]!.event, `${d.file}:${mine[0]!.line} logs with a dotted event code`).toBeTruthy()
    }
    // a marker over a handler that does not log is a degrade nobody hears about
    expect(ALL.filter((s) => s.kind === 'silent' && s.marked).map((s) => `${s.file}:${s.line}`), 'a DOCUMENTED DEGRADE logs').toEqual([])
  })

  it('no silent swallow: every `.catch(() => …)` that neither rethrows nor logs is a named BEST_EFFORT or CARRIED row', () => {
    const named = [...BEST_EFFORT, ...CARRIED]
    const silent = ALL.filter((s) => s.kind === 'silent')
    const unnamed = silent.filter((s) => !named.some((n) => n.file === s.file && s.lineText.includes(n.fragment)))
    expect(
      unnamed.map((s) => `${s.file}:${s.line}  ${s.lineText.slice(0, 110)}`),
      'a failed read must not read as an empty one: let it throw (jobs fail, pages show the error state) or log it as a DOCUMENTED DEGRADE',
    ).toEqual([])
  })

  it('BEST_EFFORT and CARRIED only shrink: each row is still one live silent site, and says why', () => {
    for (const n of [...BEST_EFFORT, ...CARRIED]) {
      const hits = once(n.file, n.fragment)
      expect(hits.length, `${n.file}: "${n.fragment}" is gone or doubled — delete or fix its row (${n.why})`).toBe(1)
      expect(hits[0]!.kind, `${n.file}:${hits[0]!.line} no longer swallows silently: delete its row`).toBe('silent')
      expect(n.why.length).toBeGreaterThan(10)
    }
  })

  it('lib/db/client.ts catches only 42P01 (undefined_table): no handler of its own swallows', () => {
    const src = read('lib/db/client.ts')
    expect(src).toMatch(/code\)? === '42P01'/)
    expect(ALL.filter((s) => s.file === 'lib/db/client.ts' && s.kind === 'silent')).toEqual([])
    // the two catch sites rethrow everything that is not a missing table
    expect(src.match(/if \(isMissingRelation\(e\)\) (?:return|return \[\])\n\s+throw e/g)?.length).toBe(2)
  })

  it('the scan bites (negative control): each classification fires on a snippet', () => {
    const kinds = (src: string) => sitesOf('x.ts', src).map((s) => s.kind)
    expect(kinds('const a = await tx`select 1`.catch(() => [])')).toEqual(['silent'])
    expect(kinds('await q(tx, raw`select 1`).catch(() => [] as never[])')).toEqual(['silent'])
    expect(kinds('await q().catch((_e) => null)')).toEqual(['silent'])
    expect(kinds('await q().catch(async () => {\n  return []\n})')).toEqual(['silent'])
    expect(kinds("await q().catch((e: unknown) => {\n  log.warn('a.b_c', { error: e })\n  return []\n})")).toEqual(['logs'])
    expect(kinds('await q().catch((e) => {\n  throw new Error(String(e))\n})')).toEqual(['rethrows'])
    expect(kinds('await q().catch(handle)')).toEqual([])
    expect(kinds("function unread(e: unknown): string[] {\n  log.warn('a.b', { error: e })\n  return []\n}\nawait q().catch(unread)")).toEqual(['logs'])
    expect(kinds('function quiet(): string[] {\n  return []\n}\nawait q().catch(quiet)')).toEqual(['silent'])
    expect(kinds('const quiet = () => []\nawait q().catch(quiet)')).toEqual(['silent'])
    expect(kinds('// await q().catch(() => [])\nconst s = "q.catch(() => [])"')).toEqual([])
    const [site] = sitesOf('x.ts', "/* DOCUMENTED DEGRADE: x */\nawait q().catch((e) => {\n  log.warn('market.x_unread', { error: e })\n  return []\n})")
    expect(site).toMatchObject({ kind: 'logs', event: 'market.x_unread', marked: true })
    expect(sitesOf('x.ts', "await q().catch((e) => {\n  log.warn('a.b', {})\n  return []\n})")[0]!.marked).toBe(false)
  })
})
