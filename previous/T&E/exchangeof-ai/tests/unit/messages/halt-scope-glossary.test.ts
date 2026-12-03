/* One truthful halt glossary (T19, Wave 0, 24 Sep 2026).

   A halt scope was described twice and the two disagreed: the compliance page's select and
   chips (`compliance.halts.scopeGloss`) said "every listing from one provider stops", the
   regulator's register (`admin.states.haltScope`) said "nothing new is listed for one
   provider" — and both over-claimed. What each scope actually stops is what the code reads:

     seller               payouts to that seller (market.assert_payout_allowed, 0007;
                          settlementBlockers, lib/actions/transfers/core/settlement.ts)
     settlement_run       every payout — `scope_ref` is not read (same two places)
     index_publication    publication (openPublicationHalt, lib/queries/index/read.ts)
     secret_reads         credential reads, and the ingest that needs them
                          (adapters/mock/secret-store.ts, SECRET_READ_HALT_SCOPES)
     all                  those three, and not matching or listing
     provider_listings    nothing reads it: it is recorded, listings stay open
     instrument_listings  the same

   So there is one text per scope, identical in both files, per locale; the two scopes that
   stop nothing must not say "stop"; and the halt's confirmation no longer promises that
   "everything inside the scope stops". Read from `messages/**` directly — the source the
   merged bundle is built from.

   NOTHING TELLS A MEMBER (Wave 0 residual, verdict-1 #5). The `halt_notices` job
   (lib/jobs/compliance.ts) only stamps `ops.halt.disclosed_to_members_at` four hours after
   an open halt and writes an audit row; nothing sends the `halt.notice` mail and no member
   page reads the column. So no halt text may say members are told, notified or announced
   to, and none may promise a four-hour notice. And no officer "may halt trading": the
   seats hold payouts, index publication and credential reads (lib/auth/roles.ts), and no
   scope stops matching or listing (D1).

   THE STAMP IS A MARK, NOT A NOTICE (Wave 0 round 3, verdict2-1 #4 and #5). Round 2 turned
   "members notified" into "member notice recorded" — still a done-group chip telling the
   officer a notice exists. The column records only that CB4's four hours ran out, so the
   page said "four-hour mark passed — no member notice is sent" in the neutral group, and
   "inside the four-hour window" before it; since debt register #71 (Round 4 · Part 2) the
   mark is one neutral chip, "Past the member notice window" (pinned at the end of this file),
   and those two keys are gone. The words say "four" because the fact
   (`compliance.halt_notice_hours_cb4`) and the job's interval say four; the drift between
   them is pinned here. And the regulator's empty register no longer says trading "ran
   uninterrupted": no halt scope stops trading, and an organisation suspended in /admin/orgs
   stops it without writing a halt row, so the list cannot know that. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { fact } from '@/content/facts'
import { HALT_SCOPE } from '@/domain/enums'

const ROOT = join(__dirname, '..', '..', '..')
const LOCALES = ['en', 'tr'] as const

type Tree = { [k: string]: string | Tree }
const load = (locale: string, ns: string): Tree => JSON.parse(readFileSync(join(ROOT, 'messages', locale, `${ns}.json`), 'utf8')) as Tree
const at = (t: Tree, path: string): Tree | string | undefined =>
  path.split('.').reduce<Tree | string | undefined>((node, k) => (node && typeof node === 'object' ? node[k] : undefined), t)
/** Every string under a subtree, with its dotted path. */
const leaves = (t: Tree | string | undefined, path: string): [string, string][] =>
  typeof t === 'string' ? [[path, t]] : t ? Object.entries(t).flatMap(([k, v]) => leaves(v, `${path}.${k}`)) : []

