'use client'
/* The error page of last resort (go-live phase 1, lane A, 18 Oct 2026; work/prod/PLAN.md item C).

   app/[locale]/error.tsx catches an error INSIDE the root layout; an error in the root layout itself (the messages,
   the theme cookie, the provider) replaces the whole document, and without this file Next draws its own unstyled
   page. This one is the house's, and it has nothing to lean on: it renders its own <html> and <body>, it cannot read
   the messages (the provider is what failed), and it cannot know the locale. So it says the one thing in both
   languages — "Something went wrong" and, marked `lang="tr"`, "Bir şeyler ters gitti" — under the Solid mark (drawn
   inline in the text colour, app/icon.svg's path: no request, no colour literal), with one control, "Try again",
   which calls Next's `reset()`. No digit, no reference number (the digest lookup is a request, and the page that
   made it is the page that failed), no external request: the stylesheet and the self-hosted faces are the app's own.
   It follows the operating system's theme (no stamp, as for a stranger). */
import '@/app/globals.css'
import { fontVariables } from '@/app/fonts'
import { Button } from '@/components/ui/button'

/** The Solid mark's one path (app/icon.svg, from the brand package): a block with three bars cut out. */
const MARK = 'M0 0 H24 V24 H0 Z M4 5.0 H13 V8.4 H4 Z M4 10.3 H20 V13.7 H4 Z M4 15.6 H15 V19.0 H4 Z'

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-16 text-foreground">
          <div className="flex w-full max-w-[480px] flex-col items-start gap-4" data-global-error="">
            <svg viewBox="0 0 24 24" width="32" height="32" role="img" aria-label="Exchange of AI" className="text-foreground">
              <path fill="currentColor" fillRule="evenodd" d={MARK} />
            </svg>
            <div>
              <h1 className="m-0 text-title font-semibold">Something went wrong</h1>
              <p lang="tr" className="m-0 mt-1 text-title text-muted-foreground">
                Bir şeyler ters gitti
              </p>
            </div>
            <Button type="button" variant="outline" onClick={() => reset()}>
              Try again
            </Button>
          </div>
        </main>
      </body>
    </html>
  )
}
