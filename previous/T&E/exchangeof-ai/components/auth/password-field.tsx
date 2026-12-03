/* <PasswordField> — a password input with a show/hide control.

   Sourced from 21st.dev: `tom_ui/label-input` (id 10260). What was kept: the mechanics —
   swap `type` between `password` and `text`, keep the toggle a `type="button"` so it never
   submits. The floating label, the raw palette focus rings and the 200ms transform were not.

   THE CONTROL IS A WORD (W4-L3, 26 Sep 2026; DESIGN-DIRECTION §2.8, w4-settings-front.md §6.3).
   The eye icon became "Show" / "Hide": a stock `ghost sm` Button inside the field row, whose
   visible word says what pressing it does (GOV.UK password input: "button text defaults to
   Show"). Searched again 26 Sep 2026: #2814, #2815, #2816, #6278 and #1504 are all an eye icon
   (one a clickable <div>, one a strength meter), so nothing is installed. Its accessible name is
   the longer phrase when the page supplies one ("Show password", GOV.UK's `aria-label`), which
   contains the visible word (WCAG 2.5.3). It carries no `aria-pressed`: its words already flip,
   and a label that flips under a pressed state reads "Hide, pressed" (the house rule the chart
   rail keeps, tests/unit/charts/workspace-render.test.ts).

   THE LABEL ROW'S ASIDE (`labelAside`). The sign-in card puts "Forgotten your password?" on
   the password's label row, right-aligned. The forms between the page and this field are the
   security round's (components/auth/{login,signup}-form.tsx, simple-forms.tsx) and pass this
   field two words only, so a page hands the aside — and the long names — down through
   <PasswordFieldProvider> instead of through the form. A `labelAside` prop wins over the
   provider's. The aside comes first in the document, so a keyboard meets it before the input it
   sits above.

   ON A PHONE (Round 4 · Part 1, D3). The input is 40 px tall like every auth field
   (components/auth/field.tsx) and the 28 px toggle sits 6 px from its top (`max-md:top-1.5`), so
   it stays centred. A form that must fit one screen passes `hintBeside`: "At least twelve
   characters." rides on the label's line (the sign-up form). */
'use client'

import { createContext, useContext, useId, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldFrame } from './field'

type PasswordFieldExtras = {
  /** Right of the label, on its row: the sign-in card's "Forgotten your password?". */
  aside?: ReactNode
  /** The toggle's accessible names ("Show password" / "Hide password"). */
  names?: { show: string; hide: string }
}

const Extras = createContext<PasswordFieldExtras>({})

/** What a page adds to the password field inside the form it renders. */
export function PasswordFieldProvider({ aside, names, children }: PasswordFieldExtras & { children: ReactNode }) {
  return <Extras.Provider value={{ aside, names }}>{children}</Extras.Provider>
}

export function PasswordField({
  name,
  label,
  hint,
  hintBeside = false,
  error,
  required = true,
  autoComplete = 'current-password',
  labels,
  labelAside,
}: {
  name: string
  label: string
  hint?: string
  /** The short hint on the label's line (components/auth/field.tsx `hintBeside`). */
  hintBeside?: boolean
  error?: string
  required?: boolean
  autoComplete?: 'current-password' | 'new-password'
  /** The toggle's visible words: "Show" / "Hide". */
  labels: { show: string; hide: string }
  labelAside?: ReactNode
}) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  const extras = useContext(Extras)
  const aside = labelAside ?? extras.aside
  const describedBy = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean).join(' ')
  const field = (
    <FieldFrame id={id} label={label} hint={hint} hintBeside={hintBeside} error={error} required={required}>
      <div className="relative">
        <Input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          required={required}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          className="pr-16 max-md:h-10"
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setVisible((v) => !v)}
          aria-controls={id}
          aria-label={extras.names ? (visible ? extras.names.hide : extras.names.show) : undefined}
          className="absolute top-0.5 right-0.5 max-md:top-1.5"
          data-password-toggle={visible ? 'hide' : 'show'}
        >
          {visible ? labels.hide : labels.show}
        </Button>
      </div>
    </FieldFrame>
  )
  if (!aside) return field
  return (
    <div className="relative" data-label-aside="">
      <div className="absolute top-0 right-0 text-footnote leading-none">{aside}</div>
      {field}
    </div>
  )
}
