/* Provider and region NAMES instead of their codes (Wave 1 quiet pass, BUILD-SPEC §2.2 item
   16, R10; messages `common.provider.*` and `common.region.*`).

   A reader meets "Amazon Bedrock", not `aws_bedrock`; "US East", not `us-east`. The code
   stays the record's own word — in the export, the CSV, the audit row and a `title` where a
   page wants it — and a code with no name yet falls back to itself, so a provider added by a
   migration degrades to what the page showed before rather than taking it down.

   PASS THE ROOT TRANSLATOR — `await getTranslations()` on the server, `useTranslations()` in
   a client component — because the keys are full paths (`common.provider.openai`). A
   translator namespaced to an area (`getTranslations('register')`) looks the key up under
   that area, finds nothing, and every name would silently fall back to its code. */

/** The structural shape of a next-intl translator, narrowed to what this file needs (the
 *  message paths are built at runtime, so the typed signature does not apply). */
type Translator = { (key: string): string; has: (key: string) => boolean }

function lookup(t: unknown, key: string, raw: string): string {
  const translate = t as Translator
  return typeof translate?.has === 'function' && translate.has(key) ? translate(key) : raw
}

/** `providerLabel(t, 'aws_bedrock')` → "Amazon Bedrock"; an unknown code comes back as itself. */
export function providerLabel(t: unknown, kind: string): string {
  return lookup(t, `common.provider.${kind}`, kind)
}

/** `regionLabel(t, 'us-east-1')` → "US East (N. Virginia)"; an unknown code comes back as itself. */
export function regionLabel(t: unknown, code: string): string {
  return lookup(t, `common.region.${code}`, code)
}

/** `instrumentLabel(t, 'azure_ptu')` → "Azure provisioned throughput" (`market-common.instrument.*`);
 *  an unknown code comes back as itself. */
export function instrumentLabel(t: unknown, code: string): string {
  return lookup(t, `market-common.instrument.${code}`, code)
}

/** `dataClassLabel(t, 'D2')` → "Zero retention" (`common.dataClass.*`, the contract
 *  specification's class names); an unknown class comes back as itself. */
export function dataClassLabel(t: unknown, code: string): string {
  return lookup(t, `common.dataClass.${code}`, code)
}

/** A code read as words when it has no name yet: `desk_recovery_evidence` → "desk recovery
 *  evidence". Underscores and hyphens become spaces, runs of them one space. */
export function codeWords(code: string): string {
  return code.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
}

/* A DOCUMENT'S KIND, NEVER A CRASH (Round 3 · Drinking water, 10 Oct 2026; transfer walk S2).
   `core.document.kind` is free text: every area writes its own kind (`buyer_order`,
   `broker_statement`, `order_form`, `carve_out_signature`, …), and a kind added by a new action
   reached a sheet before its gloss reached `market-common.documentKind.*`. The sheet asked
   next-intl for the missing key, next-intl threw MISSING_MESSAGE, and every buyer who opened a
   finished transfer met "Something went wrong". A kind with no gloss now reads as its own words
   — never the raw code with underscores, never a throw. */

/** `documentKindLabel(t, 'buyer_order')` → "Buyer's order" (`market-common.documentKind.*`); an
 *  unknown kind comes back as its words ("desk recovery evidence"). Pass the ROOT translator. */
export function documentKindLabel(t: unknown, kind: string): string {
  return lookup(t, `market-common.documentKind.${kind}`, codeWords(kind))
}

/* A COMMITTED RATE'S UNIT, IN WORDS (Round 4 · Part 1, lane B; budget row P12). `committed_rate_unit`
   is free text with four known codes (`per_ptu_month`, `per_gsu_month`, `per_gpu_hour`, `per_mtok`),
   and the commitment page printed the stored form beside the rate — `per_ptu_month`, a code
   with underscores on a customer's screen. The words live in `register.form.unit.*` (the form's
   own select); a unit entered some other way (a loaded YAML) reads as its own words, never a
   throw and never the raw code. The caller keeps the code in `title` and `data-code`. */
const RATE_UNIT_KEY: Record<string, string> = {
  per_ptu_month: 'ptuMonth',
  per_gsu_month: 'gsuMonth',
  per_gpu_hour: 'gpuHour',
  per_mtok: 'millionTokens',
}

/** `rateUnitLabel(root, 'per_ptu_month')` → "per PTU-month"; an unknown unit comes back as its
 *  words ("per foo bar"). Pass the ROOT translator; a caller holding the `register` translator
 *  passes `'form.unit'` as the prefix instead. */
export function rateUnitLabel(t: unknown, code: string, prefix = 'register.form.unit'): string {
  const key = RATE_UNIT_KEY[code]
  return key ? lookup(t, `${prefix}.${key}`, codeWords(code)) : codeWords(code)
}
