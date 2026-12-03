'use client'
/* <CommandPalette> — ⌘K over the shadcn `command` primitive (cmdk). Jump to a page,
   organisation, listing or commitment by id. The caller passes the role-filtered item
   list; this component knows nothing about roles. Its name on screen is "Search"
   (`common.shell.commandPalette`, Wave 1): the reader searches; "command palette" is our word.

   Props
     items   { label, href, group, hint? }[] — href is an internal (locale-less) pathname
     labels  { trigger, placeholder, empty, pages }
   Sourced from 21st.dev: originui/command (id 382) inspected; the shadcn primitive is
   equivalent and is what is installed. De-branded: 2px radius, no shadow, no animation. */
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { useRouter } from '@/i18n/navigation'

export type PaletteItem = { label: string; href: string; group: string; hint?: string }

export function CommandPalette({ items, labels }: { items: PaletteItem[]; labels: { trigger: string; placeholder: string; empty: string } }) {
  const [open, setOpen] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    document.addEventListener('keydown', down)
    return () => document.removeEventListener('keydown', down)
  }, [])

  const groups = Array.from(new Set(items.map((i) => i.group)))

  return (
    <>
      {/* THE STOCK GHOST BUTTON (Round 4 polish §1.5, 11 Oct 2026). It was a hand-rolled
          bordered box — a second edge in a bar that already has its hairline. Now it is the
          catalog Button, `ghost` at `icon` size: icon-only below `md`, and from `md` up it
          widens to the word "Search" and the ⌘K hint, in sentence case and muted ink, with no
          box around either. The aria-label is the same word on every width. The `icon` size
          carries no gap, so `md:gap-1.5` (the default size's own) spaces the word from the hint;
          the hint overrides the base `kbd` rule (11 px mono uppercase) with the house 12 px
          caption in Geist, sentence case. */}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        aria-label={labels.trigger}
        className="font-normal text-muted-foreground md:w-auto md:gap-1.5 md:px-2.5"
      >
        <Search aria-hidden />
        <span className="hidden md:inline">{labels.trigger}</span>
        <kbd className="hidden font-sans text-caption leading-none tracking-normal normal-case text-muted-foreground md:inline">⌘K</kbd>
      </Button>
      <CommandDialog open={open} onOpenChange={setOpen} title={labels.trigger} description={labels.placeholder}>
        <Command>
          <CommandInput placeholder={labels.placeholder} />
          <CommandList>
            <CommandEmpty>{labels.empty}</CommandEmpty>
            {groups.map((g) => (
              <CommandGroup key={g} heading={g}>
                {items
                  .filter((i) => i.group === g)
                  .map((i) => (
                    <CommandItem
                      key={i.href}
                      value={`${i.label} ${i.href} ${i.hint ?? ''}`}
                      onSelect={() => {
                        setOpen(false)
                        router.push(i.href)
                      }}
                    >
                      {/* The hint (an instrument's code) is matched by `value` above but not
                          drawn: the item's name is its words, and a code on screen is the
                          thing the quiet pass removes (Wave 1, 24 Sep 2026). */}
                      <span>{i.label}</span>
                    </CommandItem>
                  ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
