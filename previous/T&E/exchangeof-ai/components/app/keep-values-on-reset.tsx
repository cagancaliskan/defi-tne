/* <KeepValuesOnReset> — a refused press keeps every value (walk loop 2, Z10; Round 3 gate fixes,
   10 Oct 2026: moved here from components/market/sell-flow.tsx so every form can carry it).

   React 19 resets a `<form action>` after every Server Action, refused or not: the native reset
   empties the uncontrolled inputs, and its `reset` event makes every Radix control fall back to
   its first value. On the Sell screen one refusal cost Zeynep eight actions; on /contact a person
   who forgot the message lost the name and the email too.

   The `reset` event is cancelable, and a capture listener on the form runs before the bubble
   listeners Radix adds, so `preventDefault` keeps the native values and
   `stopImmediatePropagation` keeps every Radix control (RadioGroup, Select, Checkbox) on the value
   the person chose. It renders a hidden span only to find its form: put it anywhere inside the
   `<form>` whose press can be refused.

   A form that leaves on ok (it unmounts, or <AuthForm> draws its `onDone`) loses nothing by it. */
'use client'

import { useEffect, useRef } from 'react'

export function KeepValuesOnReset() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const form = ref.current?.closest('form')
    if (!form) return
    const keep = (e: Event) => {
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    form.addEventListener('reset', keep, { capture: true })
    return () => form.removeEventListener('reset', keep, { capture: true })
  }, [])
  return <span ref={ref} hidden data-keep-values />
}
