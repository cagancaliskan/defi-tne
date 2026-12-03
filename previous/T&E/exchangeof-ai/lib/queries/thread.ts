/* THE THREAD — one transfer's life, from whichever station you are standing at.

   The founder, 20 September 2026: "Each page seems to be independent from other one so our
   exchange market is looking disconnected and it is hard for a human mind to understand
   what's going on." This module is the answer to the second half. A page can now ask "what
   IS this, what is it part of, what has happened to it" and get one answer.

   THE CHAIN IS ALREADY IN THE DATABASE. Nothing here invents a relationship:

     register.commitment  ←  market.listing.commitment_id      0007_market.sql:112
     market.listing       ←  market.slice.listing_id           0007_market.sql:249 (NOT unique)
     market.slice         ←  market.match.slice_id             0007_market.sql:270 (UNIQUE)
     index.market_reference — slice_id, and NO foreign key at all

   `slice_listing_idx` is a plain index, not a unique one: an indivisible listing carries
   exactly one slice (the trigger at 0007:1021 refuses a second), a DIVISIBLE one carries
   several. So a chain anchored at a listing is a tree, and the caller is told so rather than
   being handed the first child and a lie.

   TWO FUNCTIONS, NEVER ONE. `chainOf` runs in the reader's own session; `indexChainOf` runs
   as the index administrator. They cannot be merged, because the index cannot see the same
   chain from the other end and pretending otherwise would read as data loss:

     · `app_index` cannot NAME `desk.*` — revoked twice at 0012_grants.sql:163-164 — and the
       `listing_id` on `market.v_slice_for_index` is a dead id, because `app_index` holds no
       grant on `market.listing`. The index chain terminates at the slice.
     · Going the other way, a seller sees `slice.state = 'printed'` and nothing about the
       print: not the rate, not the basis, not which series point consumed it. A REJECTED
       pack leaves a slice at `settled` with no database-visible reason at all.

   RLS DOES THE PERMISSION WORK, AND THERE IS ONE THING IT CANNOT SAY. A buyer reading a
   transfer sees the slice lane and an EMPTY listing lane, because `market.listing_state_event`
   is party-scoped to the seller (0020_tenant_read_perimeter.sql:212-214). RLS scopes that
   correctly; what it cannot do is distinguish "nothing happened" from "not yours to see".
   So every lane carries `visibility`, and a lane the reader is not party to comes back
   `withheld` rather than empty — `components/app/suppressed.tsx` exists for exactly this and
   the rule is §7's: never a zero, never an em dash pretending nothing happened.

   EVERYTHING HERE CROSSES A CLIENT BOUNDARY. The thread renders inside a Radix sheet, so
   every field is a string or a number — never a `Decimal` (it arrives as `{}` with no type
   error) and never a render function. `market.payment_event.amount` is `numeric(20,6)` and
   leaves as `::text`, which is also CLAUDE.md rule 3.

   AND SO NOTHING CROSSES THAT IS NOT DRAWN (LP-5, ADR-0012). Each lane used to carry the
   event's `actor`: a user uuid — the counterparty's, a desk person's — or, on the audit lane,
   a role. No component drew it, and this boundary would have shipped it with the first
   refactor that passed an event to the client whole. It is not selected; who did what is the
   audit trail's question (/register/audit), asked there with the reader's own verbs.
   tests/perimeter/customer-view-models.test.ts keeps it out. */
import type { SessionContext, Tx } from '@/lib/db/withSession'
import { withIndex, withSession } from '@/lib/db/withSession'
import { raw, rows, toIso } from '@/lib/queries/auth/sql'

/** Where the reader is standing. `match` is not a kind: a match IS its slice (UNIQUE). */
export type ThreadKind = 'commitment' | 'listing' | 'slice'
export type ThreadRef = { kind: ThreadKind; id: string }

/** A lane is one source of events. They are read together and shown as one history. */
export type Lane = 'listing' | 'slice' | 'payment' | 'deal' | 'audit'

