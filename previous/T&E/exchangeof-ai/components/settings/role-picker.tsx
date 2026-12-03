/* <RolePicker> — the role choice of Invite and Change role, per experience (Round 3 · Stage 3; plan
   Part 2; ./role-presets.ts decides what is offered).

   Team and Just me: three large selectable cards — Owner · Trader · Viewer — with the role's one
   sentence each, and a "More roles…" fold (the house <Fold>, native <details>) holding the other six
   as rows. Departments: every role, as rows, in four named groups. One radio group across all of it,
   posting `role` exactly as the old select did.

   21st.dev searched first ("role picker radio cards", "selectable cards radio group"): #28351 "Icon
   Card Radio Group" is the card grid this is, but its demo hard-codes its four items, marks the
   chosen card by its border colour (a coloured edge, banned) and would reinstall
   components/ui/radio-group.tsx over ours; #34718 "Choicebox" the same. So the pattern is #28351's
   grid built from what is installed: the stock `RadioGroup`, the stock `Card`, and the selection
   the sign-up chooser and the old role rows already use — a solid FILL (`bg-accent-ui`), never a
   border, ring or underline (no-coloured-edges, no-underlines). Hover is the neutral `bg-muted`. */
'use client'

import { Fold } from '@/components/app/fold'
import { Card } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import type { PresetGroup, RolePresets } from './role-presets'

export type RolePickerLabels = {
  /** The legend: "Role". */
  legend: string
  /** "More roles…" */
  more: string
  /** Departments' four group names. */
  groups: Readonly<Record<PresetGroup, string>>
  /** Each offered role's name and its one sentence (admin.roleName.*, admin.roles.*). */
  names: Readonly<Record<string, string>>
  hints: Readonly<Record<string, string>>
}

const FILL = 'has-[[data-state=checked]]:bg-accent-ui has-[[data-state=checked]]:text-accent-ui-foreground'

function RoleCard({ id, value, title, hint }: { id: string; value: string; title: string; hint?: string }) {
  return (
    <Label htmlFor={id} data-role-option={value} data-role-card="" className="block h-full cursor-pointer font-normal">
      <Card size="sm" className={`h-full gap-2 px-4 transition-colors hover:bg-muted ${FILL}`}>
        <span className="flex items-center gap-2">
          <RadioGroupItem value={value} id={id} />
          <span className="text-body font-medium">{title}</span>
        </span>
        {hint ? <span className="text-footnote opacity-80">{hint}</span> : null}
      </Card>
    </Label>
  )
}

function RoleRow({ id, value, title, hint }: { id: string; value: string; title: string; hint?: string }) {
  return (
    <Label htmlFor={id} data-role-option={value} className={`flex cursor-pointer items-start gap-3 px-4 py-3 font-normal transition-colors hover:bg-muted ${FILL}`}>
      <RadioGroupItem value={value} id={id} className="mt-0.5" />
      <span className="flex flex-col gap-1">
        <span className="text-body font-medium">{title}</span>
        {hint ? <span className="text-footnote opacity-80">{hint}</span> : null}
      </span>
    </Label>
  )
}

function Rows({ idPrefix, roles, labels }: { idPrefix: string; roles: readonly string[]; labels: RolePickerLabels }) {
  return (
    <Card className="gap-0 py-0">
      {roles.map((r, i) => (
        <div key={r}>
          {i > 0 ? <Separator /> : null}
          <RoleRow id={`${idPrefix}-${r}`} value={r} title={labels.names[r] ?? r} hint={labels.hints[r]} />
        </div>
      ))}
    </Card>
  )
}

export function RolePicker({
  presets,
  defaultRole,
  moreOpen = false,
  idPrefix,
  labels,
  error,
}: {
  presets: RolePresets
  defaultRole?: string
  /** Open "More roles…" on first render (the current role sits behind it). */
  moreOpen?: boolean
  idPrefix: string
  labels: RolePickerLabels
  error?: string
}) {
  return (
    <fieldset className="mb-4 border-0 p-0" data-role-picker={presets.layout}>
      <legend className="mb-2 text-footnote font-medium text-foreground">{labels.legend}</legend>
      <RadioGroup name="role" defaultValue={defaultRole} className="gap-3">
        {presets.layout === 'cards' ? (
          <>
            {presets.main.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-3" data-role-presets="">
                {presets.main.map((r) => (
                  <RoleCard key={r} id={`${idPrefix}-${r}`} value={r} title={labels.names[r] ?? r} hint={labels.hints[r]} />
                ))}
              </div>
            ) : null}
            {presets.more.length > 0 ? (
              <Fold name="more-roles" summary={labels.more} open={moreOpen || presets.main.length === 0}>
                <Rows idPrefix={idPrefix} roles={presets.more} labels={labels} />
              </Fold>
            ) : null}
          </>
        ) : (
          presets.groups.map((g) => (
            <div key={g.key} data-role-group={g.key} className="flex flex-col gap-2">
              <span className="text-footnote text-muted-foreground">{labels.groups[g.key]}</span>
              <Rows idPrefix={idPrefix} roles={g.roles} labels={labels} />
            </div>
          ))
        )}
      </RadioGroup>
      {error ? (
        <p role="alert" className="mt-1 mb-0 text-caption text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  )
}
