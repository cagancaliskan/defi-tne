/* Opening a <Fold> in a journey (W2 C0; BUILD-SPEC §3.0).

   Wave 2 moves what a page shows second — the details of a transfer, its proof, its money, the
   legal exits — into folds (components/app/fold.tsx: native <details>, `data-fold="<name>"`). A
   journey that clicks something inside one opens it first. TOLERANT on purpose, so the lanes can
   land in any order: a fold that is already open, or not there at all because the page has not
   moved its content into one yet, is left alone and the step goes on — the assertion that
   follows is what fails, with its own message, if the content is truly missing. */
import type { Page } from '@playwright/test'

/** Opens the closed fold named `name` on `page` (its `<summary>`), when there is one. */
export async function openFold(page: Page, name: string): Promise<void> {
  const summary = page.locator(`details[data-fold="${name}"]:not([open]) > summary`).first()
  if ((await summary.count()) === 0) return
  await summary.click()
}
