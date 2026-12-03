/* <EmptyState> — E0: what is missing, and the single next action.

   Simplified 18 Sep 2026. The previous version grew a stacked three-tile media device, a
   `title` and a `secondary` action, pulled from cnippet-empty. An audit of all 185 call
   sites found that **none of them passes any of the three.** It was decoration written for
   an imagined caller, and it is gone. The API is back to what is actually used: a sentence
   naming what is missing, and one action.

   The remaining job is the copy, not the component. 123 of the 185 call sites pass no
   `action` at all, and the staff areas fall back to two shared strings — "No rows." and
   "Nothing here yet." — neither of which names what is missing or what to do. The register
   and market sentences are the model: "No source connected and no commitment entered —
   there is nothing to measure yet."

   ONE COMPONENT FOR EVERY EMPTY STATE (DESIGN-DIRECTION §0.14, AM-W1-9; 24 Sep 2026): a
   sentence and at most one action — never the stock `Empty` family in house code (its icon
   tile and its link underline are both on the never list). The action is a stock `outline`
   Button around the Link: an empty state's button is never the page's one filled block. The
   API (`sentence`, `action`, `scroll`) is unchanged, so no call site moved.

   UNBOXED (Round 4 · polish §1.3, 11 Oct 2026). The card around the sentence — a border, the
   card fill and 24px of padding — went: an empty region is a sentence where the rows would be,
   on the page's own ground, starting at the x the rows would start at. A box round one muted
   sentence was the heaviest thing on an empty page. `data-empty-state` marks it for the sweep. */
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'

/* `scroll` (22 Sep 2026, plan v4.1 §1.1): an action that stays inside the Market workspace
   changes only the query string, and Next scrolls the document to the top on such a
   navigation unless told not to — so the workspace passes `scroll={false}`. Omitted, the
   link is today's markup. */
export function EmptyState({ sentence, action, scroll }: { sentence: string; action?: { label: string; href: string }; scroll?: false }) {
  return (
    <div data-empty-state="" className="flex flex-col items-start gap-3 py-2">
      <p className="m-0 max-w-[60ch] text-muted-foreground">{sentence}</p>
      {action && (
        <Button asChild variant="outline">
          <Link href={action.href} scroll={scroll}>
            {action.label}
          </Link>
        </Button>
      )}
    </div>
  )
}
