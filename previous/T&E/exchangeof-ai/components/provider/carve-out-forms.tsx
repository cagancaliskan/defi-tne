'use client'
/* Propose/Sign forms on `/provider/carve-outs` (19 §3 Phase B exit criterion). Both submit
   this package's own `lib/actions/provider/carve-outs.ts` actions — `account_owner` only
   (the consent authority); every other seat sees `permission_denied` through the same
   banner. */
import { ActTick, useActTick } from '@/components/market/act-tick'
import { proposeCarveOutAction, signCarveOutAction } from '@/lib/actions/provider/carve-outs'
import { ProviderForm, SubmitButton, type ProviderFormLabels } from './provider-form'

type L = ProviderFormLabels & { submitting: string }

const INSTRUMENTS = ['azure_ptu', 'openai_gc', 'vertex_gsu', 'bedrock_pt', 'anthropic_pt', 'neocloud_top'] as const

export function ProposeCarveOutForm({
  labels,
}: {
  labels: L & { propose: string; class: string; instrument: string; instrumentAny: string; capPerQuarter: string; capCurrency: string; evidencePackAsConsentRecord: string; note: string }
}) {
  return (
    <ProviderForm action={proposeCarveOutAction} labels={labels}>
      {() => (
        <div className="grid grid-cols-1 gap-2">
          <input
            name="class"
            required
            placeholder={labels.class}
            className="r border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary"
          />
          <select name="instrument" defaultValue="" className="r border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary">
            <option value="">{labels.instrumentAny}</option>
            {INSTRUMENTS.map((i) => (
              <option key={i} value={i}>{i}</option>
            ))}
          </select>
          <span className="flex flex-wrap items-center gap-2">
            <input
              name="capPerQuarter"
              inputMode="decimal"
              placeholder={labels.capPerQuarter}
              className="r w-32 border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary"
            />
            <input
              name="capCurrency"
              maxLength={3}
              placeholder={labels.capCurrency}
              className="r w-16 border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary"
            />
          </span>
          <label className="flex min-h-[24px] items-center gap-2 py-1 text-caption">
            <input type="checkbox" name="evidencePackAsConsentRecord" value="true" className="size-4 shrink-0 accent-primary" /> {labels.evidencePackAsConsentRecord}
          </label>
          <input
            name="note"
            placeholder={labels.note}
            className="r border border-border bg-background px-2 py-1 text-caption outline-none transition-colors hover:border-border focus-visible:border-primary"
          />
          <SubmitButton label={labels.propose} pendingLabel={labels.submitting} />
        </div>
      )}
    </ProviderForm>
  )
}

/* The signature is the X1 legal act (Wave 6, W6-L4; w6-staff-merges.md §6.18): with `act`, the tick
   sits directly before the one filled "Sign", which is never disabled — an unticked press sends
   nothing and says "Tick the box to sign." at the tick (components/market/act-tick.tsx). Without
   `act` it is the bare submit it always was. */
export function SignCarveOutForm({ proposalId, labels, act }: { proposalId: string; labels: L & { sign: string }; act?: { tick: string; tickFirst: string } }) {
  const tick = useActTick()
  return (
    <ProviderForm action={signCarveOutAction} hidden={{ proposalId }} labels={labels} onSubmit={act ? tick.guard : undefined}>
      {() => (
        <>
          {act ? <ActTick label={act.tick} tickFirst={act.tickFirst} tick={tick} testId="carve-out-tick" /> : null}
          <div>
            <SubmitButton label={labels.sign} pendingLabel={labels.submitting} />
          </div>
        </>
      )}
    </ProviderForm>
  )
}
