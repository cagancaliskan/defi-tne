/* The people's screen · THE PHONE — sign-up's first question on a phone (Round 4 · landing part 3, lane L3-WHO,
   17 Oct 2026; REDRAWN in part 3b, lane L3B-WHO, 17 Oct 2026 — docs/ui-rules.md §5 "Round 4 · landing part 3b records";
   its door opens the sign-up on "Just me" since part 7, lane C, 17 Oct 2026 — the landing audit's rank 4).

   WHY A PHONE. The founder, on part 3 (17 Oct 2026): "different kind of users cannot be easily visibly seperated, they
   must be … it must be easier to understand and not repeating itself on each part". Part 3 drew the three readers as
   three alike grey panels; part 3b gives each reader its own SHAPE, its own composition and its own small animation.
   A person signs up on a phone, so the people's screen is a PORTRAIT PHONE beside the words:
     · THE SHELL is a FILL, never a border (the founder's no-coloured-edges rule; a device's body is a dark fill with
       padding and the screen inside it): `bg-foreground`, `rounded-[2.25rem]`, `p-2.5`, 300 px wide on a phone and
       320 px from `md`. Its two radii are the device's own corners, a named deviation of the five radius tiers
       (docs/ui-rules.md §5 part 3b). No notch, no home bar, no status icons: furniture, not the product. In dark mode
       the tokens invert — a light phone with a dark screen — and it still reads as a phone.
     · THE SCREEN (`bg-background`, `rounded-[1.75rem]`, at least 560 px tall, 600 px from `md`) is the sign-up's
       first question re-flowed for a narrow screen, in the product's own words (components/auth/signup-form.tsx):
       the bar — "Request access" (`auth.signup.title`) at the left, "Sample" (`landing.tiles.sample`) at the right —
       then the question "Who is this account for?" (`auth.signup.kindLabel`) as the screen's one focal line, at the
       phone's own clamp `PHONE_FOCAL_SIZE` (24 px to 28 px on the screen's width: the screen is the `@container`), the
       ONE inline font size in this screen; the two answers stacked as the product's chooser rows (`kindCompany` /
       `kindCompanyHint`, `kindPersonal` / `kindPersonalHint`, the name at `text-body` medium and the hint at
       `text-footnote`, as signup-form.tsx `KindRow` draws them) with "Just me" CHOSEN on the solid fill (`bg-primary
       text-primary-foreground`, its hint at `opacity-80`, `data-landing-frame-chosen` — a chosen value is the solid
       fill, never a line, a ring or a radio dot); the Email field as the product's Field draws it — its label, the box
       (an empty `bg-muted` fill: no address, the sample holds none and the landing never invents one, rule 2) and its
       hint muted under it; and the press "Request access" (`auth.signup.submit`) as a FULL-WIDTH <FakeButton block>
       docked at the screen's foot (`mt-auto`, `p-5`), where a phone form keeps its submit. Since part 7 (the audit's
       rank 1: the drawn presses outshone the real doors) <FakeButton> is drawn a tier BELOW the doors — an eight per
       cent ink wash with the foreground ink (how-frames/parts.tsx) — so the darkest thing on the phone is the chosen
       answer, a value, never a press; and the row's real door (who-for.tsx) opens the sign-up on this same answer
       (`?kind=personal`), so the picture's promise holds on the form's first field.
     · THE ANIMATION "choose" (app/globals.css, inside `prefers-reduced-motion: no-preference`; the row carries
       `data-landing-who-anim="choose"`): the phone rises with the row (`.landing-rise`, 150 ms after the words); then
       "Just me" BECOMES chosen — unlit, its fill is transparent and its ink the foreground; lit, the fill arrives over
       320 ms after 600 ms; then the press rises, 900 ms after the row (`--enter-delay` on its own `.landing-rise`).
       Under reduced motion and without JavaScript the fill is there at once (no rule applies; the section's
       <noscript> rule paints it).
   A picture of the product: the root is `aria-hidden` and `inert`, and nothing inside is a control (the "button" is a
   span without `data-slot`). No figure, so no `[data-landing-data]` and no digit. Catalog searched for a device shell
   (17 Oct 2026, part 3b): nothing fits — the record is docs/ui-rules.md §5 part 3b. */