export type Visibility = 'shown' | 'withheld'

export type LaneEvent = {
  lane: Lane
  /** The row this event is about — a listing id, a slice id, a commitment id. */
  subjectId: string
  /** Enum codes, never translated (rule 10). `from` is null on a lane that has no ladder. */
  from: string | null
  to: string
  at: string
  /** A decimal STRING for money, never a number and never a Decimal (rule 3). */
  amount: string | null
  /** ISO-4217, beside the amount — <Money> cannot render a figure without one. */
  currency: string | null
  note: string | null
}

export type Chain = {
  commitmentId: string | null
  listingId: string | null
  /** 0..N. More than one means a divisible listing was carved into several transfers. */
  sliceIds: string[]
  /** The station the reader asked about, so the strip can light it. */
  anchor: ThreadRef
  events: LaneEvent[]
  /** Per lane: did the reader see it, or is it withheld from them? */
  visibility: Record<Lane, Visibility>
}

type AnchorRow = { commitment_id: string | null; listing_id: string | null; slice_id: string | null }

/* ── the anchor ───────────────────────────────────────────────────────────────────────
   One query per entry kind rather than one clever query with a branch inside it: each of
   these is a straight index lookup (`listing_commitment_idx`, `slice_listing_idx`, the
   slice primary key), and a planner asked to choose between three arms is a planner that
   sometimes chooses wrong. */
async function anchorOf(tx: Tx, ref: ThreadRef): Promise<AnchorRow[]> {
  if (ref.kind === 'slice') {
    return rows<AnchorRow>(
      tx,
      /* LEFT JOIN, and the listing id comes off the SLICE.

         An inner join here returned NULL for a buyer, which was wrong in the exact way this
         module exists to prevent. `market.listing` is seller-scoped under RLS, so a buyer
         reading its own slice cannot see the listing row — an inner join therefore deleted
         the whole chain rather than the one part the buyer may not read.

         `market.slice.listing_id` is a column on the slice, so the buyer HAS it. Taking the
         id from there and left-joining only for `commitment_id` means the buyer learns that
         a listing exists (so its lane reads `withheld`) without learning anything in it. */
      raw`select l.commitment_id::text as commitment_id, s.listing_id::text as listing_id, s.id::text as slice_id
            from market.slice s
            left join market.listing l on l.id = s.listing_id
           where s.id = ${ref.id}::uuid`,
    )
  }
  if (ref.kind === 'listing') {
    return rows<AnchorRow>(
      tx,
      raw`select l.commitment_id::text as commitment_id, l.id::text as listing_id, s.id::text as slice_id
            from market.listing l
            left join market.slice s on s.listing_id = l.id
           where l.id = ${ref.id}::uuid
           order by s.id`,
    )
  }
  return rows<AnchorRow>(
    tx,
    raw`select l.commitment_id::text as commitment_id, l.id::text as listing_id, s.id::text as slice_id
          from market.listing l
          left join market.slice s on s.listing_id = l.id
         where l.commitment_id = ${ref.id}::uuid
         order by l.intake_at desc, s.id`,
  )
}

type EventRow = {
  lane: Lane
  subject_id: string
  from_state: string | null
  to_state: string
  at: string
  amount: string | null
  currency: string | null
  note: string | null
}

/* ── the lanes ────────────────────────────────────────────────────────────────────────
   One statement, five arms, ordered once. Every id is passed as an array so the whole
   history of a divisible listing's several slices arrives together.

   THE DESK LANE IS STAFF-ONLY, AND NOT BY OUR CHOICE. `desk.deal_stage_event` is revoked
   from `app_tenant` outright — 0020_tenant_read_perimeter.sql:78, "desk pipeline history
   (/desk/* is staff)" — while `desk.deal` is not, so a customer session that merely NAMES
   the table gets 42501 and takes the whole union down with it. It is also right on the
   merits: `desk.deal` is the desk's pursuit of a customer, not the customer's record of
   itself. So the arm is composed in only for a seat that holds it, and the lane comes back
   `withheld` for everyone else.

   `ops.audit_event` is matched on (resource_type, resource_id) — the pair
   `audit_event_resource_idx` (0041) was added for. resource_id is TEXT and the ids are
   uuids, so the uuid is cast to text and the COLUMN is left alone: casting the column
   would make the index unusable. */
