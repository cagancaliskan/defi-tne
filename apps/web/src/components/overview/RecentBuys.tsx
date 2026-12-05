/**
 * "Recent buys" under the index board of the Overview's hero (docs/DESIGN.md §4.1): the buyer side of the
 * market, from the CapacityExchange Trade events the hero already reads. The newest primary fills, each with
 * its series, lots, the price it traded at, the buyer (a name only where it is known for certain, else the
 * short address) and its transaction on the explorer. A paper plate, set apart from the night board: the
 * board shows index values, this plate shows what buyers paid. Buyers are never placed on the map (a
 * buyer has no location on chain).
 */
import { explorerUrl } from '@tne/sdk';
import { activityDisclosure } from '../../lib/disclosure.js';
import { countText, lotsText, priceText } from '../../lib/format.js';
import { shortAddressText, type RecentBuy } from '../../lib/overview.js';
import { cx, INSET, PANEL } from '../atlas/classes.js';
import { LinkArrow } from '../atlas/icons.js';
import { nameOf } from '../atlas/SeriesLabel.js';
import { StatusDot } from '../atlas/StatusDot.js';
import { NBSP } from '../atlas/tokens.js';
import { ErrorState } from '../States.js';

/** The plate's fixed sizes on the desktop map, where its room is kept before the trades arrive (px). */
export const RECENT_BUYS = { gap: 24, header: 50, row: 44, rows: 3 } as const;

/** The height the desktop map keeps under the board for the plate: the gap (clear of the board's 17 px corner ticks), the header, three rows and the borders. */
export const RECENT_BUYS_RESERVE = RECENT_BUYS.gap + RECENT_BUYS.header + RECENT_BUYS.row * RECENT_BUYS.rows + 2;

/** The series as the plate names it: "Pulsar Flare · EU West", else "Series #12". */
export function buySeriesText(b: Pick<RecentBuy, 'ticker' | 'seriesId'>): string {
  return (b.ticker ? nameOf(b.ticker)?.short : undefined) ?? `Series #${b.seriesId}`;
}

/** The buyer as the plate names it: the known name, else "0x1234…abcd". */
export const buyerText = (b: Pick<RecentBuy, 'name' | 'buyer'>): string => b.name ?? shortAddressText(b.buyer);

/** What a screen reader hears for one buy (the row's text in one sentence). */
export function buyText(b: RecentBuy): string {
  return `${lotsText(b.lots)} of ${buySeriesText(b)} bought by ${buyerText(b)}${b.demo ? ' (demo account)' : ''} at ${priceText(b.price)} per million dTok, block ${countText(b.blockNumber)}`;
}

export interface RecentBuysProps {
  readonly chainId: number;
  readonly explorer?: string | null | undefined;
  /** The buys once the trades are read (newest first); undefined while they are read. */
  readonly buys: readonly RecentBuy[] | undefined;
  readonly error?: unknown;
  readonly onRetry?: (() => void) | undefined;
  readonly className?: string | undefined;
}

export function RecentBuys({ chainId, explorer, buys, error, onRetry, className }: RecentBuysProps) {
  const disclosure = activityDisclosure(chainId);
  return (
    <section aria-labelledby="hero-recent-buys" className={cx(PANEL, 'relative text-fg', className)}>
      {/* a fixed height on the map (its room is kept before the trades arrive); on phones it grows with its words */}
      <header className="border-b border-rule px-4 pt-2.5 pb-2 md:h-[50px] md:pb-0">
        <div className="flex items-center justify-between gap-3">
          <h2 id="hero-recent-buys" className="type-label whitespace-nowrap text-fg">
            Recent buys
          </h2>
          {disclosure ? <StatusDot tone="muted" hollow title={disclosure} label={<span className="type-label text-fg-3">Demo activity</span>} className="shrink-0" /> : null}
        </div>
        <p className="mt-1 max-w-none text-caption leading-tight text-fg-3 md:truncate">{`Primary sales at the price paid${NBSP}·${NBSP}tUSDC`}</p>
      </header>
      <Body chainId={chainId} explorer={explorer} buys={buys} error={error} onRetry={onRetry} />
    </section>
  );
}

function Body({ chainId, explorer, buys, error, onRetry }: Omit<RecentBuysProps, 'className'>) {
  if (error && !buys) {
    return (
      <div className="p-3">
        <ErrorState label="Could not read the trades" error={error} {...(onRetry ? { onRetry } : {})} />
      </div>
    );
  }
  if (!buys) return <p className="px-4 py-3 text-caption text-fg-3">{`Reading chain ${chainId}…`}</p>;
  if (buys.length === 0) {
    return (
      <div className={cx(INSET, 'm-3 px-4 py-3')}>
        <p className="type-label text-fg-3">No buys yet</p>
        <p className="mt-1 max-w-none text-caption text-fg-2">A buy shows here once someone fills a provider&apos;s listed lots on a series page.</p>
      </div>
    );
  }
  return (
    <ol aria-label="Recent buys, newest first">
      {buys.map((b, i) => (
        <Row key={b.key} b={b} last={i === buys.length - 1} url={explorerUrl(chainId, 'tx', b.tx, explorer)} />
      ))}
    </ol>
  );
}

function Row({ b, last, url }: { readonly b: RecentBuy; readonly last: boolean; readonly url: string | null }) {
  const series = buySeriesText(b);
  const buyer = buyerText(b);
  return (
    <li className={cx('grid grid-cols-[minmax(0,1fr)_auto] content-center gap-x-3 gap-y-0.5 px-4 md:h-[44px] max-md:py-2', !last && 'border-b border-rule')}>
      <span className="sr-only">{buyText(b)}</span>
      <span aria-hidden="true" className="truncate text-ui font-semibold leading-5 text-fg" title={b.ticker ? `${series}\nContract code ${b.ticker}` : series}>
        {series}
      </span>
      <span aria-hidden="true" className="text-right text-ui leading-5 whitespace-nowrap text-fg tabular-nums">
        {priceText(b.price)}
        <span className="text-caption text-fg-3">{`${NBSP}/M${NBSP}dTok`}</span>
      </span>
      {/* one line on the map (the plate's room is fixed there), wrapping on phones; the dot stays with the lots */}
      <span aria-hidden="true" className="flex min-w-0 items-center gap-x-2 text-caption leading-4 text-fg-2 max-md:flex-wrap">
        <span className="whitespace-nowrap">
          {lotsText(b.lots)}
          <span className="text-fg-3">{`${NBSP}·`}</span>
        </span>
        <span className={cx('min-w-0 md:truncate', !b.name && 'font-mono')} title={b.name ? `${b.name}\n${b.buyer}` : b.buyer}>
          {buyer}
        </span>
        {b.demo ? <StatusDot tone="muted" hollow label={<span className="type-label text-fg-3">Demo</span>} className="shrink-0" /> : null}
      </span>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          aria-label={`Transaction of the buy in block ${countText(b.blockNumber)}, on the explorer`}
          className="justify-self-end text-caption leading-4 whitespace-nowrap text-fg-2 underline decoration-rule-2 underline-offset-4 hover:text-fg max-md:inline-flex max-md:min-h-11 max-md:items-center"
        >
          <LinkArrow external>Tx</LinkArrow>
        </a>
      ) : (
        <span aria-hidden="true" className="justify-self-end text-caption leading-4 whitespace-nowrap text-fg-3 tabular-nums">
          {`block${NBSP}${countText(b.blockNumber)}`}
        </span>
      )}
    </li>
  );
}
