'use client'
/* <MethodParamsFields> — the parameters of a methodology proposal, one number per field, folded by
   group (Round 4 · Part 2 · FIX, S38, 12 Oct 2026; Propose a change… over Index › Rules).

     Parameters
     Every value starts as it is in force. Open the group you change.
     ▸ Sufficiency thresholds  ▸ Outlier band and windows  ▸ Output ratios by grade
     ▸ Base weights by billing class  ▸ Other dTok factors

   WHY NOT THE TEXTAREA. The sheet drew the whole parameter blob as ten rows of JSON: the act sat
   328 px under the first screen, and `r_out`, `base_weight`, `n_tx` were on screen as text. A
   proposal changes one or two numbers; the rest stay as they are in force. So each number is a
   field with its word (`methodParamSpecs`, components/index/method-params.tsx), prefilled, inside a
   closed fold per group, and the blob's key rides on the field as `data-code` and `title`, never as
   its text.

   THE ACTION IS UNCHANGED. `proposeMethodologyAction` (lib/actions/index/methodology.ts) still
   takes `params`, one JSON object: the hidden field below is the version in force with the edited
   numbers written in, every other key (the provenance note, the version note, a key this list does
   not name) carried over as it was. A share is edited as a percentage (40, not 0.40) and written
   back as the fraction. A field that is not a number says so and stops the proposal (it carries
   `data-blocks-submit`; <IndexActionForm> refuses the submit and opens that field's fold), so an
   edit the person typed is never left out of what is sent.

   Composed, not installed: the house <Fold> and <FieldFrame> over the stock Input (21st.dev
   searched 12 Oct 2026, "grouped numeric parameter form collapsible sections": #29251 / #10360
   accordions and #24934 collapsible form fields are Radix disclosures that need JavaScript and
   unmount closed content, #25011 is the disclosure group the house <Fold> already is (ui-rules §5),
   #28589 a number field with ± buttons and a scrub label — two more controls per parameter). */
import { useMemo, useState } from 'react'

import { Fold } from '@/components/app/fold'
import { FieldFrame } from '@/components/auth/field'
import { Input } from '@/components/ui/input'
import type { ParamGroup } from './method-params'

export type ParamField = {
  /** The DOM id, unique on the sheet. */
  id: string
  /** Where the number lives in the blob. */
  path: readonly string[]
  /** The blob's own key, `dtok.r_out.G1` — on the field as `data-code` / `title`, never as text. */
  code: string
  /** Its word, "Output ratio · G1". */
  label: string
  /** The value in force, as drawn (a share already × 100). */
  value: string
  /** A share: drawn as a percentage, written back as a fraction. */
  percent: boolean
}

export type ParamFieldGroup = { name: ParamGroup; summary: string; fields: ParamField[] }

export type MethodParamsLabels = { heading: string; hint: string; notANumber: string }

export { drawParam, parseParam } from './method-params-format'
import { parseParam } from './method-params-format'

/** The blob with every field's number written in; a field that is not a number keeps its value. */
export function assembleParams(base: Record<string, unknown>, groups: readonly ParamFieldGroup[], edits: Readonly<Record<string, string>>): Record<string, unknown> {
  const out = structuredClone(base)
  for (const f of groups.flatMap((g) => g.fields)) {
    const text = edits[f.id]
    if (text === undefined) continue
    const n = parseParam(text, f.percent)
    if (n === null) continue
    let node = out as Record<string, unknown>
    for (const key of f.path.slice(0, -1)) {
      const next = node[key]
      if (typeof next !== 'object' || next === null || Array.isArray(next)) break
      node = next as Record<string, unknown>
    }
    const last = f.path[f.path.length - 1]
    if (last !== undefined && last in node) node[last] = n
  }
  return out
}

export function MethodParamsFields({ base, groups, labels }: { base: Record<string, unknown>; groups: readonly ParamFieldGroup[]; labels: MethodParamsLabels }) {
  const [edits, setEdits] = useState<Record<string, string>>({})
  const params = useMemo(() => JSON.stringify(assembleParams(base, groups, edits)), [base, groups, edits])

  return (
    <div className="mb-4 max-md:mb-3" data-method-params="">
      <div className="mb-1 text-footnote font-medium text-foreground">{labels.heading}</div>
      <p className="m-0 mb-2 text-caption text-muted-foreground">{labels.hint}</p>
      <input type="hidden" name="params" value={params} />
      <div className="flex flex-col gap-2">
        {groups.map((g) => (
          <Fold key={g.name} name={`params-${g.name}`} summary={g.summary}>
            <div className="mt-2 grid grid-cols-2 gap-x-3">
              {g.fields.map((f) => {
                const text = edits[f.id] ?? f.value
                const bad = parseParam(text, f.percent) === null
                return (
                  <FieldFrame key={f.id} id={f.id} label={f.label} error={bad ? labels.notANumber : undefined}>
                    <Input
                      id={f.id}
                      inputMode="decimal"
                      autoComplete="off"
                      value={text}
                      onChange={(e) => setEdits((prev) => ({ ...prev, [f.id]: e.target.value }))}
                      aria-invalid={bad ? true : undefined}
                      aria-describedby={bad ? `${f.id}-error` : undefined}
                      data-code={f.code}
                      data-blocks-submit={bad ? '' : undefined}
                      title={f.code}
                      className="tabular-nums"
                    />
                  </FieldFrame>
                )
              })}
            </div>
          </Fold>
        ))}
      </div>
    </div>
  )
}
