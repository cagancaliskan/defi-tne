/* [LIGHT|DARK], not a rounded toggle. It reads as a terminal setting, which is the
   register; a pill switch reads as a product. site-plan-v2 §2 keeps this deliberately.

   NOT a client component, and nothing in this repo is. See scripts/strip-runtime.mjs:
   React runs at build time only and the hydration bundle is removed, which is what buys
   the 60 KB budget and the nonce-free strict CSP. The behaviour lives in public/site.js —
   a same-origin file, ~1 KB, that binds by data attribute.

   Three theme states, not two: no data-theme attribute means "follow the system", and
   only an explicit choice stamps one. aria-pressed is set by site.js on load; the
   server-rendered default is "neither pressed", which is honest for the system state. */
export function ThemeSwitch() {
  return (
    <div
      role="group"
      aria-label="Colour theme"
      data-theme-switch
      className="r flex overflow-hidden border border-[var(--color-line)] font-[family-name:var(--font-data)] text-[11px] leading-none"
     
    >
      {(['light', 'dark'] as const).map((t) => (
        <button
          key={t}
          type="button"
          data-theme-set={t}
          aria-pressed="false"
          className="cursor-pointer border-0 px-[9px] py-[7px] tracking-[0.06em] text-[var(--color-mut)] aria-pressed:bg-[var(--color-accent)] aria-pressed:text-[var(--color-bg)]"
        >
          {t.toUpperCase()}
        </button>
      ))}
    </div>
  )
}