describe('halt scopes — one text, in both places, per locale', () => {
  for (const locale of LOCALES) {
    const compliance = at(load(locale, 'compliance'), 'halts.scopeGloss') as Record<string, string>
    const admin = at(load(locale, 'admin'), 'states.haltScope') as Record<string, string>

    it(`${locale}: every scope is described, in both glossaries, and nothing else is`, () => {
      expect(Object.keys(compliance).sort()).toEqual([...HALT_SCOPE].sort())
      expect(Object.keys(admin).sort()).toEqual([...HALT_SCOPE].sort())
    })

    it.each(HALT_SCOPE.map((s) => [s]))(`${locale}: %s reads the same on /compliance/halts and on the regulator’s register`, (scope) => {
      expect(compliance[scope]).toBeTruthy()
      expect(admin[scope]).toBe(compliance[scope])
    })
  }

  it('en: the two listing scopes, which nothing enforces yet, do not claim to stop anything', () => {
    const gloss = at(load('en', 'compliance'), 'halts.scopeGloss') as Record<string, string>
    for (const scope of ['provider_listings', 'instrument_listings']) {
      expect(gloss[scope]).not.toMatch(/stop|halt|nothing new/i)
    }
  })

  it('en: `all` names what it stops and does not claim the whole venue', () => {
    const gloss = at(load('en', 'compliance'), 'halts.scopeGloss') as Record<string, string>
    expect(gloss.all).not.toMatch(/whole venue|everything/i)
    for (const word of ['payouts', 'index', 'credential']) expect(gloss.all).toContain(word)
  })

  it.each(LOCALES.map((l) => [l]))('%s: the halt confirmation no longer promises that everything in the scope stops', (locale) => {
    const consequence = at(load(locale, 'compliance'), 'halts.confirm.consequence') as string
    expect(consequence).toBeTruthy()
    expect(consequence).not.toMatch(/Everything inside the scope stops|Kapsam içindeki her şey/i)
  })

  /* EN and TR words for a promise to a member: told, notified, announced, a four-hour
     notice, a notice "recorded" or "sent". A NEGATED sending is the truth and stays allowed —
     "no member notice is sent", "üyelere bildirim gönderilmez" — so `sent` is caught only
     without a "no" before it, and TR's `gönderil…` only in its affirmative forms. */
  const MEMBER_PROMISE: Record<(typeof LOCALES)[number], RegExp> = {
    en: /\btold\b|notified|announced|four hours|notice recorded|(?<!\bno (?:member )?)notice (?:is |was |will be )?sent/i,
    tr: /duyurul|bildirilir|bildirildi|bildirilecek|bildirimi? (?:gönderilir|gönderildi|gönderilecek|kaydedildi|yapılır|yapıldı)|dört saat içinde/i,
  }

  it('the promise pattern catches the round-2 wording and lets the negation through', () => {
    for (const promise of ['member notice recorded', 'members were notified', 'a notice is sent', 'notice was sent within four hours']) expect(promise).toMatch(MEMBER_PROMISE.en)
    for (const truth of ['four-hour mark passed — no member notice is sent', 'No member notice is sent when it passes.']) expect(truth).not.toMatch(MEMBER_PROMISE.en)
    for (const promise of ['üye bildirimi kaydedildi', 'üyelere bildirim gönderildi', 'dört saat içinde bildirilir']) expect(promise).toMatch(MEMBER_PROMISE.tr)
    for (const truth of ['dört saatlik süre doldu — üyelere bildirim gönderilmez', 'Süre dolduğunda üyelere bildirim gönderilmez.']) expect(truth).not.toMatch(MEMBER_PROMISE.tr)
  })

  it.each(LOCALES.map((l) => [l]))('%s: no halt text, and nothing the regulator reads, promises members a notice the code never sends', (locale) => {
    const texts = [
      ...leaves(at(load(locale, 'compliance'), 'halts'), 'compliance.halts'),
      ...leaves(at(load(locale, 'admin'), 'states.haltScope'), 'admin.states.haltScope'),
      ...leaves(at(load(locale, 'admin'), 'regulator'), 'admin.regulator'),
    ]
    expect(texts.length).toBeGreaterThan(40)
    for (const [path, text] of texts) {
      expect(text, path).toBeTruthy()
      expect(text, path).not.toMatch(MEMBER_PROMISE[locale])
    }
  })

  it.each(LOCALES.map((l) => [l]))('%s: the retired stamp keys and the disclosure keys are gone, not left behind for a later caller', (locale) => {
    const halts = at(load(locale, 'compliance'), 'halts') as Tree
    /* The KPI strip and its "no member notice" footnote left the page in the Wave 1 quiet pass
       (24 Sep 2026), and the stamp's own words ("four-hour mark passed — no member notice is
       sent" / "inside the four-hour window", `halts.cb4Passed` / `halts.cb4Window`) left with
       debt register #71 (Round 4 · Part 2): the mark is the one neutral chip pinned below
       (`halts.pastNoticeWindow`). `kpi` stays read so a returning strip cannot bring back
       `undisclosed`. */
    const kpi = (halts.kpi ?? {}) as Record<string, string>
    expect(halts.cb4Passed).toBeUndefined()
    expect(halts.cb4Window).toBeUndefined()
    // The round-2 keys that named a disclosure are gone too.
    expect(halts.disclosed).toBeUndefined()
    expect(halts.pendingDisclosure).toBeUndefined()
    expect(kpi.undisclosed).toBeUndefined()
  })

  it('the words say four because CB4 and the job say four', () => {
    expect(fact('compliance.halt_notice_hours_cb4')).toMatchObject({ value: '4', unit: 'hours' })
    const job = readFileSync(join(ROOT, 'lib', 'jobs', 'compliance.ts'), 'utf8')
    expect(job).toMatch(/halted_at <= ops\.now\(\) - interval '4 hours'/)
  })

  it.each(LOCALES.map((l) => [l]))("%s: the regulator's empty halt register says only that nothing was halted", (locale) => {
    const regulator = at(load(locale, 'admin'), 'regulator') as Tree
    expect(at(regulator, 'empty.halts')).toBe(locale === 'en' ? 'Nothing has been halted.' : 'Duraklatılan bir şey olmadı.')
    for (const [path, text] of leaves(regulator, 'admin.regulator')) {
      expect(text, path).not.toMatch(locale === 'en' ? /uninterrupted|without interruption|trading has run/i : /kesintisiz|işlemler .*sürdü/i)
    }
  })

  it.each(LOCALES.map((l) => [l]))('%s: the two listing scopes say they are recorded only', (locale) => {
    const gloss = at(load(locale, 'compliance'), 'halts.scopeGloss') as Record<string, string>
    const expected = locale === 'en' ? 'recorded only — listings stay open' : 'yalnızca kaydedilir — ilanlar açık kalır'
    expect(gloss.provider_listings).toBe(expected)
    expect(gloss.instrument_listings).toBe(expected)
  })

  it.each(LOCALES.map((l) => [l]))('%s: no officer seat claims it may halt trading', (locale) => {
    // `admin.roles` glosses each seat on /admin/users; `admin.roleName` is only its title.
    const glosses = at(load(locale, 'admin'), 'roles') as Record<string, string>
    for (const seat of ['officer_ceo', 'officer_cto', 'officer_fin']) {
      const text = glosses[seat]
      expect(text).toBeTruthy()
      expect(text).not.toMatch(locale === 'en' ? /trading/i : /işlemleri/i)
      for (const word of locale === 'en' ? ['payouts', 'index publication', 'credential reads'] : ['ödeme', 'endeks yayın', 'kimlik bilgisi okumalar']) expect(text).toContain(word)
    }
  })
})

