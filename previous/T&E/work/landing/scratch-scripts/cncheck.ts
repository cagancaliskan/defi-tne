import { cn } from '/Users/cagancaliskan/Desktop/T&E/exchangeof-ai/lib/cn'
const cases: Array<[string, string]> = [
  ['ol', cn('m-0 flex list-none flex-col p-0', false)],
  ['li last', cn('flex min-w-0 items-center gap-3 py-3.5 text-body first:pt-0 last:pb-0', false, 'text-foreground')],
  ['li notlast', cn('flex min-w-0 items-center gap-3 py-3.5 text-body first:pt-0 last:pb-0', false, 'text-muted-foreground')],
  ['dot last', cn('size-2 shrink-0 rounded-full', false, 'bg-foreground')],
  ['dot notlast', cn('size-2 shrink-0 rounded-full', false, 'bg-muted-foreground')],
  ['StateWord', cn('w-fit rounded-md bg-accent-ui px-3 py-1.5 text-body text-accent-ui-foreground', undefined)],
  ['ol across', cn('m-0 flex list-none flex-col p-0', true && 'md:grid md:grid-cols-3 md:gap-x-6')],
  ['li across', cn('flex min-w-0 items-center gap-3 py-3.5 text-body first:pt-0 last:pb-0', true && 'md:gap-4 md:py-0 md:text-title', 'text-foreground')],
  ['dot across', cn('size-2 shrink-0 rounded-full', true && 'md:size-2.5', 'bg-foreground')],
  ['StateWord across', cn('w-fit rounded-md bg-accent-ui px-3 py-1.5 text-body text-accent-ui-foreground', 'md:px-4 md:py-2 md:text-title')],
  ['providers phone', cn('m-0 grid list-none p-0 font-medium', 'mt-auto grid-cols-2 gap-x-4 gap-y-1 pt-6 text-callout')],
  ['providers square', cn('m-0 grid list-none p-0 font-medium', 'min-h-0 flex-1 auto-rows-fr grid-cols-1 pt-4 text-title @sm:text-display')],
]
for (const [k, v] of cases) console.log(k.padEnd(18), v)
