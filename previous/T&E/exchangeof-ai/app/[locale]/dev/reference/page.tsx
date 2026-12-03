/* THE REFERENCE WALL — development only, `notFound()` in production.

   19 Sep 2026, the founder's METHOD for the reskin: render the chosen 21st.dev components
   UNTOUCHED, with their own demo data, beside the page being rebuilt, and close every
   visible difference in spacing, type size, colour, border and radius until the only
   difference left is the data.

   Nothing on this page is adapted. No <Shell>, no <Figure>, no messages, no locale — the
   whole point is that these are the author's pixels, not ours, so any gap between this
   screen and /register is OURS. That also means this page deliberately breaks house rules
   that every real page must keep (bare numbers, English strings, raw links): it is a
   measuring stick, not a surface, and it can never be reached by a signed-in seat because
   the rail does not carry it and production does not serve it.

   The four are the ones named in docs/ui-rules.md §5:
     efferd/efferd-dashboard-2       the app shell and the overall look
     uilayout.contact/advanced-stats the stat cards
     felipemenezes098/card-05        the item card
     reaviz/area-chart-1             the primary chart */
import { notFound } from 'next/navigation'
import { setRequestLocale } from 'next-intl/server'

import AdvancedStats from '@/components/ui/advanced-stats'
import IncidentReportCard from '@/components/ui/area-chart-1'
import { Card05 } from '@/components/ui/card-05'
import { EfferdDashboard2 } from '@/components/ui/efferd-dashboard-2'

export const dynamic = 'force-static'

/* Each slab is its own containing block. efferd-dashboard-2 ships a `position: fixed`
   sidebar — correct for a whole app, wrong for a wall of samples, where it would hang over
   every component below it. `translateZ(0)` makes the slab the containing block for its own
   fixed descendants, so each sample is isolated without editing the sample. */
function Slab({ name, from, children }: { name: string; from: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border">
      <header className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-3">
        <h2 className="text-[15px] font-medium">{name}</h2>
        <code className="font-mono text-[12px] text-muted-foreground">{from}</code>
      </header>
      <div className="relative isolate overflow-hidden [transform:translateZ(0)]">{children}</div>
    </section>
  )
}

export default async function ReferencePage({ params }: PageProps<'/[locale]/dev/reference'>) {
  const { locale } = await params
  setRequestLocale(locale)
  if (process.env.NODE_ENV === 'production') notFound()

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <Slab name="App shell and overall look" from="efferd/efferd-dashboard-2">
        <EfferdDashboard2 />
      </Slab>

      <Slab name="Stat cards" from="uilayout.contact/advanced-stats">
        <AdvancedStats />
      </Slab>

      <Slab name="Primary chart" from="reaviz/area-chart-1">
        <div className="p-6">
          <IncidentReportCard />
        </div>
      </Slab>

      <Slab name="Item card" from="felipemenezes098/card-05">
        <div className="p-6">
          <Card05 />
        </div>
      </Slab>
    </main>
  )
}
