/* The refusal catalogue for the index administration area. Same shape as the auth and desk
   catalogues (components/auth/refusals.ts, components/desk/refusals.ts), owned here.

   A refusal is a product feature (product.md §0): the code is an identifier — the same bytes
   in both locales, in the audit row and in the API body — and the rule beside it is the
   corpus line that produced it. Only the sentence shown with it is translated
   (messages/{en,tr}/index.json `refusal.<code>`). */

export const INDEX_REFUSALS = {
  permission_denied: 'integrity §2.3 — the static permission matrix',
  index_role_required: '04 §8.4 GOV3 — index administration pages are for the administrator\'s own seats',
  not_found: 'the referenced row does not exist',
  // intake (20 §9; ADR-03; Invariant 10/11)
  evidence_pack_incomplete: '20 §9; ADR-03 — a print requires a complete evidence pack',
  not_settled: '20 §3 — a print follows settlement',
  desk_principal: '04 §8.2; Invariant 10 — T&E is broker and never principal',
  ubo_overlap_not_a_print: '04 §8.2; Invariant 10 — a related-party trade is recorded, never printed',
  already_decided: '04 §8.4 P18 — this pack has already been decided against its current hash',
  print_refused: 'ADR-03 — market.print() refused the slice; its own reason code is kept beside this one',
  reason_required: '04 §8.4 P18 — every exclusion carries its reason and its author',
  // series and publication (04 §8.3; 08 §11; Invariant 20)
  gov1_entity_missing: '04 §8.4.1 (1); ADR-16 — the first unflagged point needs the entity record',
  series_suspended: '04 §8.3; 08 §11 CB9 — a suspended or de-listed series does not publish',
  series_not_suspended: '04 §8.3 — only a suspended series can be restored',
  publication_halted: '08 §11 CB5/CB9 — an open index_publication halt stops publication',
  no_draft: '04 §8.3 — compute the window before publishing',
  already_published: '04 §8.5 — a point is published once; a correction is a revision',
  preview_changed: '#65 — the value published is the value the reader saw; a window that moved since the page drew it is looked at again',
  series_exists: '04 §8.3 — a series code or key is used once',
  no_instrument_rule: 'Part 4d — a series needs an instrument rule in force for its key',
  threshold_not_met: '04 §8.3 — below threshold the point is flagged and labelled an assessment',
  // revisions (04 §8.5; Invariant 20)
  revision_limit: '04 §8.5 — a point may be revised once',
  revision_window_closed: '04 §8.5 — a revision lands within 48 hours of publication',
  revision_after_settlement: '04 §8.5 — no revision after a contract has settled against the point, ever',
  not_published: '04 §8.5 — only a published point can be revised',
  // governance (04 §8.4, §8.4.1; ADR-16; 08 §6)
  oversight_composition: '04 §8.4.1 (2); 19 §4 rung 4 — the committee must be constituted to decide',
  minutes_required: '04 §8.4 — decisions are minuted, rejections included',
  four_eyes_required: '08 §6 — an index override needs two named people',
  four_eyes_same_person: '08 §6 — the approver may not be the requester',
  four_eyes_revenue_owner: '08 §6 — the approver may not own the index revenue line',
  four_eyes_already_approved: '08 §6 — the second signature is written once; another member has already approved this override',
  impersonation_refused: '08 §6 — an override is signed by a named member in their own session, never while someone is impersonating them',
  version_exists: '05 §5 — a methodology version is signed once and never rewritten',
  invalid_params: '05 §5 — every methodology parameter lives in the signed record',
  licence_required: '05 §5 — history is a licensed feed; the free tier is the current-day headline',
  /** SEC-011 (SECURITY-R1) — an override is signed only by a member who has confirmed their
   *  password (and two-step code, when it is on) in the last ten minutes (lib/auth/step-up.ts
   *  `requireStepUp`); the same corpus line as every other area's `step_up_required`. */
  step_up_required: 'SEC-011 — a sensitive act needs the password, and the two-step code when it is on, confirmed in the last ten minutes',
} as const

export type IndexRefusalCode = keyof typeof INDEX_REFUSALS

export function indexRefusalRule(code: string): string {
  return (INDEX_REFUSALS as Record<string, string>)[code] ?? code
}

export function isIndexRefusalCode(v: unknown): v is IndexRefusalCode {
  return typeof v === 'string' && v in INDEX_REFUSALS
}