/* PART 9 (18 Oct 2026, the orchestrator; the founder: "examples and logos and etc. are fucking big"): the screen's floor comes
   down from 560 / 600 px to 520 / 540 px — the phone stood 620 px beside a words block of about 210 at 1728 × 975. Its
   content (the bar, the question, two answers, the email field and the docked press) needs about 420 px, so nothing
   is cut; the phone is still the tallest shape in the section, and the words now reach the scale's lede. */
import type { CSSProperties } from 'react'
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

import { FakeButton, type FrameProps } from '../how-frames/parts'

/** The question's size inside the phone: the screen's own width drives it (`cqi`), 24 px to 28 px — the landing's
 *  third inline clamp (after FOCAL_SIZE and WHO_NAME_SIZE), a named deviation recorded in docs/ui-rules.md §5 part 3b. */
export const PHONE_FOCAL_SIZE = 'clamp(1.5rem, 1rem + 2.2cqi, 1.75rem)'
const PHONE_FOCAL_STYLE: CSSProperties = { fontSize: PHONE_FOCAL_SIZE, lineHeight: 1.15 }

/** The phone rises a beat after the words; its press 900 ms after the row (the hero's `--enter-delay` idiom). */
const SCREEN_ENTER = { '--enter-delay': '150ms' } as CSSProperties
const PRESS_ENTER = { '--enter-delay': '900ms' } as CSSProperties

/** The sign-up's two answers, in its own order; the person's answer is the chosen one. */
const KINDS = [
  { kind: 'company', name: 'signup.kindCompany', hint: 'signup.kindCompanyHint', chosen: false },
  { kind: 'personal', name: 'signup.kindPersonal', hint: 'signup.kindPersonalHint', chosen: true },
] as const

export async function PeopleFrame({ locale }: FrameProps) {
  const [auth, l] = await Promise.all([getTranslations({ locale, namespace: 'auth' }), getTranslations({ locale, namespace: 'landing' })])

  return (
    <div
      data-landing-who-screen="people"
      data-landing-who-shape="phone"
      aria-hidden="true"
      inert
      className="landing-rise w-[300px] max-w-full justify-self-center rounded-[2.25rem] bg-foreground p-2.5 md:w-[320px]"
      style={SCREEN_ENTER}
    >
      <div data-landing-phone-screen="" className="@container flex min-h-[520px] min-w-0 flex-col overflow-hidden rounded-[1.75rem] bg-background text-foreground md:min-h-[540px]">
        <div data-landing-who-screen-bar="" className="flex items-baseline justify-between gap-4 px-5 pt-5 text-footnote text-muted-foreground">
          <span className="min-w-0">{auth('signup.title')}</span>
          <span data-landing-sample="" className="shrink-0">
            {l('tiles.sample')}
          </span>
        </div>
        <div className="flex min-w-0 flex-col gap-6 px-5 pt-8">
          <p data-landing-frame-figure="" className="m-0 font-medium" style={PHONE_FOCAL_STYLE}>
            {auth('signup.kindLabel')}
          </p>
          <div data-landing-frame-chooser="" className="-mx-1 flex min-w-0 flex-col gap-1">
            {KINDS.map((k) => (
              <div
                key={k.kind}
                data-landing-frame-choice={k.kind}
                data-landing-frame-chosen={k.chosen ? '' : undefined}
                className={cn('flex min-w-0 flex-col gap-1 rounded-lg px-4 py-3', k.chosen ? 'bg-primary text-primary-foreground' : 'text-foreground')}
              >
                <span className="text-body font-medium">{auth(k.name)}</span>
                <span className={cn('text-footnote', k.chosen ? 'opacity-80' : 'text-muted-foreground')}>{auth(k.hint)}</span>
              </div>
            ))}
          </div>
          <div data-landing-frame-field="email" className="flex min-w-0 flex-col gap-2">
            <span className="text-body font-medium">{auth('signup.emailLabel')}</span>
            <span data-landing-phone-input="" className="h-11 rounded-lg bg-muted" />
            <span className="text-footnote text-muted-foreground">{auth('signup.emailHint')}</span>
          </div>
        </div>
        <div data-landing-phone-press="" className="landing-rise mt-auto flex p-5" style={PRESS_ENTER}>
          <FakeButton block>{auth('signup.submit')}</FakeButton>
        </div>
      </div>
    </div>
  )
}
