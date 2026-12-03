// L-COPY: writes docs/build/reports/r4-tr-review.md — every new or rewritten Turkish key of Round 4 · Part 2, with
// its English beside it, for the founder's native review. Run from the repo root, any time a lane adds a key:
//   node ../work/round4/gen-tr-review.mjs
// The rewritten-by-L-COPY group is read from l-copy-apply.mjs (its ROWS with a Turkish value); the rest are the key
// groups named in P2-W0-CONTRACTS.md (C0a, C0b report 1 and 2) plus the W1 lanes' staff-side additions.
import fs from 'node:fs'

const ROOT = process.cwd()
const leaves = (t, p = '') => Object.entries(t).flatMap(([k, v]) => (typeof v === 'string' ? [[p + k, v]] : leaves(v, p + k + '.')))
const all = (l) => {
  const out = new Map()
  for (const f of fs.readdirSync(`${ROOT}/messages/${l}`).filter((f) => f.endsWith('.json'))) {
    const ns = f.replace(/\.json$/, '')
    for (const [k, v] of leaves(JSON.parse(fs.readFileSync(`${ROOT}/messages/${l}/${f}`, 'utf8')))) out.set(`${ns}.${k}`, v)
  }
  return out
}
const EN = all('en')
const TR = all('tr')

const { ROWS } = await import('./l-copy-apply.mjs')
const rewritten = ROWS.filter(([, , tr]) => tr !== null).map(([key]) => key)

const GROUPS = [
  ['Rewritten in this lane: sentences over fifteen words, the verification level words, the three C3 words (debt #42, #74, #75)', rewritten],
  ['Passkeys (account, Settings › Security, sign-in)', [/^account\.passkey\./, /^settings\.security\.(passkey|open)/, /^auth\.login\.passkey/, /^(auth|account)\.refusals\.(passkey_|not_built$)/]],
  ['Recovery from a lost phone (the "Lost your phone?" state of /mfa)', [/^account\.recovery\./, /^auth\.refusals\.recovery_/, /^auth\.refusals\.liveness_consent_missing$/]],
  ['Prices subscription: public pages and the landing form', [/^auth\.(subscribe|unsubscribe)\./, /^landing\.closing\.prices\./]],
  ['Compliance: halts and members wording', [/^compliance\.halts\.(pastNoticeWindow)/, /^compliance\.members\.search\./]],
  ['Desk, index and the other staff-side additions', [/^desk\.reports\.weekly\.(lastWeekLabel|lastWeekNone)$/, /^index\.series\.publishToday/, /^index\.refusal\.(preview_changed|not_built)$/, /^desk\.refusals\.(authority_review_pending|carve_out_not_covering|not_built)$/, /^desk\.consents\.(recordedByCarveOut|carveOutLetterNote)$/]],
  ['The standing carve-out (kalıcı istisna) sentences', [/^transfers\.consent\.(recordedByCarveOut|carveOutNotice|basis|basisPerTransaction|basisCarveOut)$/, /^provider\.requests\.sheet\.recordedByCarveOut$/, /^provider\.requests\.row\.carveOutRecorded$/]],
  ['Admin: the support-view sentence, the erasure race refusal, the three new job names', [/^admin\.supportView\.ended$/, /^admin\.shared\.refused\.anonymise_grants_live$/, /^admin\.states\.jobKind\.(prices_digest|two_step_recovery|desk_weekly_snapshot)$/]],
  ['Refusals for the authority review and the carve-out', [/^(market-seller|market-buyer)\.refusals\.authority_review_pending$/, /^transfers\.reason\.(authority_review_pending|carve_out_not_covering|not_built)$/]],
  ['PROVISIONAL personal legal texts (Q1, mock bundle only; counsel row 10 decides)', [/^market-seller\.sell\.act\.confirmPersonal$/, /^onboarding\.acknowledgements\.kinds\.(mirror_intermediation_ban|finality|telemetry_licence|marketing_constraints)\.bodyPersonal$/, /^market-buyer\.nda\.bodyPersonal$/]],
  ['W1b lanes: the report scope, the two new CSV formats, the desk re-freeze sheet, the one-step index publish', [/^register\.reports\.gen\.(for|wholeCompany)$/, /^register\.csv\.adapterName\.(litellm_spend_logs|openrouter_activity)$/, /^desk\.today\.sheet\.refreeze\./, /^index\.series\.(publishToday|windowLede|draftFlagged|draftUnflagged|pointsEmpty)/]],
  ['Mail: new ids, the personal-account branch of the transfer mails, the likely-unused alert mails', [/^mail\.(prices|two_step)\./, /^mail\.consent\.recorded_by_carve_out\./, /^mail\.alert\.strand_/]],
]
const personalMail = [...TR].filter(([k, v]) => k.startsWith('mail.transfer.') && /select,\s*personal/.test(v)).map(([k]) => k)

