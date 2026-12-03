'use client'
/* Inherited from İşler/TnE/website/components/theme-switch.tsx. Light · Dark · System as one
   segmented group, not a rounded toggle. Sentence case in Geist Sans since the Wave 1 quiet
   pass (24 Sep 2026): no mono, no uppercase, no tracking outside <kbd>; the chosen one is the
   house selection fill (`bg-accent-ui`), not a primary slab.

   Three states, and since 18 Sep 2026 the ground state is DARK. A venue is read in a dark
   room next to other terminals, and the dark palette is also the better one — measured,
   --color-faint clears 4.34:1 on the dark ground against 3.09:1 on the light one. Light
   stays first-class and is still forced for print, the PDF and the shared report link,
   because the party who reads those is a finance signatory who prints them.

   The cookie is the CHOICE ('light' | 'dark' | 'system'); the stamp is what <html> carries.
   'system' means no data-theme attribute, so the ground follows the operating system — the
   behaviour that used to be the default is therefore still reachable, by name, rather than
   silently removed. An absent cookie is 'dark'. The root layout reads the cookie on the
   server and stamps it there, which is what stops the flash of the wrong theme.

   readTheme / themeStamp live in lib/theme.ts and are imported FROM there, never re-exported
   here: a re-export out of a 'use client' module is a client reference again, which is the
   error this file used to cause in the root layout. */
import { useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'

import { THEME_CHOICES, THEME_COOKIE, themeStamp, type ThemeChoice } from '@/lib/theme'

function apply(next: ThemeChoice) {
  const el = document.documentElement
  const stamp = themeStamp(next)
  if (stamp) el.setAttribute('data-theme', stamp)
  else el.removeAttribute('data-theme')
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`
}

export function ThemeSwitch({
  labels,
  initial = 'dark',
}: {
  labels: { group: string; light: string; dark: string; system: string }
  initial?: ThemeChoice
}) {
  // The server rendered data-theme from the same cookie `initial` came from, so the two
  // agree at hydration and no effect is needed to re-read the DOM.
  const [current, setCurrent] = useState<ThemeChoice>(initial)

  const set = (t: ThemeChoice) => {
    apply(t)
    setCurrent(t)
  }

  return (
    <div
      role="group"
      aria-label={labels.group}
      data-theme-switch
      className="r flex overflow-hidden border border-border text-footnote leading-none"
    >
      {THEME_CHOICES.map((t) => (
        <button
          key={t}
          type="button"
          data-theme-set={t}
          aria-pressed={current === t}
          onClick={() => set(t)}
          className="cursor-pointer border-0 border-l border-border bg-transparent px-2.5 py-[7px] text-muted-foreground transition-colors first:border-l-0 hover:bg-muted hover:text-foreground aria-pressed:bg-accent-ui aria-pressed:text-accent-ui-foreground aria-pressed:hover:bg-accent-ui aria-pressed:hover:text-accent-ui-foreground"
        >
          {t === 'light' ? labels.light : t === 'dark' ? labels.dark : labels.system}
        </button>
      ))}
    </div>
  )
}

/* THE TOP BAR'S THEME CONTROL (founder decision, 19 Sep 2026, B7: "Top bar is breadcrumb +
   search + theme toggle only").

   The three-button group above is right for a settings panel and wrong for a 56px bar next
   to a breadcrumb — it spells LIGHT DARK SYSTEM in full and takes a third of the row. This
   is the same three states behind one 32px control that cycles them, with the state in its
   accessible name so a screen reader is told which one is on rather than shown it. It
   writes the same cookie through the same `apply`, so the two controls cannot disagree.

   `data-theme-set` is kept on the button: it is what e2e clicks to change theme. */
const NEXT: Record<ThemeChoice, ThemeChoice> = { light: 'dark', dark: 'system', system: 'light' }

export function ThemeToggle({
  labels,
  initial = 'dark',
}: {
  labels: { group: string; light: string; dark: string; system: string }
  initial?: ThemeChoice
}) {
  const [current, setCurrent] = useState<ThemeChoice>(initial)
  const name = current === 'light' ? labels.light : current === 'dark' ? labels.dark : labels.system
  const Icon = current === 'light' ? Sun : current === 'dark' ? Moon : Monitor

  return (
    <button
      type="button"
      data-theme-switch
      data-theme-set={NEXT[current]}
      aria-label={`${labels.group}: ${name}`}
      title={`${labels.group}: ${name}`}
      onClick={() => {
        const next = NEXT[current]
        apply(next)
        setCurrent(next)
      }}
      className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-border bg-transparent text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&>svg]:size-4"
    >
      <Icon />
    </button>
  )
}
