/* L — /market/documents/[id] (W2-L5): the page's own shape — the title, the one integrity
   line, the text of the document in one column, then the button. Static ghost frame only (the
   market area's vocabulary, ../../_components/skeleton.tsx): no figure, no zero, no motion. */
import { GhostHeader } from '../../_components/skeleton'

export default function Loading() {
  return (
    <div className="wrap py-8" aria-busy="true" aria-hidden="true">
      <GhostHeader lede={false} />
      <div className="flex max-w-[60rem] flex-col gap-4">
        <div className="h-[10px] w-[40%] max-w-[320px] border-b border-border" />
        <div className="r h-[240px] max-w-[68ch] border border-dashed border-border" />
        <div className="r h-[36px] w-[130px] border border-dashed border-border" />
      </div>
    </div>
  )
}
