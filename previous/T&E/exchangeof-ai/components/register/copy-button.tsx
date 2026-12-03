/* <CopyButton> — copy a signed report link.
   Sourced from 21st.dev: lukacho/copy-to-clipboard (id 1377), de-branded: the absolute
   positioning, backdrop blur, `rounded-md` and neutral palette are gone; the state swap
   (copy → copied) is kept and rendered as words, not an animated icon. Tokens only.

   A stock outline Button since the quiet pass (Wave 1, 24 Sep 2026): it was a hand-rolled
   mono, uppercase, tracked label — the micro-label the never list names. */
'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'

export function CopyButton({ value, label, copiedLabel }: { value: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => setCopied(true))
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  )
}
