# The form endpoint

One function. Everything else in this repository is a static file.

`api/ask.ts` is written for **Cloudflare Pages Functions**, which picks up this directory
automatically — no configuration, no build step, and nothing in the Next build depends on
it. The site deploys and serves correctly whether or not this function exists; the form
degrades to a plain POST that 404s, and the `<noscript>` block on the page names a mailbox.

## Environment

| Variable | Purpose | Required |
|---|---|---|
| `ASKS` | KV namespace binding. Stores `{email, ts, path, referrer}`. | no — without it the submission is emailed but not stored |
| `RESEND_API_KEY` | Transactional email. **Whichever service is used here becomes this site's one real sub-processor and must be named on /security.** | no |
| `NOTIFY_TO` | Where the notification goes. | no |

## On another host

- **Vercel** — move the handler to `api/ask.ts`, read `req.body` instead of `formData()`,
  and return the same HTML responses. `vercel.json` is already emitted by the build.
- **Anything else** — it is forty lines and has no framework dependency.

## What must not be added

No CAPTCHA. Turnstile and reCAPTCHA are third-party scripts and third-party data
transfers; adding one breaks the zero-third-party rule this site asserts in CI and
contradicts `/security` in the same stroke. The honeypot and the timing check are the
controls, and they cost the visitor nothing.
