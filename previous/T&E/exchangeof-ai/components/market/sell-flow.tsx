/* Sell in one screen — the client half (Round 3 · Stage 4, plan 3b; founder, 9 Oct 2026: "every
   paperwork step goes"). The page (app/[locale]/(customer)/market/transfers/new) reads and
   decides; these components only take input and post it.

     (No commitment yet: the picker is the page's own, `_screens/pick.tsx` `PickCommitment`.)
     SellChoice        a URL-backed choice (the TR seller's book) over the stock RadioGroup: the
                       value posts with the form AND stays in the URL, so a reload keeps it.
     SellForm          THE form: units · book · the committed rate and the model lock (each
                       only while the commitment has not said) · the price with what the BUYER pays per unit and the
                       list rate beside it, a plain line while the price is above the corridor's
                       ceiling ("nobody buys"; the press is refused), the corridor and the seller's
                       net as arithmetic ·
                       the one question "Anything unusual about where this capacity came from?"
                       (No / Yes, no default; Yes shows one chip per declaration column and a
                       note) · the probe-receipt fold where it helps · on an amber price the
                       one-sentence low-price statement · signing-as, ONE tick, ONE button
                       "Put it on offer" (`sellAction`). The live total — what the seller receives
                       for the whole offer — is the screen's one `density="full"` figure, and the
                       only figure here recomputed as the seller types.
     DiscardDraft      the way out of a draft (SECURITY-R2 SEC2-038): a draft holds its units
                       against the commitment's cap until it leaves, so the seller can discard it
                       (`discardDraftAction`, intake → withdrawn) behind a <ConfirmSubmit>.

   A refusal is answered where it belongs (`CHECK_ROW_OF`): at the units, the receipt, the price
   or the question when a field is wrong, at the top of the form otherwise; the page re-reads and
   says what changed (an offer that waits, an offer that ended).

   A REFUSED PRESS KEEPS EVERY VALUE (walk loop 2, Z10: one refusal cost Zeynep eight actions).
   React 19 resets a `<form action>` after every action, refused or not: the native reset empties
   the uncontrolled inputs (units, the note, the receipt), and its `reset` event makes every Radix
   control fall back to its first value — the tick unticks, "How you got it" returns to "Choose
   one", and the book's RadioGroup calls `onValueChange` with TRY, which `SellChoice` follows with
   `router.replace(…book=try_domestic)`. `KeepValuesOnReset` cancels that reset on this form, in
   the capture phase, before the native reset or any Radix listener runs; nothing the seller typed
   or picked moves, and the refusal stays where it is drawn. (It lives in
   components/app/keep-values-on-reset.tsx since the gate fixes of 10 Oct: /contact carries it too.) Said once: while that refusal
   (`price_outside_corridor`) is on screen, the live "nobody buys" line steps aside — the two
   carried the same sentence twice (walk loop 2, copy nits).

   21st.dev, searched for this screen (Round 3 · Stage 4): "single-step order form" (4883, 28569,
   9660, 8281, 7974, 7053 — multistep forms, a questionnaire, a checkout card), "trade ticket"
   (27122 swap ticket, 22433/6492/7644/31044 event and flight tickets, 27124 a trade journal
   table), "sell order entry form price quantity total" (20055 and 28589 steppers, 36084/29356
   checkout summaries, 24942 an add-on selector with a live total) and "multi-select toggle chips"
   (26775/35008 multi-select dropdowns, 35042 chip group, 29206 toggle group). None is a single
   sell ticket: the tickets are decorative cards, the checkout summaries are a fixed cart, and the
   chip groups animate a check the stock ToggleGroup already draws. So this is glue over stock
   parts — Input, InputGroup, RadioGroup, ToggleGroup, Select, Textarea, KeyValueList, <Figure>,
   <Money>, <Fold> — hand-written, and said so here (CLAUDE.md rule 16). */
'use client'

import { useId, useState, type ReactNode } from 'react'

