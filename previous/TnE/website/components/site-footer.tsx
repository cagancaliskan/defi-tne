import Link from 'next/link'

/* BUILD.md §9.3, plus one line BUILD.md omits.

   NO COMPANY NAME. None is incorporated, and a registry lookup takes nine seconds. The
   footer carries people and a city — which is a stronger position than a company-shaped
   string, not a weaker one.

   The perimeter line is three denials, all currently true, all independently checkable.
   It answers three of the ten standard objections before they are asked. When one of the
   three stops being true, change the line — and that day is a good day.

   The credits-and-keys line is doc 17 §8.4 commitment 1, which requires it "on the site,
   permanently". BUILD.md carries it only as a fragment inside a /legal bullet; the corpus
   asks for a standing line, so it stands here. */
export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--color-line)] pt-8 pb-[46px] font-[family-name:var(--font-data)] text-[12.5px] leading-[1.7] text-[var(--color-mut)]">
      <div className="mx-auto max-w-[var(--measure)] px-6">
        <div className="flex flex-wrap justify-between gap-[18px]">
          <span>Istanbul</span>
          <span>Çağan Çalışkan · Mehmet Buğra Alageyik</span>
          <span>
            <a href="mailto:hello@exchangeof.ai">hello@exchangeof.ai</a>
          </span>
        </div>

        <div className="mt-5 flex flex-wrap gap-5">
          <Link href="/method">Method</Link>
          <Link href="/security">Security</Link>
          <Link href="/legal">Legal</Link>
          <Link href="/notes">Notes</Link>
        </div>

        <p className="mt-6 max-w-[var(--text-measure)]">
          Exchange of AI does not operate a trading venue, does not publish an index, and
          holds no client funds and no credentials with write access.
        </p>
        <p className="mt-3 max-w-[var(--text-measure)]">
          We do not buy, sell, broker or hold provider credits or API keys, and we never
          will under this business model.
        </p>
      </div>
    </footer>
  )
}
