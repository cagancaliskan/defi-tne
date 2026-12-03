/* <DepartmentChips> — the department filter row of Commitments and Spend (Round 3 · Stage 3; plan
   Part 2: "department chip on Commitments, Spend, Reports" in the Departments experience).

   All · each live department · No department, as the house <ChipLink>s: a filter that changes the
   URL is navigation (`?dept=<id|none>`, lib/queries/register/department-filter.ts), so each chip is
   a link that survives a reload and a bookmark, the current one a solid fill (`aria-current`), never
   a line. A department's name is the company's own word, printed as written. `rule` is the one
   sentence a page owes when its match is not obvious (Spend: by the team's name). Drawn by the page
   only in the Departments experience. Server component. */
import { ChipLink } from '@/components/app/toolbar'
import { deptParam, type DeptFilter, type LiveDepartment } from '@/lib/queries/register/department-filter'

export function DepartmentChips({
  label,
  live,
  current,
  hrefOf,
  words,
  rule,
}: {
  /** The row's accessible name ("Department"). */
  label: string
  live: readonly LiveDepartment[]
  current: DeptFilter
  /** The page's own URL with this filter (`?dept=` set or dropped), through lib/routes `withQuery`. */
  hrefOf: (dept: string | undefined) => string
  words: { all: string; none: string }
  rule?: string
}) {
  const now = deptParam(current)
  const chips: { key: string; value: string | undefined; text: string }[] = [
    { key: 'all', value: undefined, text: words.all },
    ...live.map((d) => ({ key: d.id, value: d.id, text: d.name })),
    { key: 'none', value: 'none', text: words.none },
  ]
  return (
    <div className="flex flex-col gap-1.5" data-department-filter="">
      <nav aria-label={label} className="flex flex-wrap items-center gap-2">
        {chips.map((c) => (
          <ChipLink key={c.key} href={hrefOf(c.value)} current={c.value === now} scroll={false}>
            <span data-dept={c.value ?? 'all'}>{c.text}</span>
          </ChipLink>
        ))}
      </nav>
      {rule ? (
        <p className="m-0 text-footnote text-muted-foreground" data-department-rule="">
          {rule}
        </p>
      ) : null}
    </div>
  )
}
