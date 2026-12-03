"use client"

import * as React from "react"
import { cn } from "cn"

/* NO WRAPPER DIV.

   shadcn ships this inside `<div data-slot="table-container" class="relative w-full
   overflow-x-auto">`. Its only caller is components/app/data-table.tsx, which already wraps
   the table in its OWN scroll region — focusable, `role="region"` and labelled, because a
   wide table only a mouse can pan is a table a keyboard user cannot read.

   Two containers meant the wrong one scrolled. Measured on the 15-column listing board at
   375px: the inner div had scrollWidth 1951 against clientWidth 371 and did the scrolling;
   the outer one, the one a screen reader announces as "Table, scrollable" and the one a
   keyboard lands on, had nothing to scroll and the arrow keys did nothing. And because the
   inner div set `overflow-x: auto`, its `overflow-y` computed to `auto` too, making it the
   nearest scrollport — so `.dt thead th { position: sticky; top: 0 }` stuck to a box that
   never scrolls vertically, and every table with a scrollHeight lost its column headers at
   the first row. The unfocusable inner div was also exactly the axe
   `scrollable-region-focusable` violation this repo already tests for in the report.

   One container, carrying both axes, focusable and named. */
function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <table
      data-slot="table"
      className={cn("w-full caption-bottom text-sm", className)}
      {...props}
    />
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        className
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        className
      )}
      {...props}
    />
  )
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
