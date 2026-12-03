/* Moved (Round 4 · Part 3 · Stage A, lane L2): the mail catalogue is lib/mail/catalogue.ts — the ids, their variables,
   and since Part 3 each template's class (transactional | commercial) and sealed variables. This path re-exports it for
   the tests and callers that still import it; new code imports '@/lib/mail/catalogue'. */
export { MAIL_TEMPLATES, MAIL_TEMPLATE_IDS, mailTemplate, templatesOfClass, UnknownTemplateError, type MailClass, type MailTemplate } from '@/lib/mail/catalogue'
