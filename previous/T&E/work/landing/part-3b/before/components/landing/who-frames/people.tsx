/* The people's screen · Sign-up's first question, rebuilt (Round 4 · landing part 3, lane L3-WHO, 17 Oct 2026).

   ITS ONE JOB, beside "People and one-person companies" in "Who it is for" (components/landing/who-for.tsx): show the
   person what the door opens on — the sign-up asks first whether the account is a company or just them, and "just
   me" is a first-class answer (ADR-0013: no procurement, no officer words). Rebuilt from the product's own sign-up
   (components/auth/signup-form.tsx, its kind chooser), in its own words (`auth.signup.*`), cut to that one question:
     · FOCAL: the question itself, "Who is this account for?" (`auth.signup.kindLabel`), drawn as the screen's focal
       line at the landing's display clamp (`FOCAL_SIZE`, weight 500) with NO label over it — the screen's name in
       the panel's bar ("Request access", `auth.signup.title`) already says where we are, and a money figure would
       be a number the sign-up never shows;
     · ROWS: the two answers as chooser rows, each its answer and its one-line hint (`auth.signup.kindCompany` /
       `kindCompanyHint`, `kindPersonal` / `kindPersonalHint`) — "Just me" CHOSEN, on the SOLID fill (`bg-primary
       text-primary-foreground`, its hint at `opacity-80`, `data-landing-frame-chosen`), as the product's own chooser
       draws a checked answer (signup-form.tsx `KindRow`) and as the house draws every chosen value — "selection is a
       solid neutral fill, never a faint grey" (the founder, walk loop 2, 10 Oct 2026; CLAUDE.md checklist: the light
       location fill is where you are, a chosen radio is `bg-primary`). The brief asked for the light location fill;
       on this `bg-muted` panel in light that is a 0.97 → 0.925 step, the faint grey the founder refused. A selection
       is a fill, never a line, a ring or a radio dot. The other answer is plain, at the same inset so the two align.
       Then ONE field drawn as a fact row: "Email" (`auth.signup.emailLabel`) with its hint as the muted value
       (`auth.signup.emailHint`) — no address: the sample holds none, and the landing never invents one (rule 2);
     · ACTION: the press "Request access" (`auth.signup.submit`) and nothing after it: no arrow, no state word — a
       request leads to no state the product names yet (<Act> without `state`, parts.tsx).
   No figure, so no `[data-landing-data]` and no digit at all. Every piece is parts.tsx's (no border, ring or shadow;
   type roles only but for the focal clamp). Catalog search: who-for.tsx and docs/ui-rules.md §5 part 3 records. */
import { getTranslations } from 'next-intl/server'

import { cn } from '@/lib/utils'

import { Act, FakeButton, Facts, Focal, FrameScreen, type FrameProps } from '../how-frames/parts'

/** The sign-up's two answers, in its own order; the person's answer is the chosen one. */
const KINDS = [
  { kind: 'company', name: 'signup.kindCompany', hint: 'signup.kindCompanyHint', chosen: false },
  { kind: 'personal', name: 'signup.kindPersonal', hint: 'signup.kindPersonalHint', chosen: true },
] as const

export async function PeopleFrame({ locale }: FrameProps) {
  const auth = await getTranslations({ locale, namespace: 'auth' })

  return (
    <FrameScreen
      frame="people"
      focal={<Focal figure={auth('signup.kindLabel')} />}
      foot={
        <>
          <div className="flex min-w-0 flex-col gap-4">
            <div data-landing-frame-chooser="" className="flex min-w-0 flex-col gap-1">
              {KINDS.map((k) => (
                <div
                  key={k.kind}
                  data-landing-frame-choice={k.kind}
                  data-landing-frame-chosen={k.chosen ? '' : undefined}
                  className={cn('flex min-w-0 flex-col gap-1 rounded-lg px-4 py-3.5 text-body', k.chosen ? 'bg-primary text-primary-foreground' : 'text-foreground')}
                >
                  <span className="font-medium">{auth(k.name)}</span>
                  <span className={k.chosen ? 'opacity-80' : 'text-muted-foreground'}>{auth(k.hint)}</span>
                </div>
              ))}
            </div>
            <Facts rows={[{ key: 'email', label: auth('signup.emailLabel'), value: <span className="text-muted-foreground">{auth('signup.emailHint')}</span>, field: true }]} />
          </div>
          <Act button={<FakeButton>{auth('signup.submit')}</FakeButton>} />
        </>
      }
    />
  )
}
