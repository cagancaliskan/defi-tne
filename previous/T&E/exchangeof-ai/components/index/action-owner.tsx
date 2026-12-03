/* <ActionOwner> — one line where a control would have stood.

   Hiding a control the seat may not use is right: the product should not promise something
   it is going to refuse. Hiding it and leaving the space blank is not. An `index_analyst`
   reading the suspension section, or an `index_admin` reading the oversight queue, saw a
   heading, a lede and then nothing — and nothing does not distinguish "this is not yours"
   from "this page failed to load". So where the hidden control was the only thing in its
   region, the region says whose the action is instead of saying nothing.

   The sentence names the ROLE, not the permission code: `index.series.suspend` is an
   identifier the reader has never seen, and the person they have to ask is a person. */
export function ActionOwner({ sentence }: { sentence: string }) {
  return (
    <p data-action-owner className="m-0 max-w-[60ch] text-footnote text-muted-foreground">
      {sentence}
    </p>
  )
}
