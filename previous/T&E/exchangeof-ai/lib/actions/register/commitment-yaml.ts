/* The 16 §4.4 commitment file: one YAML document per commitment, with `clause_refs`.

   `pnpm te commitment load <file.yaml>` reads it and `pnpm te commitment dump <id>` writes
   it. The corpus's own reasons for the file survive the web form: it diffs, the customer
   can read it on the call, and `clause_refs` makes you quote the sentence each term came
   from. The file is only a SERIALISATION — the record it becomes is validated by the same
   `CommitmentTermsSchema` + `termsProblem` the terms form uses and written by the same
   `saveCommitmentIn`, so the CLI and the page cannot accept different shapes.

   Two corpus fields are deliberately NOT honoured on load:
     · `data_quality: verified`, `verified_by`, `verified_at` — verification is a second
       human on /register/commitments/[id]/verify (16 §4.4 "they confirm the set in
       writing"; PRD §2.10 criterion 12). A file cannot verify itself; a load always lands
       `unverified` and the CLI says so.
     · `source_document` / `source_document_sha256` — a document is uploaded through the
       form (BlobStore → core.document, sha256 computed by us). A hash typed into a file is
       a claim, not a fingerprint.

   The parser is a strict subset of YAML 1.2, enough for the corpus's example and nothing
   cleverer: block maps by indentation, `- ` block lists, `[a, b]` flow lists, `{k: v}`
   flow maps, single/double-quoted strings, `#` comments, `null`/`~`, `true`/`false`.
   Numbers are kept as their literal text: an amount never passes through a JS number
   (CLAUDE.md rule 3). Anything outside the subset is an error with its line number, never a
   silent guess. No dependency is added (COMMON rule 2). */

export type YamlScalar = string | boolean | null
export type YamlValue = YamlScalar | YamlValue[] | { [k: string]: YamlValue }
export type YamlMap = { [k: string]: YamlValue }

export class YamlError extends Error {
  readonly line: number
  constructor(message: string, line: number) {
    super(`line ${line}: ${message}`)
    this.name = 'YamlError'
    this.line = line
  }
}

type Line = { n: number; indent: number; text: string }

/** Strip a trailing `# comment` that is not inside quotes. */
function stripComment(s: string): string {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quote) {
      if (ch === '\\' && quote === '"') i++
      else if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '#' && (i === 0 || s[i - 1] === ' ' || s[i - 1] === '\t')) {
      return s.slice(0, i)
    }
  }
  return s
}

function tokenise(source: string): Line[] {
  const out: Line[] = []
  source.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    if (/\t/.test(raw.match(/^\s*/)?.[0] ?? '')) throw new YamlError('tabs are not allowed for indentation', i + 1)
    const text = stripComment(raw).replace(/\s+$/, '')
    if (text.trim() === '' || text.trim() === '---') return
    out.push({ n: i + 1, indent: text.length - text.trimStart().length, text: text.trim() })
  })
  return out
}

/** Split `a, b, {c: d}` at top-level commas. */
function splitFlow(s: string, line: number): string[] {
  const parts: string[] = []
  let depth = 0
  let quote: '"' | "'" | null = null
  let start = 0
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quote) {
      if (ch === '\\' && quote === '"') i++
      else if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") quote = ch
    else if (ch === '{' || ch === '[') depth++
    else if (ch === '}' || ch === ']') depth--
    else if (ch === ',' && depth === 0) {
      parts.push(s.slice(start, i).trim())
      start = i + 1
    }
  }
  if (quote || depth !== 0) throw new YamlError('unbalanced quote or bracket', line)
  const last = s.slice(start).trim()
  if (last !== '' || parts.length > 0) parts.push(last)
  return parts.filter((p) => p !== '')
}

/** Index of the `:` that separates a key from its value (outside quotes), or -1. */
function keyColon(s: string): number {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quote) {
      if (ch === '\\' && quote === '"') i++
      else if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '{' || ch === '[') {
      return -1
    } else if (ch === ':' && (i === s.length - 1 || s[i + 1] === ' ')) {
      return i
    }
  }
  return -1
}

