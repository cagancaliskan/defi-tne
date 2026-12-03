/* The one non-static thing in this build.

   §3 requires every content route to be static and servable from anywhere; §14 requires a
   real endpoint that stores the submission rather than handing off to mailto:. Both hold,
   because this lives OUTSIDE Next entirely — a Cloudflare Pages Function. The site is a
   directory of files; this is one function beside it. Swap the host and you rewrite this
   file, not the site.

   Why the prototype's mailto: was not good enough (audit defect I): it stored nothing, and
   it fails silently for anyone on webmail without a registered handler, which is most
   people on a work laptop. "We reply by hand, usually the same day" is a public promise
   with nothing behind it unless something records the request.

   NO CAPTCHA, deliberately and permanently. Turnstile and reCAPTCHA are third-party
   scripts and third-party data transfers; adding one would break the zero-third-party rule
   and contradict /security in the same stroke. The controls are a honeypot and a
   submit-timing check, and they cost the visitor nothing. */

type Env = {
  ASKS?: KVNamespace
  RESEND_API_KEY?: string
  NOTIFY_TO?: string
}

const HTML = (title: string, body: string, status: number) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
  :root{color-scheme:light dark}
  body{font:400 16px/1.65 ui-monospace,monospace;max-width:52ch;margin:12vh auto;padding:0 24px}
  a{color:#1B4D6B}
</style>
<h1 style="font:400 21px/1.4 Georgia,serif">${title}</h1>
<p>${body}</p>
<p><a href="/">← exchangeof.ai</a></p>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const form = await request.formData()
  const email = String(form.get('email') ?? '').trim()
  const honeypot = String(form.get('company') ?? '')
  const elapsed = Number(form.get('t') ?? 0)

  // Honeypot: a field hidden from people and offered to bots. Answer 200 so a bot learns
  // nothing from the response, and record nothing.
  if (honeypot) return HTML('Thank you', 'We have your address.', 200)

  // Submit timing. A person cannot read the offer and type an address in under a second
  // and a half. 0 means the enhancement script never ran, which is fine and allowed —
  // the form must work without it.
  if (elapsed > 0 && elapsed < 1500) {
    return HTML('That was quick', 'Please try again.', 400)
  }

  // Error copy says what went wrong and how to fix it, never "Invalid input".
  if (!email.includes('@')) {
    return HTML('That address is missing an @', 'Go back and try again.', 400)
  }
  if (email.length > 254 || /[\r\n]/.test(email)) {
    return HTML('That address does not look complete', 'Go back and try again.', 400)
  }

  const record = {
    email,
    ts: new Date().toISOString(),
    path: String(form.get('path') ?? '/'),
    // Referrer only. NO UTM parameters are read and no cookie is set — §14, and it is the
    // same promise /security makes about everything else.
    referrer: request.headers.get('referer') ?? '',
  }

  if (env.ASKS) {
    await env.ASKS.put(`ask:${record.ts}:${email}`, JSON.stringify(record))
  }

  if (env.RESEND_API_KEY && env.NOTIFY_TO) {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'site@exchangeof.ai',
        to: env.NOTIFY_TO,
        subject: `Read my AI bill — ${email}`,
        text: Object.entries(record).map(([k, v]) => `${k}: ${v}`).join('\n'),
      }),
    })
  }

  return HTML(
    'Thank you',
    'We reply by hand, usually the same day. If you do not hear from us, write to ' +
      '<a href="mailto:hello@exchangeof.ai">hello@exchangeof.ai</a>.',
    200,
  )
}