async function eventsOf(
  tx: Tx,
  commitmentId: string | null,
  listingId: string | null,
  sliceIds: string[],
  deskHistory: boolean,
): Promise<EventRow[]> {
  /* DRIZZLE DOES NOT PASS A JS ARRAY AS A POSTGRES ARRAY. It expands it into a parameter
     LIST, so `${'${ids}'}::uuid[]` becomes `$3::uuid[]` for one element — "malformed array
     literal" — and `($3, $4)::uuid[]` for several — "cannot cast type record to uuid[]".
     Both were measured here before this comment existed.

     So the ids travel as ONE comma-joined string and are split in SQL, which is the pattern
     lib/queries/transfers/org.ts:116 already uses for exactly this. `nullif` handles the
     empty list, and the `coalesce` turns that NULL into an empty array rather than leaving
     it NULL: `x = any('{}')` is FALSE, which is the answer for "this listing has no slices
     yet", whereas `x = any(NULL)` is NULL, which reads as "unknown". */
  const joined = sliceIds.join(',')
  return rows<EventRow>(
    tx,
    raw`
      with ids as (
        select ${commitmentId}::uuid as commitment_id,
               ${listingId}::uuid    as listing_id,
               coalesce(string_to_array(nullif(${joined}, ''), ',')::uuid[], '{}'::uuid[]) as slice_ids
      )
      select lane, subject_id, from_state, to_state, at::text as at, amount, currency, note
        from (
      select 'listing'::text as lane, e.listing_id::text as subject_id,
             e.from_state::text as from_state, e.to_state::text as to_state,
             e.at as at, null::text as amount, null::text as currency, e.note
        from market.listing_state_event e, ids
       where e.listing_id = ids.listing_id

      union all
      select 'slice', e.slice_id::text,
             e.from_state::text, e.to_state::text, e.at, null::text, null::text, e.note
        from market.slice_state_event e, ids
       where e.slice_id = any(ids.slice_ids)

      union all
      /* payment_event hangs off the SETTLEMENT, not the slice (0007_market.sql:475) — one
         settlement per slice (UNIQUE), so the join is 1:1 and the slice id comes back from
         market.settlement. */
      select 'payment', st.slice_id::text,
             null, p.kind::text, p.at, p.amount::text, p.currency::text, null::text
        from market.payment_event p
        join market.settlement st on st.id = p.settlement_id, ids
       where st.slice_id = any(ids.slice_ids)


      ${deskHistory ? raw`
      union all
      select 'deal', d.id::text,
             ev.from_stage::text, ev.to_stage::text, ev.at, null::text, null::text, null::text
        from desk.deal d
        join desk.deal_stage_event ev on ev.deal_id = d.id, ids
       where d.commitment_id = ids.commitment_id
      ` : raw``}

      union all
      select 'audit', a.resource_id,
             null, a.action, a.at, null::text, null::text, null::text
        from ops.audit_event a, ids
       where a.resource_type is not null
         and (
           (a.resource_type = 'commitment' and a.resource_id = ids.commitment_id::text)
           or (a.resource_type = 'listing' and a.resource_id = ids.listing_id::text)
           or (a.resource_type = 'slice'   and a.resource_id = any(ids.slice_ids::text[]))
         )

        ) as lanes
       order by at asc
    `,
  )
}

