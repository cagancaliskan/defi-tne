/* P5-B's action register (COMMON.md §9 / WAVE2-COMMON.md): every Server Action in
   `lib/actions/desk/**`, the permission it asserts, and the `audit_event.action` it writes.
   Mirrors `lib/actions/auth/registry.ts` (P2)'s shape. */
import type { ActionSpec } from '@/lib/actions/auth/registry'

export const DESK_ACTIONS: readonly ActionSpec[] = [
  { name: 'desk/friday.saveManualMetricAction', permission: 'desk.lead.write', auditAction: 'desk.friday.manual_metric_saved' },

  { name: 'desk/leads.addLeadNoteAction', permission: 'desk.lead.write', auditAction: 'desk.lead.note_added' },
  { name: 'desk/leads.openDealFromLeadAction', permission: 'desk.deal.write', auditAction: 'desk.deal.opened_from_lead' },
  { name: 'desk/leads.introduceLeadToMatchingAction', permission: 'desk.lead.write', auditAction: 'desk.lead.introduced_to_matching' },
  // Round 3 · Stage 6 (lane B): Deals › Enquiries — a /contact message (core.lead).
  { name: 'desk/enquiries.inviteEnquiryAction', permission: 'desk.lead.write', auditAction: 'desk.enquiry.invited' },
  { name: 'desk/enquiries.markEnquiryHandledAction', permission: 'desk.lead.write', auditAction: 'desk.enquiry.handled' },

  { name: 'desk/deals.createDealAction', permission: 'desk.deal.write', auditAction: 'desk.deal.created' },
  { name: 'desk/deals.advanceStageAction', permission: 'desk.deal.write', auditAction: 'desk.deal.stage_advanced' },
  { name: 'desk/deals.generateBaselineDocumentAction', permission: 'desk.deal.baseline_freeze', auditAction: 'desk.deal.baseline_document_generated' },
  { name: 'desk/deals.freezeBaselineAction', permission: 'desk.deal.baseline_freeze', auditAction: 'desk.deal.baseline_countersigned' },
  { name: 'desk/deals.recordRecoveryEventAction', permission: 'desk.deal.recovery_event', auditAction: 'desk.deal.recovery_recorded' },
  // SEC-009: a recovery counts toward the fee once a second desk person confirms it.
  { name: 'desk/deals.confirmRecoveryEventAction', permission: 'desk.deal.recovery_event', auditAction: 'desk.deal.recovery_confirmed' },
  { name: 'desk/deals.issueInvoiceAction', permission: 'desk.deal.invoice', auditAction: 'desk.deal.invoice_issued' },
  { name: 'desk/deals.closeLostAction', permission: 'desk.deal.write', auditAction: 'desk.deal.closed_lost' },

  { name: 'desk/pipeline.attestListingAction', permission: 'desk.listing.attest', auditAction: 'desk.pipeline.attested' },
  { name: 'desk/pipeline.precheckListingAction', permission: 'desk.listing.precheck', auditAction: 'desk.pipeline.consent_prechecked' },
  { name: 'desk/pipeline.rejectListingAction', permission: 'desk.listing.reject', auditAction: 'desk.pipeline.rejected' },

  { name: 'desk/matching.createMatchAction', permission: 'desk.match.create', auditAction: 'desk.matching.match_created' },

  { name: 'desk/consents.sendConsentRequestAction', permission: 'desk.consent_request.create', auditAction: 'desk.consents.request_sent' },
  { name: 'desk/consents.recordConsentResponseAction', permission: 'desk.consent_request.create', auditAction: 'desk.consents.response_recorded' },

  { name: 'desk/executions.recordExecutionAction', permission: 'slice.transition.executed', auditAction: 'desk.executions.confirmed' },
  { name: 'desk/executions.reportFailedExecutionAction', permission: 'slice.exit.failed_execution', auditAction: 'desk.executions.reported_failed' },

  { name: 'desk/authorities.createAuthorityAction', permission: 'desk.authority.write', auditAction: 'desk.authorities.created' },
  // SEC-006: the second person's own verb (desk_lead, compliance, head_compliance; ADR-0012);
  // the handler still refuses the creator (`authority_second_person`).
  { name: 'desk/authorities.confirmAuthorityAction', permission: 'desk.authority.confirm', auditAction: 'desk.authorities.confirmed' },
  { name: 'desk/authorities.deactivateAuthorityAction', permission: 'desk.authority.write', auditAction: 'desk.authorities.deactivated' },

  { name: 'desk/providers.recordProviderContactAction', permission: 'desk.lead.write', auditAction: 'desk.providers.contact_recorded' },
  { name: 'desk/providers.logOfferLadderAction', permission: 'desk.lead.write', auditAction: 'desk.providers.offer_ladder_logged' },
  { name: 'desk/providers.recordPhaseExitAction', permission: 'desk.lead.write', auditAction: 'desk.providers.phase_exit_recorded' },
  { name: 'desk/providers.setNeverListedAction', permission: 'desk.lead.write', auditAction: 'desk.providers.never_list_updated' },
  { name: 'desk/providers.addCarveOutAction', permission: 'desk.lead.write', auditAction: 'desk.providers.carve_out_added' },
  { name: 'desk/providers.applyCarveOutAction', permission: 'desk.instrument_rule.write', auditAction: 'desk.providers.carve_out_applied' },

  { name: 'desk/instruments.changeInstrumentModeAction', permission: 'desk.instrument_rule.write', auditAction: 'desk.instruments.mode_changed' },

  { name: 'desk/reference.addPricePointAction', permission: 'desk.reference.write', auditAction: 'desk.reference.price_point_added' },
  { name: 'desk/reference.addInstrumentRateAction', permission: 'desk.reference.write', auditAction: 'desk.reference.instrument_rate_added' },
  { name: 'desk/reference.addFxRateAction', permission: 'desk.reference.write', auditAction: 'desk.reference.fx_rate_added' },

  { name: 'desk/renewals.recordRenewalObservationAction', permission: 'desk.lead.write', auditAction: 'desk.renewals.observation_recorded' },

  // Round 3 · Stage 5 (plan 3d): the desk lead's standing broker-not-principal statement, every 90
  // days; the handler refuses every seat but the desk lead's.
  { name: 'desk/standing-statement-action.signBrokerStatementAction', permission: 'evidence_pack.write', auditAction: 'desk.broker_statement.signed' },
]
