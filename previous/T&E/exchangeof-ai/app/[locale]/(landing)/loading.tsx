/* The front door's L state (go-live phase 1, lane A, 18 Oct 2026; the landing audit of 17 Oct 2026, rank 14).

   The shared boundary (app/[locale]/loading.tsx) is a ghost list on the page's own ground: in front of the landing
   it painted a white skeleton, then the dark hero replaced it — a flash on every cold open. The hero's first screen is
   the stage, so the landing's fallback is the stage ground and nothing else: no skeleton, no text, no motion, the
   viewport's full height in the colour the hero opens on (`--landing-stage-0`, app/globals.css). `aria-busy` tells
   a screen reader the page is still arriving. Static, no data, no copy — the four ghost rules of
   tests/perimeter/loading-states.test.ts hold. */
export default function Loading() {
  return <div style={{ minHeight: '100svh', backgroundColor: 'var(--landing-stage-0)' }} aria-busy="true" />
}
