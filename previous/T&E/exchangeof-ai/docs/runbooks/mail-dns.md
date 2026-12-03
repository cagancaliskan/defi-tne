# Mail DNS — making Exchange of AI's mail arrive, and prove it came from us

One page, for the operator who connects the mail transport (CONNECT LIST rows 6 and 7; ADR-0017 §3 decision 4; plan
"PART 3", "Mail/chat/pager": "runbook `mail-dns.md` (DKIM, return-path, SPF, DMARC none→quarantine)"). Written in
Round 4 · Part 3 · Stage A (lane L2, 12 Oct 2026); run in stage D, once the founder has the Postmark account (F18) and the
domain's DNS (F14). Nothing here needs a key in a file: the Postmark server token is pasted into Vercel's environment for
the tier (`POSTMARK_SERVER_TOKEN`), never into the repository, a ticket or chat.

## What the records are for

| Record | Where | What it proves | Value comes from |
|---|---|---|---|
| DKIM (TXT) | `<selector>._domainkey.<sending domain>` | The mail was signed by a key only Postmark holds for this domain | Postmark → Sender Signatures / Domains → the domain → DKIM |
| Return-Path (CNAME) | `pm-bounces.<sending domain>` → `pm.mtasv.net` | Bounces come back to Postmark (so they reach our suppression list), and SPF aligns | Postmark → the domain → Return-Path |
| SPF (TXT) | the Return-Path subdomain is covered by Postmark's own SPF through the CNAME | The sending server may send for the domain | nothing to add when the Return-Path CNAME is in place; do NOT add Postmark to the apex SPF |
| DMARC (TXT) | `_dmarc.<sending domain>` | What a receiver does with a mail that fails DKIM and SPF alignment, and where reports go | written by us, below |

The sending domain is the one in `MAIL_FROM_ADDRESS` (for example `mail@exchangeof.ai`, or `mail@staging.exchangeof.ai`
on staging — staging gets its own domain or subdomain and its own Postmark server, so a staging mistake never touches
production's reputation).

## Steps (once per tier)

1. **Add the domain in Postmark** (the tier's server): Sender Signatures → Domains → Add domain → the sending domain.
2. **Publish DKIM**: copy the TXT record Postmark shows (host and value) into the DNS provider exactly as shown.
3. **Publish the Return-Path**: CNAME `pm-bounces` → `pm.mtasv.net`. In Postmark, set it as the domain's custom
   Return-Path.
4. **Verify both in Postmark** (the "Verify" buttons). DNS can take up to an hour; do not move on until both say
   verified.
5. **Publish DMARC at `p=none`** first:
   `v=DMARC1; p=none; rua=mailto:<OPS_ALERT_TO mailbox or a DMARC report mailbox>; adkim=r; aspf=r; pct=100`
6. **Create the two streams** on the server: the transactional stream (Postmark's default `outbound`) and a broadcast
   stream for the weekly prices email (the only commercial mail, lib/mail/catalogue.ts). Put their ids in
   `POSTMARK_STREAM_TRANSACTIONAL` and `POSTMARK_STREAM_BROADCAST`. Turn open and link tracking OFF on both (the
   dispatcher already asks for none: a tracking pixel would be a third-party request in the reader's mail client).
7. **Add the webhook**: Servers → the server → Webhooks → Add → URL
   `https://<tier host>/api/webhooks/postmark`, with HTTP Basic credentials you generate now (two long random strings —
   `openssl rand -hex 24` each) pasted into Vercel as `POSTMARK_WEBHOOK_USER` and `POSTMARK_WEBHOOK_PASSWORD`. Tick
   Bounce, Spam Complaint and Subscription Change on BOTH streams. Postmark does not sign webhooks; the route also
   refuses any caller outside Postmark's published webhook addresses (`POSTMARK_IPS` in
   lib/webhooks/verify/postmark.ts — re-read Postmark's "IPs for firewalls" page now and update the list if it changed).
8. **Switch the tier**: `ADAPTER_MAILER=real`, `MAIL_FROM_ADDRESS`, `MAIL_REPLY_TO`, the token and the stream ids in
   Vercel; `pnpm env:check --tier <tier>` must name nothing missing; redeploy.

## The proof (connect-list rows 6 and 7)

1. On the tier, request a password reset for a mailbox you can read (`e2e/staging/postmark.spec.ts` drives the page).
2. In the mailbox: the link opens the reset page. Open the message source and check
   `Authentication-Results: … dkim=pass … spf=pass … dmarc=pass`.
3. On Admin › Test tools (staging) the outbox row shows the link masked (`/reset/••••••`) and a sent time; the row's
   sealed values are gone (the dispatcher nulls them when it sends — `tests/db/outbox-sealed.test.ts`).
4. Record on connect-list row 6 the Postmark message id (Activity → the message), and on row 7 the
   `Authentication-Results` line; set the date.

## One-click unsubscribe (connect-list row 34; RFC 8058)

Gmail and Yahoo require one-click unsubscribe from a bulk sender, and the weekly prices email is one. Every
commercial mail leaves with `List-Unsubscribe: <https://<host>/api/mail/unsubscribe/<token>>` and
`List-Unsubscribe-Post: List-Unsubscribe=One-Click` (lib/mail/dispatch.ts). The receiver's servers POST exactly
`List-Unsubscribe=One-Click` to that URL and get 200; the row is deleted and `public.prices.unsubscribed` is audited
with `source: one_click` (lib/mail/unsubscribe.ts, `tests/unit/mail/unsubscribe.test.ts`). A person who follows the
header link by hand is sent on to the page with the button. Nothing to set up in Postmark: the headers travel in the
message (`Headers` in the Postmark request — adapters/real/mailer.ts). The proof on the tier: in a mailbox that shows
the button (Gmail: "Unsubscribe" beside the sender), press it; the subscriber row is gone and the audit row says
`one_click`.

## DMARC: none → quarantine

Leave `p=none` for at least two weeks of real sending and read the aggregate reports (`rua`). When every source that
sends as the domain is Postmark (or another sender you have also aligned), change to
`v=DMARC1; p=quarantine; pct=100; rua=mailto:…; adkim=r; aspf=r`. Later, after another clean month, `p=reject` is the
founder's call, not this runbook's.

## When something goes wrong

- **Mail stops arriving**: `ops.outbox_message` rows with `last_error` and growing `attempts` (the dispatcher backs off
  and gives up at the eighth attempt with a Sev-3 `mail.dead_letter` page). `adapter_switch_refused` or
  `adapter_not_built` means the tier's switch or transport, not the mail; check `pnpm env:check --tier <tier>`.
- **A person never gets mail**: their address may be on `ops.mail_suppression` (by sha256 of the lower-cased address;
  a hard bounce, a spam complaint, or an unsubscribe from a stream). Postmark's suppression is the source of truth:
  reactivate it in Postmark (Message Streams → Suppressions); its Subscription Change webhook lifts ours after a re-fetch.
- **A token leaked into a mail log**: it cannot come from the outbox (the row holds the masked body and an envelope
  until sent). Treat it as Sev-1 under the incident runbook and rotate `POSTMARK_SERVER_TOKEN`.
- **Turkish recipients do not receive the weekly prices email**: by design until the İYS registration exists
  (connect-list row 8): the dispatcher holds commercial mail to a Turkish-locale message or a `.tr` address
  (`held_reason = 'iys_pending'`).