const sel = (spec) => (Array.isArray(spec) && typeof spec[0] === 'string' ? spec.filter((k) => TR.has(k)) : [...TR.keys()].filter((k) => spec.some((re) => re.test(k))))
const seen = new Set()
let body = ''
let total = 0
for (const [title, spec] of GROUPS) {
  const keys = [...new Set(sel(spec).concat(title.startsWith('Mail') ? personalMail : []))].filter((k) => TR.has(k)).sort()
  const fresh = keys.filter((k) => !seen.has(k))
  fresh.forEach((k) => seen.add(k))
  if (!fresh.length) continue
  total += fresh.length
  body += `\n## ${title}\n\n${fresh.length} key${fresh.length === 1 ? '' : 's'}.\n\n`
  for (const k of fresh) body += `- \`${k}\`\n  - EN: ${EN.get(k) ?? '(missing)'}\n  - TR: ${TR.get(k)}\n`
}

const head = `# Round 4 · Part 2: Turkish wording for the founder's native review

Written by L-COPY, 12 Oct 2026 (regenerate with \`node ../work/round4/gen-tr-review.mjs\` from the repo root; it reads the
live \`messages/**\`, so a key a later lane adds under these groups appears on the next run). ${total} Turkish keys below,
each with the English it translates. Nobody who writes Turkish natively has read any of them yet.

## What to look at first

Words chosen once and used in many keys. If one is wrong, say so and the keys follow.

- **passkey** is "geçiş anahtarı" (account.passkey.*, settings.security.passkey*, auth.login.passkey*).
- **standing carve-out** is "kalıcı istisna" (transfers.consent.*, desk.consents.*, provider.requests.*).
- **allowed price range** (was "corridor" / "koridor") is "izin verilen fiyat aralığı" everywhere in customer copy (Q3).
- **arranged by the T&E desk** (was "desk-brokered") has no Turkish key of its own: only the English words changed.
  The Turkish customer copy never used a word for it.
- **own-use pledge** (was "mirror intermediation") is English-only in customer copy; the Turkish legal text is untouched.
- **Verified to sell** (the Seller verification level, debt #42) is "Satış için doğrulanmış". The next level up says
  "Satış için doğrulanmış kademenin topladığı her şey".
- **recovery from a lost phone** uses "kurtarma" (account.recovery.*, auth.refusals.recovery_*).
- **Past the member notice window** is the neutral chip in compliance.halts.pastNoticeWindow (debt #71).
- The sentences are cut to at most fifteen words; where a Turkish sentence got longer, the cut is a full stop, not a semicolon.

Legal keys (the three personal texts and the provisional finality, telemetry and marketing bodies) are drafts for the mock
bundle only. A production build refuses them (\`personal_texts_pending\`) until counsel approves (debt-register row 10).
`
fs.mkdirSync(`${ROOT}/docs/build/reports`, { recursive: true })
fs.writeFileSync(`${ROOT}/docs/build/reports/r4-tr-review.md`, head + body)
console.log(`r4-tr-review.md: ${total} keys in ${GROUPS.length} groups; ${rewritten.length} rewritten by L-COPY; ${personalMail.length} personal mail keys`)
