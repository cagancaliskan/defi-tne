/* Spec Appendix B, transcribed: the golden vectors every indicator body is pinned to at 10 dp,
   ROUND_HALF_EVEN. The source is tests/golden/indicators/reference.py (Python `decimal`,
   precision 40), whose printed output these rows copy; `null` is Appendix B's "·".

   Shared by the node:test golden (indicators.test.ts, for `pnpm test:golden` once P0 lists it)
   and its vitest mirror (tests/unit/charts/indicators-golden.test.ts, which runs today). Not a
   *.test.ts file, so neither runner collects it on its own. */

export const X = ['10', '11', '12', '13', '12', '11', '12', '14', '15', '14'] as const

type Row = readonly (string | null)[]

export const SMA3: Row = [null, null, '11.0000000000', '12.0000000000', '12.3333333333', '12.0000000000', '11.6666666667', '12.3333333333', '13.6666666667', '14.3333333333']
export const EMA3: Row = [null, null, '11.0000000000', '12.0000000000', '12.0000000000', '11.5000000000', '11.7500000000', '12.8750000000', '13.9375000000', '13.9687500000']
export const BB3_UPPER: Row = [null, null, '12.6329931619', '13.6329931619', '13.2761423749', '13.6329931619', '12.6094757082', '14.8277715912', '16.1611049245', '15.2761423749']
export const BB3_MID: Row = SMA3
export const BB3_LOWER: Row = [null, null, '9.3670068381', '10.3670068381', '11.3905242918', '10.3670068381', '10.7238576251', '9.8388950755', '11.1722284088', '13.3905242918']
export const RSI3: Row = [null, null, null, '100.0000000000', '66.6666666667', '44.4444444444', '62.9629629630', '81.4814814815', '86.5319865320', '61.4097968937']
export const MACD242_LINE: Row = [null, null, null, '1.0000000000', '0.4666666667', '-0.0311111111', '0.1442962963', '0.6742320988', '0.8670906996', '0.4077715665']
export const MACD242_SIGNAL: Row = [null, null, null, null, '0.7333333333', '0.2237037037', '0.1707654321', '0.5064098765', '0.7468637586', '0.5208022972']
export const MACD242_HIST: Row = [null, null, null, null, '-0.2666666667', '-0.2548148148', '-0.0264691358', '0.1678222222', '0.1202269410', '-0.1130307307']
export const ROC2: Row = [null, null, '20.0000000000', '18.1818181818', '0.0000000000', '-15.3846153846', '0.0000000000', '27.2727272727', '25.0000000000', '0.0000000000']

/* One worked example transcribed from StockCharts ChartSchool: Wilder's 14-day RSI on the
   33-close table of the RSI article's spreadsheet (cs-rsi.xls), as published at
   https://chartschool.stockcharts.com/table-of-contents/technical-indicators-and-overlays/technical-indicators/relative-strength-index-rsi
   The published RSI column is printed at 2 dp; the first value sits at the 15th close. The
   Python reference reproduces all nineteen at 2 dp. ChartSchool's SMA/EMA, Bollinger, MACD and
   ROC spreadsheets were not transcribed in lane C (no network from the build; their tables are
   images) — Appendix B's hand vectors pin those bodies. */
export const CHARTSCHOOL_RSI14_CLOSES = [
  '44.3389', '44.0902', '44.1497', '43.6124', '44.3278', '44.8264', '45.0955', '45.4245', '45.8433', '46.0826', '45.8931',
  '46.0328', '45.6140', '46.2820', '46.2820', '46.0028', '46.0328', '46.4116', '46.2222', '45.6439', '46.2122', '46.2521',
  '45.7137', '46.4515', '45.7835', '45.3548', '44.0288', '44.1783', '44.2181', '44.5672', '43.4205', '42.6628', '43.1314',
] as const
export const CHARTSCHOOL_RSI14 = [
  '70.53', '66.32', '66.55', '69.41', '66.36', '57.97', '62.93', '63.26', '56.06', '62.38', '54.71', '50.42', '39.99', '41.46',
  '41.87', '45.46', '37.30', '33.08', '37.77',
] as const

/* C-M3 (lane C): the seven more, from the same reference.py (its second block), on the same X; Y
   is a second series for the correlation. `wma3` … `dd` in the script's printout. A drawdown of
   exactly 0 prints `0E-10` in Python; it is 0.0000000000 at 10 dp. */
export const Y = ['20', '19', '21', '22', '20', '18', '19', '23', '24', '22'] as const
export const WMA3: Row = [null, null, '11.3333333333', '12.3333333333', '12.3333333333', '11.6666666667', '11.6666666667', '12.8333333333', '14.1666666667', '14.3333333333']
export const DC3_UPPER: Row = [null, null, '12.0000000000', '13.0000000000', '13.0000000000', '13.0000000000', '12.0000000000', '14.0000000000', '15.0000000000', '15.0000000000']
export const DC3_MID: Row = [null, null, '11.0000000000', '12.0000000000', '12.5000000000', '12.0000000000', '11.5000000000', '12.5000000000', '13.5000000000', '14.5000000000']
export const DC3_LOWER: Row = [null, null, '10.0000000000', '11.0000000000', '12.0000000000', '11.0000000000', '11.0000000000', '11.0000000000', '12.0000000000', '14.0000000000']
export const SD3: Row = [null, null, '0.8164965809', '0.8164965809', '0.4714045208', '0.8164965809', '0.4714045208', '1.2472191289', '1.2472191289', '0.4714045208']
export const HV3: Row = [null, null, null, '0.6813503820', '7.7393041383', '7.7100933986', '8.0670213663', '10.4668594829', '4.1081214561', '9.5792039807']
export const LR4_UPPER: Row = [null, null, null, '13.0000000000', '13.6954451150', '12.4954451150', '12.4954451150', '14.8165750888', '15.5472135955', '16.3165750888']
export const LR4_MID: Row = [null, null, null, '13.0000000000', '12.6000000000', '11.4000000000', '11.4000000000', '13.3000000000', '15.1000000000', '14.8000000000']
export const LR4_LOWER: Row = [null, null, null, '13.0000000000', '11.5045548850', '10.3045548850', '10.3045548850', '11.7834249112', '14.6527864045', '13.2834249112']
export const CORR4: Row = [null, null, null, '0.8000000000', '0.9486832981', '0.9561828875', '0.9561828875', '0.9810229432', '0.9922778767', '0.9810229432']
export const DD: Row = ['0.0000000000', '0.0000000000', '0.0000000000', '0.0000000000', '-7.6923076923', '-15.3846153846', '-7.6923076923', '0.0000000000', '0.0000000000', '-6.6666666667']