function unquote(s: string, line: number): string {
  if (s.startsWith('"')) {
    if (!s.endsWith('"') || s.length < 2) throw new YamlError('unterminated double-quoted string', line)
    return s
      .slice(1, -1)
      .replace(/\\(["\\nt])/g, (_m, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c))
  }
  if (!s.endsWith("'") || s.length < 2) throw new YamlError('unterminated single-quoted string', line)
  return s.slice(1, -1).replace(/''/g, "'")
}

function parseScalarOrFlow(raw: string, line: number): YamlValue {
  const s = raw.trim()
  if (s === '' || s === '~' || s === 'null') return null
  if (s === 'true') return true
  if (s === 'false') return false
  if (s.startsWith('"') || s.startsWith("'")) return unquote(s, line)
  if (s.startsWith('[')) {
    if (!s.endsWith(']')) throw new YamlError('unterminated flow list', line)
    return splitFlow(s.slice(1, -1), line).map((p) => parseScalarOrFlow(p, line))
  }
  if (s.startsWith('{')) {
    if (!s.endsWith('}')) throw new YamlError('unterminated flow map', line)
    const out: YamlMap = {}
    for (const part of splitFlow(s.slice(1, -1), line)) {
      const c = keyColon(part)
      if (c <= 0) throw new YamlError(`expected "key: value" in flow map, got ${JSON.stringify(part)}`, line)
      out[part.slice(0, c).trim()] = parseScalarOrFlow(part.slice(c + 1), line)
    }
    return out
  }
  if (/^[&*!|>]/.test(s)) throw new YamlError('anchors, tags and block scalars are outside the supported subset', line)
  return s
}

function parseBlock(lines: Line[], start: number, indent: number): { value: YamlValue; next: number } {
  const first = lines[start]
  if (!first) return { value: null, next: start }
  if (first.text.startsWith('- ') || first.text === '-') {
    const list: YamlValue[] = []
    let i = start
    while (i < lines.length && lines[i].indent === indent && (lines[i].text.startsWith('- ') || lines[i].text === '-')) {
      const item = lines[i].text.slice(1).trim()
      if (item === '') {
        const child = parseBlock(lines, i + 1, lines[i + 1]?.indent ?? indent + 2)
        if ((lines[i + 1]?.indent ?? -1) <= indent) throw new YamlError('empty list item', lines[i].n)
        list.push(child.value)
        i = child.next
      } else {
        list.push(parseScalarOrFlow(item, lines[i].n))
        i++
      }
    }
    return { value: list, next: i }
  }
  const map: YamlMap = {}
  let i = start
  while (i < lines.length && lines[i].indent === indent) {
    const l = lines[i]
    if (l.text.startsWith('- ')) throw new YamlError('a list item where a key was expected', l.n)
    const c = keyColon(l.text)
    if (c <= 0) throw new YamlError(`expected "key: value", got ${JSON.stringify(l.text)}`, l.n)
    const key = l.text.slice(0, c).trim()
    if (key in map) throw new YamlError(`duplicate key "${key}"`, l.n)
    const rest = l.text.slice(c + 1).trim()
    if (rest === '' && i + 1 < lines.length && lines[i + 1].indent > indent) {
      const child = parseBlock(lines, i + 1, lines[i + 1].indent)
      map[key] = child.value
      i = child.next
    } else {
      map[key] = parseScalarOrFlow(rest, l.n)
      i++
    }
  }
  if (i < lines.length && lines[i].indent > indent) throw new YamlError('unexpected indentation', lines[i].n)
  return { value: map, next: i }
}

export function parseYaml(source: string): YamlMap {
  const lines = tokenise(source)
  if (lines.length === 0) return {}
  const { value, next } = parseBlock(lines, 0, lines[0].indent)
  if (next < lines.length) throw new YamlError('unexpected indentation', lines[next].n)
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new YamlError('the document must be a map', lines[0].n)
  return value
}

// ── the commitment record ──────────────────────────────────────────────────────────────

const str = (v: YamlValue | undefined): string => (v === null || v === undefined ? '' : typeof v === 'boolean' ? String(v) : typeof v === 'string' ? v : '')
const tri = (v: YamlValue | undefined): string => (v === true ? 'yes' : v === false ? 'no' : v === 'unknown' ? 'unknown' : '')
const flag = (v: YamlValue | undefined): string => (v === true ? 'true' : 'false')

export type LoadedCommitmentFile = {
  /** The record in the shape `CommitmentTermsSchema` takes (form-shaped strings). */
  record: Record<string, unknown>
  tenantSlug: string | null
  source: string | null
  commitmentId: string | null
  /** Fields present in the file that a load deliberately ignores, with the reason code. */
  ignored: { field: string; reason: 'verification_is_a_second_human' | 'documents_are_uploaded' }[]
  /** Keys the file carries that are not part of the record at all. */
  unknownKeys: string[]
}

const KNOWN_KEYS = new Set([
  'commitment_id', 'tenant', 'source', 'provider', 'kind', 'label', 'amount', 'currency', 'starts_on', 'ends_on', 'rollover',
  'model_locked', 'locked_models', 'min_draw_per_period', 'overage_rate_basis', 'true_up_right', 'early_cancel_terms',
  'termination_fee', 'termination_fee_usd', 'exchangeable', 'exchange_policy_cliff', 'final_exchange_used', 'scope_changeable',
  'portable', 'parent_commitment_id', 'dedicated_hardware', 'promotional', 'economic_structure', 'instrument', 'region',
  'data_class', 'committed_rate', 'committed_rate_unit', 'committed_rate_currency', 'clause_refs', 'step_changes',
  'source_document', 'source_document_sha256', 'data_quality', 'verified_by', 'verified_at',
])

/** YAML map → the terms record. Validation is the caller's (`CommitmentTermsSchema`). */
export function commitmentFromYaml(doc: YamlMap): LoadedCommitmentFile {
  const ignored: LoadedCommitmentFile['ignored'] = []
  for (const f of ['data_quality', 'verified_by', 'verified_at'] as const) {
    if (doc[f] !== undefined && doc[f] !== null && doc[f] !== 'unverified') ignored.push({ field: f, reason: 'verification_is_a_second_human' })
  }
  for (const f of ['source_document', 'source_document_sha256'] as const) {
    if (doc[f] !== undefined && doc[f] !== null) ignored.push({ field: f, reason: 'documents_are_uploaded' })
  }

  const clauseRefs: Record<string, { page: number | null; quote: string | null; unknown: boolean }> = {}
  const refs = doc.clause_refs
  if (refs && typeof refs === 'object' && !Array.isArray(refs)) {
    for (const [field, ref] of Object.entries(refs)) {
      if (ref === 'unknown') {
        clauseRefs[field] = { page: null, quote: null, unknown: true }
        continue
      }
      if (!ref || typeof ref !== 'object' || Array.isArray(ref)) continue
      const page = str(ref.page)
      clauseRefs[field] = {
        page: /^\d+$/.test(page) ? Number.parseInt(page, 10) : null,
        quote: str(ref.quote) || null,
        unknown: ref.unknown === true,
      }
    }
  }

  const stepChanges: { effectiveOn: string; factor: string; note: string | null }[] = []
  if (Array.isArray(doc.step_changes)) {
    for (const s of doc.step_changes) {
      if (!s || typeof s !== 'object' || Array.isArray(s)) continue
      stepChanges.push({ effectiveOn: str(s.effective_on), factor: str(s.factor), note: str(s.note) || null })
    }
  }

  const locked = doc.locked_models
  const lockedModels = Array.isArray(locked) ? locked.map((m) => str(m)).filter(Boolean).join(',') : str(locked)
  const terminationFee = doc.termination_fee !== undefined ? doc.termination_fee : doc.termination_fee_usd

  const record: Record<string, unknown> = {
    provider: str(doc.provider),
    kind: str(doc.kind),
    label: str(doc.label),
    amount: str(doc.amount),
    currency: str(doc.currency) || 'USD',
    startsOn: str(doc.starts_on),
    endsOn: str(doc.ends_on),
    rollover: str(doc.rollover) || 'unknown',
    modelLocked: flag(doc.model_locked),
    lockedModels,
    minDrawPerPeriod: str(doc.min_draw_per_period),
    overageRateBasis: str(doc.overage_rate_basis),
    trueUpRight: tri(doc.true_up_right),
    earlyCancelTerms: str(doc.early_cancel_terms) || undefined,
    terminationFee: str(terminationFee),
    exchangeable: flag(doc.exchangeable),
    exchangePolicyCliff: str(doc.exchange_policy_cliff),
    finalExchangeUsed: flag(doc.final_exchange_used),
    scopeChangeable: tri(doc.scope_changeable),
    portable: tri(doc.portable),
    parentCommitmentId: str(doc.parent_commitment_id),
    dedicatedHardware: flag(doc.dedicated_hardware),
    promotional: flag(doc.promotional),
    economicStructure: str(doc.economic_structure),
    instrument: str(doc.instrument),
    region: str(doc.region) || undefined,
    dataClass: str(doc.data_class) || undefined,
    committedRate: str(doc.committed_rate),
    committedRateUnit: str(doc.committed_rate_unit) || undefined,
    committedRateCurrency: str(doc.committed_rate_currency),
    clauseRefs,
    stepChanges,
  }
  const commitmentId = str(doc.commitment_id)
  if (/^[0-9a-f-]{36}$/i.test(commitmentId)) record.id = commitmentId

  return {
    record,
    tenantSlug: str(doc.tenant) || null,
    source: str(doc.source) || null,
    commitmentId: record.id ? commitmentId : null,
    ignored,
    unknownKeys: Object.keys(doc).filter((k) => !KNOWN_KEYS.has(k)),
  }
}

// ── dump ───────────────────────────────────────────────────────────────────────────────

function yamlScalar(v: string | boolean | null | undefined): string {
  if (v === null || v === undefined || v === '') return 'null'
  if (typeof v === 'boolean') return String(v)
  if (/^[A-Za-z0-9_.\-/:+]+$/.test(v) && !['null', 'true', 'false', '~'].includes(v)) return v
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`
}

export type DumpableCommitment = {
  id: string
  tenantSlug: string
  source: string | null
  provider: string
  kind: string
  label: string
  amount: string | null
  currency: string
  startsOn: string
  endsOn: string
  rollover: string
  modelLocked: boolean
  lockedModels: string[]
  minDrawPerPeriod: string | null
  overageRateBasis: string | null
  trueUpRight: boolean | null
  earlyCancelTerms: string | null
  terminationFee: string | null
  exchangeable: boolean
  exchangePolicyCliff: string | null
  finalExchangeUsed: boolean
  scopeChangeable: boolean | null
  portable: boolean | null
  parentCommitmentId: string | null
  dedicatedHardware: boolean
  promotional: boolean
  economicStructure: string | null
  instrument: string | null
  region: string | null
  dataClass: string | null
  committedRate: string | null
  committedRateUnit: string | null
  committedRateCurrency: string | null
  clauseRefs: Record<string, { page?: number | null; quote?: string | null; unknown?: boolean }>
  stepChanges: { effectiveOn: string; factor: string | null; note: string | null }[]
  sourceDocumentSha256: string | null
  dataQuality: string
  verifiedAt: string | null
}

const triOut = (v: boolean | null): string => (v === null ? 'unknown' : String(v))

export function commitmentToYaml(c: DumpableCommitment): string {
  const out: string[] = [
    `# ${c.tenantSlug}/${c.provider} — exported by \`pnpm te commitment dump\`; load with \`pnpm te commitment load\`.`,
    '# data_quality / verified_* are informational: a load always lands unverified (16 §4.4, second human).',
    `commitment_id: ${c.id}`,
    `tenant: ${yamlScalar(c.tenantSlug)}`,
    `source: ${yamlScalar(c.source)}`,
    `provider: ${c.provider}`,
    `kind: ${c.kind}`,
    `label: ${yamlScalar(c.label)}`,
    `amount: ${yamlScalar(c.amount)}`,
    `currency: ${c.currency}`,
    `starts_on: ${c.startsOn}`,
    `ends_on: ${c.endsOn}`,
    `rollover: ${c.rollover}`,
    `model_locked: ${c.modelLocked}`,
    `locked_models: ${c.lockedModels.length ? `[${c.lockedModels.map(yamlScalar).join(', ')}]` : 'null'}`,
    `min_draw_per_period: ${yamlScalar(c.minDrawPerPeriod)}`,
    `overage_rate_basis: ${yamlScalar(c.overageRateBasis)}`,
    `true_up_right: ${triOut(c.trueUpRight)}`,
    `early_cancel_terms: ${yamlScalar(c.earlyCancelTerms)}`,
    `termination_fee: ${yamlScalar(c.terminationFee)}`,
    `exchangeable: ${c.exchangeable}`,
    `exchange_policy_cliff: ${yamlScalar(c.exchangePolicyCliff)}`,
    `final_exchange_used: ${c.finalExchangeUsed}`,
    `scope_changeable: ${triOut(c.scopeChangeable)}`,
    `portable: ${triOut(c.portable)}`,
    `parent_commitment_id: ${yamlScalar(c.parentCommitmentId)}`,
    `dedicated_hardware: ${c.dedicatedHardware}`,
    `promotional: ${c.promotional}`,
    `economic_structure: ${yamlScalar(c.economicStructure)}`,
    `instrument: ${yamlScalar(c.instrument)}`,
    `region: ${yamlScalar(c.region)}`,
    `data_class: ${yamlScalar(c.dataClass)}`,
    `committed_rate: ${yamlScalar(c.committedRate)}`,
    `committed_rate_unit: ${yamlScalar(c.committedRateUnit)}`,
    `committed_rate_currency: ${yamlScalar(c.committedRateCurrency)}`,
  ]
  const refs = Object.entries(c.clauseRefs).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  if (refs.length === 0) out.push('clause_refs: {}')
  else {
    out.push('clause_refs:')
    for (const [field, r] of refs) {
      if (r.unknown && !r.quote) out.push(`  ${field}: unknown`)
      else out.push(`  ${field}: {page: ${r.page ?? 'null'}, quote: ${yamlScalar(r.quote ?? null)}}`)
    }
  }
  if (c.stepChanges.length === 0) out.push('step_changes: []')
  else {
    out.push('step_changes:')
    for (const s of c.stepChanges) out.push(`  - {effective_on: ${s.effectiveOn}, factor: ${yamlScalar(s.factor)}, note: ${yamlScalar(s.note)}}`)
  }
  out.push(`source_document_sha256: ${yamlScalar(c.sourceDocumentSha256)}`)
  out.push(`data_quality: ${c.dataQuality}`)
  out.push(`verified_at: ${yamlScalar(c.verifiedAt)}`)
  return `${out.join('\n')}\n`
}