import { ConfirmSubmit } from '@/components/app/confirm-submit'
import { KeepValuesOnReset } from '@/components/app/keep-values-on-reset'
import { Fold } from '@/components/app/fold'
import { KeyValueList } from '@/components/app/key-value-list'
import { Figure, type FigureLabels } from '@/components/figure/figure'
import { Money } from '@/components/figure/money'
import { Input } from '@/components/ui/input'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { dec } from '@/domain/decimal'
import { useRouter } from '@/i18n/navigation'
import { isMarketSellerRefusalCode } from '@/lib/actions/market-seller/refusals'
import { CHECK_ROW_OF, type CheckField, type CheckRow } from '@/lib/actions/market-seller/rules'
import { UNUSUAL_CHIPS, type UnusualChip } from '@/lib/actions/market-seller/schemas'
import type { MarketActionState } from '@/lib/actions/market-seller/state'
import { discardDraftAction, sellAction } from '@/lib/actions/market-seller/wizard'
import type { AppObservation } from '@/lib/fmt/figure'
import { fixed } from '@/lib/queries/market-seller/fixed'
import { ActFooter, Consequence, FieldBlock, MarketBanner, MarketForm, MarketSubmit, type BannerLabels } from './listing-wizard'

/** Where this state's refusal is drawn: a field of the form, or the top. */
function placeOf(state: MarketActionState): CheckRow | CheckField | 'top' {
  if (state.status !== 'refused' || !isMarketSellerRefusalCode(state.code)) return 'top'
  const at = CHECK_ROW_OF[state.code]
  return at === 'units' || at === 'receipt' || at === 'price' || at === 'declaration' ? at : 'top'
}

/** The banner, drawn only at the place the state belongs to. */
function BannerAt({ at, state, labels }: { at: CheckRow | CheckField | 'top'; state: MarketActionState; labels: BannerLabels }) {
  return placeOf(state) === at ? <MarketBanner state={state} labels={labels} /> : null
}

/** The press was refused above the ceiling: its banner (at the price) already says nobody buys,
 *  so the live line that says the same is not drawn beside it. */
function refusedAbove(state: MarketActionState): boolean {
  return state.status === 'refused' && state.code === 'price_outside_corridor'
}

/** A field's own "needs attention" line, from an `invalid` state. */
function fieldError(state: MarketActionState, name: string, labels: BannerLabels): string | undefined {
  return state.status === 'invalid' && state.fields[name] ? (labels.messages.invalid ?? labels.fallback) : undefined
}

/* ── a URL-backed choice ──────────────────────────────────────────────────────────────── */

export type SellChoiceProps = {
  /** The form field it posts as. */
  name: string
  legend: string
  value: string
  options: { value: string; label: string }[]
  /** value → the page's URL with this choice, so a reload keeps it. */
  hrefs: Readonly<Record<string, string>>
}

export function SellChoice({ name, legend, value, options, hrefs }: SellChoiceProps) {
  const router = useRouter()
  const [current, setCurrent] = useState(value)
  const legendId = useId()
  return (
    <div data-sell-choice={name}>
      <p id={legendId} className="m-0 mb-1.5 text-footnote font-medium">
        {legend}
      </p>
      <RadioGroup
        name={name}
        value={current}
        aria-labelledby={legendId}
        onValueChange={(v) => {
          // Only a pick the seller makes moves the page (a refused press never re-picks the book).
          if (v === current) return
          setCurrent(v)
          const href = hrefs[v]
          if (href) router.replace(href, { scroll: false })
        }}
        className="flex flex-col gap-2"
      >
        {options.map((o) => {
          const itemId = `${legendId}-${o.value}`
          return (
            <div key={o.value} className="flex items-center gap-2">
              <RadioGroupItem value={o.value} id={itemId} data-testid={`${name}-${o.value}`} />
              <Label htmlFor={itemId} className="text-footnote font-normal">
                {o.label}
              </Label>
            </div>
          )
        })}
      </RadioGroup>
    </div>
  )
}

/* ── the one form ──────────────────────────────────────────────────────────────────────── */

const DECIMAL = /^[+−-]?\d{1,10}(\.\d{1,10})?$/
const UNITS = /^\d{1,14}(\.\d{1,6})?$/

