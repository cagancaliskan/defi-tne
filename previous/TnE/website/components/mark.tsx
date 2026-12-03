/* The open mark: three bars, lengths 9 · 16 · 11 at thickness 3.4 on a 16×14 field.
   Geometry verified against logo/README.md — do not round these numbers.

   Three observations at three levels; one extends and becomes the reference. That is the
   five-print threshold drawn in three rectangles.

   HARD RULE (logo/README.md): the solid and open marks never appear on the same surface.
   One page carries one of them. This site uses OPEN. There is no solid mark in this repo
   outside the favicon, which is a different surface. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 14" aria-hidden="true" focusable="false" className={className}>
      <g fill="currentColor">
        <rect x="0" y="0" width="9" height="3.4" />
        <rect x="0" y="5.3" width="16" height="3.4" />
        <rect x="0" y="10.6" width="11" height="3.4" />
      </g>
    </svg>
  )
}