/* The page that draws those words (verdict2-1 #4). Read as source. W6-R retired /compliance/halts
   into Records › Halts (`RETIRED`, V12): the halts are rows of the examiner view there
   (`_views/records.tsx`, `HaltsView`), with scope and times — and still no disclosure chip, no
   "done" tone on a halt, and no undisclosed count. Since Round 4 · Part 2 (debt register #71) the
   four-hour mark is drawn again, as the retired page drew it: one NEUTRAL chip, "Past the member
   notice window", on a halt still in force once `compliance.halt_notice_hours_cb4` hours have run
   (or the job has stamped it) — a mark that the window ended, never a notice. */
describe('Records › Halts — the neutral four-hour mark, no disclosure chip, no done tone, no undisclosed count', () => {
  const src = readFileSync(join(ROOT, 'app', '[locale]', '(staff)', 'compliance', '_views', 'records.tsx'), 'utf8')
  const start = src.indexOf('export async function HaltsView')
  const view = src.slice(start, src.indexOf('\nexport ', start + 1) === -1 ? undefined : src.indexOf('\nexport ', start + 1))

  it('finds the view', () => {
    expect(start).toBeGreaterThan(-1)
    expect(view).toMatch(/haltSheet\(/)
  })

  it('draws no disclosure state and no done tone', () => {
    expect(view).not.toMatch(/'disclosed'|pending_disclosure|halts\.disclosed|halts\.pendingDisclosure|kpi\.undisclosed/)
    expect(view).not.toMatch(/tone=\{?["'`]?done/)
  })

  it('draws the mark as one neutral chip, from the CB4 fact, on a halt still in force', () => {
    expect(view).toContain("t('halts.pastNoticeWindow')")
    expect(view).toContain("fact('compliance.halt_notice_hours_cb4')")
    expect(view).toMatch(/h\.restoredAt === null && \(h\.disclosedToMembersAt !== null \|\| /)
    const chip = /<StateChip code="cb4_window_passed"[^>]*\/>/.exec(view)?.[0]
    expect(chip, 'the mark is a StateChip').toBeTruthy()
    expect(chip, 'neutral: no tone').not.toMatch(/tone=/)
    // The old wording stays out of the page: the mark is not "four-hour mark passed".
    expect(view).not.toMatch(/halts\.cb4Passed|halts\.cb4Window/)
  })

  it.each(LOCALES.map((l) => [l]))('%s: the mark’s words and its hint promise no notice', (locale) => {
    const halts = at(load(locale, 'compliance'), 'halts') as Record<string, string>
    expect(halts.pastNoticeWindow).toBe(locale === 'en' ? 'Past the member notice window' : 'Üye bildirim süresi geçti')
    for (const k of ['pastNoticeWindow', 'pastNoticeWindowHint']) {
      expect(halts[k], k).toBeTruthy()
      expect(halts[k], k).not.toMatch(MEMBER_PROMISE_ALL[locale])
    }
  })
})

const MEMBER_PROMISE_ALL: Record<(typeof LOCALES)[number], RegExp> = {
  en: /\btold\b|notified|announced|four hours|notice recorded|(?<!\bno (?:member )?)notice (?:is |was |will be )?sent/i,
  tr: /duyurul|bildirilir|bildirildi|bildirilecek|bildirimi? (?:gönderilir|gönderildi|gönderilecek|kaydedildi|yapılır|yapıldı)|dört saat içinde/i,
}