/** The typed price as a decimal string, or null while it is not one. */
function priceOf(raw: string): string | null {
  const v = raw.trim()
  return DECIMAL.test(v) ? v.replace('−', '-').replace(/^\+/, '') : null
}

export type SellUnits =
  | { editable: true; label: string; hint?: ReactNode }
  /** A draft's units are fixed; `value` is the decimal string the total multiplies by. */
  | { editable: false; label: string; value: string; node: ReactNode; note: string }

export type UnusualLabels = {
  question: string
  yes: string
  no: string
  /** "What is unusual?" */
  chipsLegend: string
  chips: Record<UnusualChip, string>
  note: string
  noteHint: string
}

export type SellBuyerSide = {
  /** Known with the corridor (the committed rate is on the commitment); absent while the form
   *  still asks the rate — then `byRate` finishes the arithmetic as the seller types it. */
  billing?: string
  fee?: string
  ceiling?: string
  /** The parts of the buyer's side that do not need the rate (`SellPreview.byRate`): the ceiling is
   *  `list − bill − fee`, with the bill the typed rate (0 when prepaid) and the fee the buyer
   *  fraction of it, in the settlement currency (`factor` converts the rate's currency). */
  byRate?: { structure: 'prepaid' | 'take_or_pay'; buyerRate: string; factor: string; above: string }
  listRate: string
  labels: { pays: string; listRate: string; cheapest?: string }
  /** The cheapest offer on the Market now, as its buyer pays it — one <Figure> (server); absent
   *  when there is none (walk loop 2, S4: what the seller competes with). */
  cheapest?: ReactNode
  /** "Your committed rate plus the buyer fee reaches the list rate, so a buyer gains only if you
   *  pay." — only while the ceiling is at or below zero. */
  atList?: ReactNode
  /** "Buyers also take over your provider bill of $150.00 per PTU-month." — only with a bill. */
  takesOver?: ReactNode
  /** "Plus a buyer fee of … per …" — only with a fee. */
  buyerFee?: ReactNode
  /** "At this price a buyer pays more than the list rate, so nobody buys. Put it at $0.00 or less."
   *  Drawn while the typed price is above the ceiling — except while the press was refused
   *  `price_outside_corridor`, whose banner already says it. Absent in `byRate` mode (the form
   *  draws it from `byRate.above`). */
  above?: ReactNode
}

export type SellFormProps = {
  /** `{ commitmentId }` to start the offer, or `{ listingId }` for a draft already started. */
  hidden: Readonly<Record<string, string>>
  units: SellUnits
  /** The TR seller's settlement book (absent for everyone else, or once the draft exists). */
  book?: SellChoiceProps
  /** The committed rate, asked only when the commitment has none (saved on the commitment). */
  rate?: { label: string; hint: string; currency: 'USD' | 'TRY'; perUnit: string }
  /** The model lock, asked only while the commitment has not said (saved on the commitment). */
  model?: { question: string; hint: string; yes: string; no: string; models: string; modelsHint: string }
  price: { label: string; hint: string; fixed?: string }
  /** The corridor sentence and its fold (server); null when there is none to show yet. */
  corridor: ReactNode
  money: {
    currency: 'USD' | 'TRY'
    decimals: number
    /** The seller's fee per unit (a decimal string), or null with no corridor. */
    fee: string | null
    /** The fee as a <Figure> — "Not final" rides on it (server). */
    feeNode: ReactNode
    /** "per PTU-month" */
    perUnit: string
    labels: { ask: string; fee: string; net: string; total: string }
    /** The live total's observation, all but its value (the server knows its provenance). */
    total: { o: Omit<AppObservation, 'value'>; labels: Partial<FigureLabels>; methodHref: string }
    /** The buyer's side of the price (the transfer walk, Z9; components/market/sell-price.tsx):
     *  what the buyer pays per unit at the typed price — the price plus the provider bill it takes
     *  over plus the buyer fee — beside the list rate, and, while the price is above the ceiling,
     *  the line saying nobody buys (the press is refused `price_outside_corridor`). Decimal
     *  strings in the settlement currency; absent with no corridor. */
    buyer?: SellBuyerSide
  }
  /** "Speed up the ownership check" — the probe receipt, for the two weak instruments. */
  receipt?: { summary: string; label: string; hint: string; note: ReactNode }
  /** The question, while no declaration is on file. */
  unusual?: UnusualLabels
  /** The acquisition channel, asked only when no provider account is linked. */
  channel?: { label: string; placeholder: string; options: { value: string; label: string }[] }
  /** An amber price: the one-sentence low-price statement this press signs. */
  statement?: { sentence: string; due?: ReactNode; text: string }
  consequence: string
  act: { signingAs: string; confirm: string; tickFirst: string; submit: string; submitting: string }
  banner: BannerLabels
}

