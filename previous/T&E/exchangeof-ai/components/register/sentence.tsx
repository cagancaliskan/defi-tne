/* A message sentence with rendered parts in its `{slots}` (Wave 1 quiet pass, 24 Sep 2026).

   The quiet pass turns number-box strips into one sentence ("Spending $1,240.00 a day;
   $1,500.00 a day would use it all."), and every number in that sentence is still a
   <Figure> — the number is the provenance control (CLAUDE.md rule 1), so it cannot be
   pre-formatted into a string. The template comes from `t.raw(key)`, so next-intl never
   formats a placeholder it has no value for, and the language decides where each part sits:
   Turkish puts the amount before the verb where English puts it after.

   A slot with no part is left as written, so a missing part shows up in review instead of
   silently vanishing. No hooks: renders from a Server Component and inside a client one. */
import { Fragment, type ReactNode } from 'react'

const SLOT = /\{\s*([A-Za-z0-9_]+)\s*\}/g

/** `fillParts('Spending {observed} a day.', { observed: <Figure …/> })`. */
export function fillParts(template: string, parts: Readonly<Record<string, ReactNode>>): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  for (const m of template.matchAll(SLOT)) {
    const at = m.index ?? 0
    if (at > last) out.push(<Fragment key={`t${at}`}>{template.slice(last, at)}</Fragment>)
    const name = m[1]!
    out.push(<Fragment key={`p${at}`}>{name in parts ? parts[name] : m[0]}</Fragment>)
    last = at + m[0].length
  }
  if (last < template.length) out.push(<Fragment key="end">{template.slice(last)}</Fragment>)
  return <>{out}</>
}
