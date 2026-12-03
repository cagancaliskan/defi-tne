'use client'
/* <SheetDone> and useSheetDoneAction() — what a desk form in a sheet does once its action is
   recorded (Wave 5, W5-L2, 26 Sep 2026; w5-staff-lists.md §3.3, §5.2).

   The form says "Recorded." in place (`role="status"`, the same sentence `<DeskForm>` prints) and
   REPLACES the sheet's URL with `doneHref` — the same sheet with `done=1` — so the server draws
   the record's new state: the progress line moves, the list under the sheet loses the row, and
   the action slot shows <Decided> with the way to the next row. It never moves on by itself: the
   next row is a link the reader follows, or not (A5 W5-2). `scroll: false` — the page under the
   sheet must not jump.

   THE MOVE BELONGS TO THE ANSWER, NOT TO THE FORM (final gate, 27 Sep 2026). <SheetDone> used to
   make the move from an effect after the form committed its `ok`. But every desk action
   revalidates the page it is on (SECURITY-R2 re-pointed them at the W5/W6 pages), and Next hands
   the re-read page back IN THE SAME RESPONSE as the `ok`: the sheet re-renders at its new step,
   the form is no longer in it, and it unmounts in the very commit that carried `ok` — the effect
   never ran, `done=1` never came, and the sheet said "Nothing for you to do." where it should
   have said "Recorded.". So the move is made by `useSheetDoneAction`, as soon as the action
   answers `ok` and before anything commits; <SheetDone> is only the sentence a form that is
   still mounted shows meanwhile.

   A sheet is drawn on the client (<RouteSheet> portals its content), so a form in one never
   posted without JavaScript; a form with no `doneHref` keeps the Server Action itself and with
   it the post that works before hydration. */
import { useRouter } from '@/i18n/navigation'

export function SheetDone({ status }: { status: string }) {
  return (
    <p role="status" className="m-0 text-body text-foreground" data-sheet-done="">
      {status}
    </p>
  )
}

/** `action`, wrapped so that an `ok` replaces the address with `doneHref` the moment it is
 *  answered; `action` itself when there is no `doneHref`. */
export function useSheetDoneAction<S extends { status: string }>(
  action: (prev: S, form: FormData) => Promise<S>,
  doneHref: string | undefined,
): (prev: S, form: FormData) => Promise<S> {
  const router = useRouter()
  if (!doneHref) return action
  return async (prev: S, form: FormData): Promise<S> => {
    const next = await action(prev, form)
    if (next.status === 'ok') router.replace(doneHref, { scroll: false })
    return next
  }
}