/** "… Put it at {ceiling} or less." — the raw message with its `<ceiling></ceiling>` slot filled by
 *  a <Money>, for a ceiling only the client knows (the rate is still being typed). */
function WithCeiling({ template, ceiling, currency, decimals }: { template: string; ceiling: string; currency: 'USD' | 'TRY'; decimals: number }) {
  const [a, z = ''] = template.split('<ceiling></ceiling>')
  return (
    <>
      {a}
      <Money v={ceiling} currency={currency} decimals={decimals} />
      {z}
    </>
  )
}

export function SellForm(p: SellFormProps) {
  const [typedPrice, setTypedPrice] = useState(p.price.fixed ?? '')
  const [typedUnits, setTypedUnits] = useState(p.units.editable ? '' : p.units.value)
  const [unusual, setUnusual] = useState<'yes' | 'no' | ''>('')
  const [chips, setChips] = useState<string[]>([])
  const [modelLocked, setModelLocked] = useState<'yes' | 'no' | ''>('')
  const [typedRate, setTypedRate] = useState('')
  const price = priceOf(typedPrice)
  const units = UNITS.test(typedUnits.trim()) ? typedUnits.trim() : null
  const net = price !== null && p.money.fee !== null ? dec(price).minus(dec(p.money.fee)) : null
  const total = net !== null && units !== null ? fixed(net.times(dec(units)), 2) : null
  const buyer = p.money.buyer
  // The buyer's side of the price: from the corridor when the commitment has its rate, else from
  // the rate being typed (`byRate`, the corridor's own arithmetic: ceiling = list − bill − fee).
  const rateTyped = p.rate && buyer?.byRate ? priceOf(typedRate) : null
  const side = (() => {
    if (!buyer) return null
    if (!buyer.byRate) return buyer.billing !== undefined && buyer.fee !== undefined && buyer.ceiling !== undefined ? { billing: dec(buyer.billing), fee: dec(buyer.fee), ceiling: dec(buyer.ceiling) } : null
    if (rateTyped === null) return null
    const rate = dec(rateTyped).times(dec(buyer.byRate.factor))
    const billing = buyer.byRate.structure === 'prepaid' ? dec('0') : rate
    const fee = dec(buyer.byRate.buyerRate).times(rate)
    return { billing, fee, ceiling: dec(buyer.listRate).minus(billing).minus(fee) }
  })()
  // What the buyer pays per unit (20 §5 "Display": price + provider billing + buyer fee), and
  // whether that is over the list rate — the same comparison as the price against the ceiling.
  const buyerPays = price !== null && side ? dec(price).plus(side.billing).plus(side.fee) : null
  const aboveCeiling = price !== null && side ? dec(price).gt(side.ceiling) : false
  const symbol = p.money.currency === 'USD' ? '$' : 'TRY'
  const perUnit = <span className="text-muted-foreground"> {p.money.perUnit}</span>
  const questionId = useId()
  const modelId = useId()
  return (
    <MarketForm action={sellAction} hidden={p.hidden} testId="sell-form" tick="confirm" className="flex w-full max-w-[28rem] flex-col gap-6">
      {(state, extras) => (
        <>
          <KeepValuesOnReset />
          <BannerAt at="top" state={state} labels={p.banner} />

          <div className="flex flex-col gap-4">
            {p.units.editable ? (
              <FieldBlock id="units" label={p.units.label} hint={p.units.hint} error={fieldError(state, 'units', p.banner)}>
                <Input id="units" name="units" inputMode="decimal" onChange={(e) => setTypedUnits(e.target.value)} data-testid="units" />
              </FieldBlock>
            ) : (
              <div data-units-fixed>
                <p className="m-0 mb-1.5 text-footnote font-medium">{p.units.label}</p>
                <div className="text-body">{p.units.node}</div>
                <p className="m-0 mt-1 text-caption text-muted-foreground">{p.units.note}</p>
              </div>
            )}
            <BannerAt at="units" state={state} labels={p.banner} />
            {p.book ? <SellChoice {...p.book} /> : null}

            {p.rate ? (
              <FieldBlock id="committedRate" label={p.rate.label} hint={p.rate.hint} error={fieldError(state, 'committedRate', p.banner)}>
                <InputGroup>
                  <InputGroupAddon align="inline-start">
                    <InputGroupText>{p.rate.currency === 'USD' ? '$' : 'TRY'}</InputGroupText>
                  </InputGroupAddon>
                  <InputGroupInput
                    id="committedRate"
                    name="committedRate"
                    inputMode="decimal"
                    value={typedRate}
                    onChange={(e) => setTypedRate(e.target.value)}
                    data-testid="committed-rate"
                  />
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>{p.rate.perUnit}</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
              </FieldBlock>
            ) : null}

            {p.model ? (
              <div data-model-lock>
                <p id={modelId} className="m-0 mb-1.5 text-footnote font-medium">
                  {p.model.question}
                </p>
                <RadioGroup name="modelLocked" value={modelLocked} onValueChange={(v) => setModelLocked(v === 'yes' ? 'yes' : 'no')} aria-labelledby={modelId} className="flex gap-4">
                  {(['no', 'yes'] as const).map((v) => (
                    <div key={v} className="flex items-center gap-2">
                      <RadioGroupItem value={v} id={`${modelId}-${v}`} data-testid={`model-locked-${v}`} />
                      <Label htmlFor={`${modelId}-${v}`} className="text-footnote font-normal">
                        {v === 'yes' ? p.model!.yes : p.model!.no}
                      </Label>
                    </div>
                  ))}
                </RadioGroup>
                <p className="m-0 mt-1 text-caption text-muted-foreground">{p.model.hint}</p>
                {fieldError(state, 'modelLocked', p.banner) ? (
                  <p role="alert" className="m-0 mt-1 text-caption text-destructive">
                    {fieldError(state, 'modelLocked', p.banner)}
                  </p>
                ) : null}
                {modelLocked === 'yes' ? (
                  <div className="mt-3">
                    <FieldBlock id="lockedModels" label={p.model.models} hint={p.model.modelsHint} error={fieldError(state, 'lockedModels', p.banner)}>
                      <Input id="lockedModels" name="lockedModels" data-testid="locked-models" />
                    </FieldBlock>
                  </div>
                ) : null}
              </div>
            ) : null}

            <div>
              {p.price.fixed !== undefined ? (
                <>
                  <p className="m-0 mb-1.5 text-footnote font-medium">{p.price.label}</p>
                  <p className="m-0 text-body" data-price-fixed>
                    <Money v={p.price.fixed} currency={p.money.currency} decimals={p.money.decimals} />
                    {perUnit}
                  </p>
                  <p className="m-0 mt-1 text-caption text-muted-foreground">{p.price.hint}</p>
                </>
              ) : (
                <FieldBlock id="price" label={p.price.label} hint={p.price.hint} error={fieldError(state, 'price', p.banner)}>
                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <InputGroupText>{symbol}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      id="price"
                      name="price"
                      inputMode="decimal"
                      value={typedPrice}
                      onChange={(e) => setTypedPrice(e.target.value)}
                      aria-invalid={fieldError(state, 'price', p.banner) ? true : undefined}
                      data-testid="price"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupText>{p.money.perUnit}</InputGroupText>
                    </InputGroupAddon>
                  </InputGroup>
                </FieldBlock>
              )}
              {buyer ? (
                <div data-buyer-pays className="mt-3 flex flex-col gap-1.5">
                  <KeyValueList
                    bordered={false}
                    items={[
                      { label: buyer.labels.pays, value: <><Money v={buyerPays} currency={p.money.currency} decimals={p.money.decimals} />{perUnit}</> },
                      ...(buyer.cheapest && buyer.labels.cheapest ? [{ label: buyer.labels.cheapest, value: <span data-cheapest-offer>{buyer.cheapest}{perUnit}</span> }] : []),
                      { label: buyer.labels.listRate, value: <><Money v={buyer.listRate} currency={p.money.currency} decimals={p.money.decimals} />{perUnit}</> },
                    ]}
                  />
                  {buyer.atList ? (
                    <p data-at-list className="m-0 text-footnote">
                      {buyer.atList}
                    </p>
                  ) : null}
                  {buyer.takesOver ? <p className="m-0 text-caption text-muted-foreground">{buyer.takesOver}</p> : null}
                  {buyer.buyerFee ? <p className="m-0 text-caption text-muted-foreground">{buyer.buyerFee}</p> : null}
                  {aboveCeiling && side && !refusedAbove(state) ? (
                    <p role="status" data-price-above className="m-0 text-footnote font-medium">
                      {buyer.byRate ? <WithCeiling template={buyer.byRate.above} ceiling={side.ceiling.toString()} currency={p.money.currency} decimals={p.money.decimals} /> : buyer.above}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <BannerAt at="price" state={state} labels={p.banner} />
            </div>
            {p.corridor}
          </div>

          {/* Until the commitment's rate is saved there is no fee and no payout to state (walk loop 3,
              "$—" twice): the three lines and the live total wait for the corridor. */}
          {p.money.fee !== null ? (
            <div data-seller-net className="flex flex-col gap-3">
              <KeyValueList
                bordered={false}
                items={[
                  { label: p.money.labels.ask, value: <><Money v={price} currency={p.money.currency} decimals={p.money.decimals} />{perUnit}</> },
                  { label: p.money.labels.fee, value: <>{p.money.feeNode}</> },
                  { label: p.money.labels.net, value: <><Money v={net} currency={p.money.currency} decimals={p.money.decimals} />{perUnit}</> },
                ]}
              />
              <div data-sell-total>
                <p className="m-0 mb-1.5 text-footnote font-medium">{p.money.labels.total}</p>
                <Figure
                  o={{ ...p.money.total.o, value: total } as AppObservation}
                  density="full"
                  where="sell:total"
                  labels={p.money.total.labels}
                  methodHref={p.money.total.methodHref}
                />
              </div>
            </div>
          ) : null}

          {p.receipt ? (
            <div data-probe-receipt>
              <Fold name="probe-receipt" summary={p.receipt.summary}>
                <FieldBlock id="receipt" label={p.receipt.label} hint={p.receipt.hint}>
                  <Textarea id="receipt" name="receipt" rows={5} className="font-mono text-caption" data-testid="receipt" />
                </FieldBlock>
                <p className="m-0 text-footnote text-muted-foreground" data-testid="weak-note">
                  {p.receipt.note}
                </p>
              </Fold>
              <BannerAt at="receipt" state={state} labels={p.banner} />
            </div>
          ) : null}

          {/* THE LEGAL ACT (X1): what the seller declares, signing-as, the one tick, the one button. */}
          <section data-legal-act="offer" aria-label={p.act.submit} className="flex flex-col gap-6 rounded-lg border border-border p-4">
            {p.channel ? (
              <div className="flex flex-col gap-1.5" data-channel>
                <Label htmlFor="channel" className="text-footnote">
                  {p.channel.label}
                </Label>
                <Select name="channel">
                  <SelectTrigger id="channel" className="w-full" data-testid="channel" aria-invalid={fieldError(state, 'channel', p.banner) ? true : undefined}>
                    <SelectValue placeholder={p.channel.placeholder} />
                  </SelectTrigger>
                  <SelectContent>
                    {p.channel.options.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {fieldError(state, 'channel', p.banner) ? (
                  <p role="alert" className="m-0 text-caption text-destructive">
                    {fieldError(state, 'channel', p.banner)}
                  </p>
                ) : null}
              </div>
            ) : null}

            {p.unusual ? (
              <div className="flex flex-col gap-3" data-unusual>
                <div>
                  <p id={questionId} className="m-0 mb-1.5 text-footnote font-medium">
                    {p.unusual.question}
                  </p>
                  <RadioGroup name="unusual" value={unusual} onValueChange={(v) => setUnusual(v === 'yes' ? 'yes' : 'no')} aria-labelledby={questionId} className="flex gap-4">
                    {(['no', 'yes'] as const).map((v) => (
                      <div key={v} className="flex items-center gap-2">
                        <RadioGroupItem value={v} id={`${questionId}-${v}`} data-testid={`unusual-${v}`} />
                        <Label htmlFor={`${questionId}-${v}`} className="text-footnote font-normal">
                          {v === 'yes' ? p.unusual!.yes : p.unusual!.no}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                  {fieldError(state, 'unusual', p.banner) ? (
                    <p role="alert" className="m-0 mt-1 text-caption text-destructive">
                      {fieldError(state, 'unusual', p.banner)}
                    </p>
                  ) : null}
                </div>
                {unusual === 'yes' ? (
                  <div className="flex flex-col gap-3" data-unusual-yes>
                    <div>
                      <p className="m-0 mb-1.5 text-footnote font-medium">{p.unusual.chipsLegend}</p>
                      <ToggleGroup type="multiple" variant="outline" size="sm" value={chips} onValueChange={setChips} className="flex-wrap" aria-label={p.unusual.chipsLegend}>
                        {UNUSUAL_CHIPS.map((c) => (
                          <ToggleGroupItem key={c} value={c} data-testid={`chip-${c}`}>
                            {p.unusual!.chips[c]}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                      {chips.map((c) => (
                        <input key={c} type="hidden" name={c} value="on" />
                      ))}
                    </div>
                    <FieldBlock id="note" label={p.unusual.note} hint={p.unusual.noteHint} error={fieldError(state, 'note', p.banner)}>
                      <Textarea id="note" name="note" rows={3} maxLength={500} data-testid="note" />
                    </FieldBlock>
                  </div>
                ) : null}
                <BannerAt at="declaration" state={state} labels={p.banner} />
              </div>
            ) : null}

            {p.statement ? (
              <div data-statement="distress" data-testid="amber-hold" className="flex flex-col gap-2">
                <input type="hidden" name="lowPrice" value="on" />
                <p className="m-0 text-body">{p.statement.sentence}</p>
                {p.statement.due ? <p className="m-0 text-footnote text-muted-foreground">{p.statement.due}</p> : null}
                <p className="m-0 text-body" data-statement-text>
                  {p.statement.text}
                </p>
              </div>
            ) : null}

            <div>
              <Consequence text={p.consequence} />
              <ActFooter
                signingAs={p.act.signingAs}
                confirm={p.act.confirm}
                tickFirst={p.act.tickFirst}
                state={state}
                extras={extras}
                submit={p.act.submit}
                submitting={p.act.submitting}
                confirmTestId="confirm-sell"
                submitTestId="submit-sell"
              />
            </div>
          </section>
        </>
      )}
    </MarketForm>
  )
}

/* ── the way out of a draft (SEC2-038) ─────────────────────────────────────────────────── */

export type DiscardDraftLabels = { discard: string; consequence: string; keep: string; discarding: string; banner: BannerLabels }

/** Discard this draft: the stock ghost trigger asks first (<ConfirmSubmit>, critical), and the
 *  confirming submit is the stock default Button (CLAUDE.md checklist). The action answers the
 *  commitment's Sell screen again, where its units can be offered anew. */
export function DiscardDraft({ listingId, labels }: { listingId: string; labels: DiscardDraftLabels }) {
  return (
    <MarketForm action={discardDraftAction} hidden={{ listingId }} testId="discard-draft">
      {(state) => (
        <>
          <MarketBanner state={state} labels={labels.banner} />
          <ConfirmSubmit testId="ask-discard-draft" labels={{ title: labels.discard, consequence: labels.consequence, trigger: labels.discard, cancel: labels.keep }}>
            <MarketSubmit label={labels.discard} pendingLabel={labels.discarding} testId="submit-discard-draft" />
          </ConfirmSubmit>
        </>
      )}
    </MarketForm>
  )
}
