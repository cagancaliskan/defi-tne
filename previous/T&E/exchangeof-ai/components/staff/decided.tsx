/* <Decided> — what a staff sheet shows once its decision is recorded (Wave 5, W5-L1, 26 Sep 2026;
   w5-staff-lists.md §3.3).

     Released. Recorded at 26 Sep 2026 14:02 UTC.            role="status"
     [ Next: Business check · Buyer 1 Ltd → ]                 outline link to the next row
       — or —
     That was the last one.                                   muted, when the list has no next

   The form wrapper calls `router.refresh()` on `ok`, the sheet re-renders from the record's new
   state, and the sheet draws this in place of its action. `status` is the caller's filled
   `common.staff.decided` ("{outcome}. Recorded at {time}.", the time from lib/fmt); `next.label`
   is its filled `common.staff.stepper.nextItem`; `last` is `common.staff.stepper.last`. It NEVER
   MOVES ON BY ITSELF: the next row is a link the reader follows, or not.

   Hand-written, and why: the catalog's success alerts (21st #23623, #336) are an icon, a title and
   a description in a box — three parts for one sentence, and a check glyph the house does not draw
   beside words. This is one status line and the stock `Button` as a link. Plain component, no
   hooks: it renders on the server inside the sheet. */
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'

export function Decided({ status, next, last }: { status: string; next: { href: string; label: string } | null; last: string }) {
  return (
    <div data-decided className="flex flex-col items-start gap-2">
      <p role="status" className="m-0 text-body text-foreground">
        {status}
      </p>
      {next ? (
        <Button asChild variant="outline" size="sm">
          <Link href={next.href} scroll={false} className="plain" data-decided-next>
            {next.label}
            <span aria-hidden>→</span>
          </Link>
        </Button>
      ) : (
        <p className="m-0 text-footnote text-muted-foreground" data-decided-last>
          {last}
        </p>
      )}
    </div>
  )
}
