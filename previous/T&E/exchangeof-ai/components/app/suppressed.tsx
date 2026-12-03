/* <Suppressed> — a figure slot that shows why the value is withheld, where the value would be
   (recon delta > 0.5%, basis mix > 0.80, < 28 days of history, exit cost unknown, below the
   index threshold). Never a zero, never an em dash pretending nothing happened.

   WORDS, NOT THE CODE (Wave 1 quiet pass, 24 Sep 2026; BUILD-SPEC §2.2 item 7). The label is
   13px muted sans and the `show` sentence is foreground ink. The reason CODE is the record's
   own word (rule 10) and travels in `title` and `data-reason` — for a test, an export or a
   reader who asks — but it is no longer the first thing on screen. */
export function Suppressed({ reason, show, label }: { reason: string; show?: string; label: string }) {
  return (
    <div data-reason={reason} title={reason} className="px-4 py-3">
      <div className="text-footnote text-muted-foreground">{label}</div>
      {show ? <div className="mt-1 text-body tabular-nums text-foreground">{show}</div> : null}
    </div>
  )
}
