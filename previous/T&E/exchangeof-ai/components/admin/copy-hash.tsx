'use client'
/* <CopyHash> — a chain's last hash, its first twelve characters, and a button that copies the
   whole of it (Wave 6, W6-L3, 26 Sep 2026; w6-staff-merges.md §6.12, DESIGN-DIRECTION X5).

     9f2c41ab07de [Copy]

   An examiner quotes a hash back, so on Admin › Audit it is inline (the one place a hash is not
   folded away), in monospace because it is copied verbatim, and `translate="no"`. The button
   is a WORD with a fixed accessible name — "Copy" — that never changes under the reader's focus;
   what it did is said once in a polite live region beside it ("Copied"), then cleared.

   Hand-written, and recorded: 21st.dev was searched for this wave (A6 §11, "audit log table copy
   hash button compact rows csv export": #230 carries its label in a tooltip only) and again on
   26 Sep 2026 ("copy to clipboard button hash inline": #1095, #28469, #23529, #27896, #24659 and
   #1377 all swap an icon for a check glyph, animate, or add haptics and sound; #4228 is an inline
   code block with an icon button). None keeps a word as the control. */
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'

/** How much of the hash is drawn: enough to tell two chains apart at a glance. */
const SHOWN = 12

export function CopyHash({ hash, labels }: { hash: string; labels: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <span className="inline-flex items-center gap-2" data-copy-hash="">
      <code translate="no" className="font-mono text-caption" title={hash} data-last-hash={hash}>
        {hash.slice(0, SHOWN)}
      </code>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={labels.copy}
        onClick={() => {
          const written = navigator.clipboard?.writeText(hash)
          if (written) {
            written.then(
              () => setCopied(true),
              () => setCopied(false),
            )
          }
        }}
      >
        {labels.copy}
      </Button>
      <span role="status" aria-live="polite" className="text-caption text-muted-foreground">
        {copied ? labels.copied : ''}
      </span>
    </span>
  )
}
