/* BUILD.md §9.2 §6. One field, no JS required.

   Progressive enhancement: this is a plain POST that works with JavaScript disabled.
   §14 forbids a CAPTCHA outright — Turnstile and reCAPTCHA are third-party scripts and
   data transfers, which would break the zero-third-party rule and the /security claims in
   the same stroke. The spam controls are a honeypot and a submit-timing check, both of
   which cost nothing and leak nothing.

   The fine print is a public service promise. doc 07 §2.3's canonical close is FIVE terms,
   not four — BUILD.md §9.2 drops "no exclusivity", which is restored here. */
export function AskForm() {
  return (
    <div
      className="brackets border border-[var(--color-line)] bg-[var(--color-sunk)] px-[clamp(20px,4vw,56px)] py-[clamp(28px,5vw,60px)]"
     
    >
      <p className="display m-0 !text-[clamp(28px,5vw,64px)]">Read my AI bill.</p>
      <p className="mt-[clamp(16px,2.4vw,28px)] max-w-[58ch] text-[clamp(15px,1.5vw,18px)] leading-[1.6] text-[var(--color-mut)]">
        Read-only access to your billing, scoped to cost and usage, revocable in one click.
        Thirty days. You get the four numbers in writing. No obligation, no exclusivity,
        mutual NDA if you want one.
      </p>

      <form action="/api/ask" method="post" className="mt-[clamp(20px,3vw,36px)] flex flex-wrap gap-2.5" data-ask>
        <label htmlFor="ask-email" className="visually-hidden">
          Work email
        </label>
        <input
          id="ask-email"
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder="work email"
          className="r min-w-0 flex-1 basis-[280px] border border-[var(--color-line)] bg-[var(--color-bg)] px-4 py-[14px] font-[family-name:var(--font-data)] text-[15px] leading-[1.4] text-[var(--color-fg)]"
        />
        {/* Honeypot. Hidden from people, offered to bots. Never remove without replacing. */}
        <div className="visually-hidden" aria-hidden="true">
          <label htmlFor="ask-company">Company (leave blank)</label>
          <input id="ask-company" type="text" name="company" tabIndex={-1} autoComplete="off" />
        </div>
        <input type="hidden" name="t" defaultValue="0" data-ask-time />
        <input type="hidden" name="path" defaultValue="/" data-ask-path />
        <button
          type="submit"
          className="r cursor-pointer border-0 bg-[var(--color-accent)] px-7 py-[14px] font-[family-name:var(--font-data)] text-[13px] font-medium uppercase leading-[1.4] tracking-[0.12em] text-[var(--color-bg)]"
        >
          Send
        </button>
      </form>

      {/* ⚠ This is a promise with a person behind it, not marketing. BUILD.md §9.2: either
          it is honoured or it is deleted. It is not softened. */}
      <p className="mt-[14px] text-[13px] text-[var(--color-mut)]" data-ask-msg>
        We reply by hand, usually the same day.
      </p>
      <noscript>
        <p className="mt-2 text-[13px] text-[var(--color-mut)]">
          If this form does not reach us, write to{' '}
          <a href="mailto:hello@exchangeof.ai">hello@exchangeof.ai</a>.
        </p>
      </noscript>
    </div>
  )
}
