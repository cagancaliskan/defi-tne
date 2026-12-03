/* <Phrase> — a message with nodes in it, without a bare digit in the DOM (CLAUDE.md rule 1).

   A message holds no digit (lint:copy); a count or a date reaches it through a placeholder. The
   strings (`values`, already formatted by fmt-v0) are filled into the text FIRST, so a sentence
   that carries a number stays one text node with words in it — "Based on 14 transactions from 9
   counterparties." — which is a message, not a bare figure (e2e/fixtures/figures.ts). Then the
   `nodes` (a <Stamp>, a <Figure>) replace their placeholders, so a date is a <time> and a
   percentage a figure with its provenance. Word order stays the translation's.

   Pure, no hooks: renders on the server and inside the Simple chart's client island alike. */
import { Fragment, type ReactNode } from 'react'
import { fill } from '@/components/figure/labels'

export function Phrase({ template, values = {}, nodes = {} }: { template: string; values?: Record<string, string>; nodes?: Record<string, ReactNode> }) {
  const parts = fill(template, values).split(/\{\s*([A-Za-z0-9_]+)\s*\}/)
  return (
    <>
      {parts.map((part, i) => {
        if (i % 2 === 0) return part ? <Fragment key={i}>{part}</Fragment> : null
        return <Fragment key={i}>{part in nodes ? nodes[part] : `{${part}}`}</Fragment>
      })}
    </>
  )
}
