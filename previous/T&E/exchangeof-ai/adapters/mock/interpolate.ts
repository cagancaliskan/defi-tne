/* Moved (Round 4 · Part 3 · Stage A, lane L2): the mail interpolation rule is lib/mail/render.ts, shared by the queue,
   the dispatcher, this mock and the golden renderer. This path re-exports it for the tests and callers that still
   import it; new code imports '@/lib/mail/render'. */
export {
  MAX_SUBJECT_LENGTH,
  MAX_VAR_LENGTH,
  MailVarMissingError,
  STRUCTURED_VARS,
  escapeHtml,
  interpolate,
  missingVarPolicy,
  oneLine,
  renderTemplate,
  sanitizeVar,
  type InterpolateOptions,
} from '@/lib/mail/render'
