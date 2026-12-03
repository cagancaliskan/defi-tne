'use client'
/* <CodeBlock> — a mono block with line numbers and copy-to-clipboard (API docs, the
   report's JSON, a commitment YAML). Sourced from 21st.dev: kvnkld/code-block (id 23586) —
   structure (filename head, numbered rows, copy button) inherited; its global CSS classes
   were not shipped, so the styling is rewritten on tokens. No highlighting library. */
import { useState } from 'react'
import { Card } from '@/components/ui/card'
import { count } from '@/lib/fmt/fmt-v0'

export function CodeBlock({ code, name, labels }: { code: string; name?: string; labels: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false)
  const lines = code.split('\n')
  const copy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }
  return (
    <Card className="gap-0 py-0">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-1.5">
        {/* The file name and the copy control read as words (Wave 1 quiet pass): sans,
            sentence case. Only the code below is mono — it is copied character by character. */}
        <span className="text-footnote text-muted-foreground">{name}</span>
        <button type="button" onClick={copy} className="r cursor-pointer border border-border bg-transparent px-2 py-0.5 text-footnote text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
          {copied ? labels.copied : labels.copy}
        </button>
      </div>
      <pre className="m-0 overflow-x-auto p-3 font-mono text-caption">
        {lines.map((l, i) => (
          <div key={i} className="grid grid-cols-[3ch_1fr] gap-3">
            <span className="select-none text-right text-muted-foreground">{count(i + 1)}</span>
            <code>{l || ' '}</code>
          </div>
        ))}
      </pre>
    </Card>
  )
}
