/* L — /register/commitments/new (W3-L3, 26 Sep 2026; w3-register.md §4.4). The shape of the
   seven-field save: the instruction under the title, six fields in
   one column of at most 560 px, and the footer with its one button. Static: no data, no figure,
   no motion. */
import { GhostHeader } from '@/components/register/ghost'

function Field({ half = false }: { half?: boolean }) {
  return (
    <div className={half ? 'min-w-0' : ''}>
      <span className="block h-[10px] w-[30%] max-w-[120px] border-b border-border" />
      <span className="mt-2 block h-8 rounded-lg border border-dashed border-border" />
    </div>
  )
}

export default function Loading() {
  return (
    <div data-state="loading" aria-busy="true" aria-hidden="true" className="wrap py-8">
      <GhostHeader lede />
      <div className="flex max-w-[35rem] flex-col gap-6">
        <div className="flex flex-col gap-4">
          <Field />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field half />
            <Field half />
          </div>
          <Field />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field half />
            <Field half />
          </div>
          <div className="border-t border-border py-3">
            <span className="block h-9 w-40 rounded-lg border border-dashed border-border" />
          </div>
        </div>
      </div>
    </div>
  )
}
