/* RFC 8785 JSON Canonicalization Scheme (JCS) — the audit chain's canonical form
   (ADR-05: "Audit hash in TypeScript"). Recursive, key-sorted, whitespace-free
   serialization. Object keys are sorted by UTF-16 code unit (RFC 8785 §3.2.3), which is
   exactly the default comparator `Array.prototype.sort()` uses on strings, so plain `<`/
   `>` is correct here without a custom collator.

   Money and timestamps reach this function as strings — a `Decimal` is rendered to its
   decimal-string form and every `at` is an ISO Z string — before they are ever assembled
   into an audit row (Invariant 3 / CLAUDE.md rule 3: money is a Decimal or a decimal
   string, never a JS number). So the one genuinely finicky corner of JCS — its exact
   ECMA-262 double-to-string algorithm for arbitrary numbers — never fires on a money or
   time field in this codebase. A plain JS integer (there is no other numeric field in an
   `ops.audit_event` row) is serialized with `String(n)`, which IS the shortest
   round-trip decimal ECMA-262 defines and JCS §3.2.2.3 requires for the finite values an
   audit row would ever carry; `NaN`/`Infinity` are refused outright since JCS leaves them
   undefined. */

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

function escapeJsonString(s: string): string {
  let out = '"'
  for (const ch of s) {
    switch (ch) {
      case '"':
        out += '\\"'
        break
      case '\\':
        out += '\\\\'
        break
      case '\b':
        out += '\\b'
        break
      case '\f':
        out += '\\f'
        break
      case '\n':
        out += '\\n'
        break
      case '\r':
        out += '\\r'
        break
      case '\t':
        out += '\\t'
        break
      default: {
        const code = ch.codePointAt(0)!
        out += code < 0x20 ? '\\u' + code.toString(16).padStart(4, '0') : ch
      }
    }
  }
  return out + '"'
}

function serialize(v: Json): string {
  if (v === null) return 'null'
  if (typeof v === 'boolean') return v ? 'true' : 'false'
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new TypeError('domain/audit: canonicalJson refuses non-finite numbers (JCS §3.2.2.3 leaves them undefined)')
    return String(v)
  }
  if (typeof v === 'string') return escapeJsonString(v)
  if (Array.isArray(v)) return '[' + v.map(serialize).join(',') + ']'
  if (typeof v !== 'object') throw new TypeError(`domain/audit: canonicalJson cannot serialize ${typeof v}`)
  const obj = v as { [k: string]: Json }
  const keys = Object.keys(obj).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return '{' + keys.map((k) => `${escapeJsonString(k)}:${serialize(obj[k]!)}`).join(',') + '}'
}

/** The canonical JCS bytes for `o` — key order in `o` never matters (tested). */
export function canonicalJson(o: Json): string {
  return serialize(o)
}
