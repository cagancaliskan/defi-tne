/* The price-scale tag in candle and bar mode, and on the % and Indexed scales: NEUTRAL (spec C5,
   §5.2). A candle series' own tag is painted in the last bar's up or down colour, which would
   make a level look like a direction; the index line's own tag is amber, which on % or Indexed
   would put the published-value colour on a derived number. So those series set
   `lastValueVisible: false` and this primitive draws the last value on the scale in
   `--foreground` with `--background` text — a level, not a direction and not provenance. */
import type { ISeriesApi, ISeriesPrimitive, ISeriesPrimitiveAxisView, SeriesAttachedParameter, SeriesType, Time } from 'lightweight-charts'

export class PriceTag implements ISeriesPrimitive<Time> {
  private series: ISeriesApi<SeriesType> | null = null
  private coordinate = -1
  private label = ''
  private readonly view: ISeriesPrimitiveAxisView

  constructor(
    private price: number | null,
    private fore: string,
    private back: string,
    private shown: boolean,
  ) {
    this.view = {
      coordinate: () => this.coordinate,
      text: () => this.label,
      textColor: () => this.back,
      backColor: () => this.fore,
      visible: () => this.shown && this.price !== null && this.coordinate >= 0,
      tickVisible: () => true,
    }
  }

  update(price: number | null, fore: string, back: string, shown: boolean): void {
    this.price = price
    this.fore = fore
    this.back = back
    this.shown = shown
  }

  attached(param: SeriesAttachedParameter<Time>): void {
    this.series = param.series
  }

  detached(): void {
    this.series = null
  }

  updateAllViews(): void {
    const s = this.series
    if (!s || this.price === null) {
      this.coordinate = -1
      return
    }
    this.coordinate = s.priceToCoordinate(this.price) ?? -1
    this.label = s.priceFormatter().format(this.price)
  }

  priceAxisViews(): readonly ISeriesPrimitiveAxisView[] {
    return [this.view]
  }
}
