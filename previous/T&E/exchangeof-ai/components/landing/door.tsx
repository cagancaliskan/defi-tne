/* The landing's secondary door (17 Oct 2026, the audit's rank 1 — "the pictures' drawn buttons outshine the real doors").

   ONE door for the how step, the three readers and the closing: the stock Button (`variant="secondary"`, so the
   budget's one FILLED button stays the hero's `default`) with the landing's own fill, `.landing-door` in
   app/globals.css — the location fill (`--accent-ui`: a step stronger than the page on light, a step lighter than the
   stage on dark), its hover eight per cent toward the ink; and on the how section's lit row (itself the location
   fill) the stage ground with the stage ink, so the door never sinks into its row. A fill, never a border or a shadow
   (the founder, part 6: "unnecessary background borders"). 44 px tall, the control radius. The anchor inside is the
   caller's (a locale Link, or a plain anchor for an in-page hash). */
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** The door's classes over the stock secondary Button: the landing fill, 44 px, the control radius. */
export const DOOR = 'landing-door h-11 w-fit rounded-lg px-4'

export function Door({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Button asChild variant="secondary" size="lg" className={cn(DOOR, className)}>
      {children}
    </Button>
  )
}