function shape(ref: ThreadRef, anchors: AnchorRow[], events: EventRow[], deskHistory: boolean): Chain {
  const commitmentId = anchors[0]?.commitment_id ?? (ref.kind === 'commitment' ? ref.id : null)
  const listingId = anchors[0]?.listing_id ?? (ref.kind === 'listing' ? ref.id : null)
  const sliceIds = [...new Set(anchors.map((a) => a.slice_id).filter((x): x is string => !!x))]

  /* VISIBILITY IS A STRUCTURAL FACT, NOT A ROW COUNT.

     The first version of this inferred `withheld` from an empty lane, which is wrong in both
     directions: a staff seat with no desk deal for this commitment would have been told the
     deal lane was withheld from it, and any genuinely quiet lane would have read as hidden.

     The honest signals are the ones that say something about the READER:
       · the listing lane — the anchor took `listing_id` off the SLICE, which every party
         has, and left-joined `market.listing` for the commitment. So a listing that exists
         with no commitment behind it means the reader could not read the listing row at all
         (it is seller-scoped, 0020:212-214) — that, and only that, is `withheld`.
       · the deal lane — `desk.deal_stage_event` is revoked from `app_tenant` outright, so
         the answer is the seat, decided before the query ran.
     Everything else is scoped by RLS to rows the reader is a party to, so an empty lane there
     really does mean nothing happened. */
  const listingUnreadable = !!listingId && commitmentId === null

  return {
    commitmentId,
    listingId,
    sliceIds,
    anchor: ref,
    events: events.map((e) => ({
      lane: e.lane,
      subjectId: e.subject_id,
      from: e.from_state,
      to: e.to_state,
      at: toIso(e.at) ?? '',
      amount: e.amount,
      currency: e.currency,
      note: e.note,
    })),
    visibility: {
      listing: listingUnreadable ? 'withheld' : 'shown',
      slice: 'shown',
      payment: 'shown',
      deal: deskHistory ? 'shown' : 'withheld',
      audit: 'shown',
    },
  }
}

/** The chain as the reader's own seat sees it. Customer, provider, staff and regulator. */
export async function chainOf(ref: ThreadRef, ctx: SessionContext): Promise<Chain | null> {
  return withSession(ctx, async (tx) => {
    const anchors = await anchorOf(tx, ref)
    if (anchors.length === 0) return null
    const sliceIds = [...new Set(anchors.map((a) => a.slice_id).filter((x): x is string => !!x))]
    const deskHistory = ctx.orgType === 'te_staff' || ctx.orgType === 'regulator_readonly'
    const events = await eventsOf(tx, anchors[0].commitment_id, anchors[0].listing_id, sliceIds, deskHistory)
    return shape(ref, anchors, events, deskHistory)
  })
}

/* The chain as the INDEX sees it, which is a different and shorter chain.
   `market.v_slice_for_index` is filtered to `state in ('settled','printed')` (0012:99), so a
   slice that exited is not there at all — and its `listing_id` is a dead id, because the
   grant on `market.listing` was withheld. Nothing above this line is reachable. */
export type IndexChain = {
  sliceId: string
  state: string
  printed: boolean
  evidencePackId: string | null
  referenceId: string | null
}

export async function indexChainOf(sliceId: string, ctx: Omit<SessionContext, 'orgType' | 'tenantId'>): Promise<IndexChain | null> {
  return withIndex(ctx, async (tx) => {
    const found = await rows<{ slice_id: string; state: string; evidence_pack_id: string | null; reference_id: string | null }>(
      tx,
      raw`select v.slice_id::text as slice_id, v.state::text as state,
                 v.evidence_pack_id::text as evidence_pack_id,
                 r.id::text as reference_id
            from market.v_slice_for_index v
            left join index.market_reference r on r.slice_id = v.slice_id
           where v.slice_id = ${sliceId}::uuid`,
    )
    const row = found[0]
    if (!row) return null
    return {
      sliceId: row.slice_id,
      state: row.state,
      printed: row.state === 'printed',
      evidencePackId: row.evidence_pack_id,
      referenceId: row.reference_id,
    }
  })
}
