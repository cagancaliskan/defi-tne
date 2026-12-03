/* content/third-party.ts — the software the price charts are drawn with, and the notices its
   licence asks us to show (charts spec §1.6; Apache-2.0 §4(d); /method#software prints them).

   WHY HERE AND NOT IN messages/**. A notice is legal text: it stays in its authors' English in
   both locales, under a translated heading, and it holds digits (a year, a version), which the
   copy gate refuses in a message (ADR-19). Every string below is copied VERBATIM from the
   installed package — never retyped from memory, never "improved" — and
   tests/unit/charts/third-party.test.ts reads each one back out of node_modules, so an upgrade
   that changes a notice fails until this file follows it.

   WHAT EACH PACKAGE SHIPS (read 25 Sep 2026, the exact pins in package.json):
     · lightweight-charts 5.2.1 ships a LICENSE and NO NOTICE file, although its README asks
       for "the attribution notice from the NOTICE file". So its notice here is what the
       package itself says: the copyright line of its LICENSE, and the README's own note on the
       parts of tslib it incorporates. The product's name is its README's title; the README
       also says the licence "requires specifying TradingView as the product creator", and
       asks for a link to https://www.tradingview.com/ on a page available to users — the link
       /method#software draws, because the in-chart logo that would carry it is off (its link
       sends our host and path to a third party; §1.6, §7.1).
     · @tradingview/lwc-plugin-hlc-area-series 1.0.0 ships a LICENSE and a NOTICE; the notice
       here is that NOTICE, line for line.
   Both LICENSE texts, and the plugin's NOTICE, are also served byte for byte from
   public/licenses/** (tests/perimeter/charts-licence-files.test.ts). */

export type SoftwareNotice = {
  /** The npm package, exactly as package.json pins it. */
  package: string
  version: string
  /** The SPDX identifier from the package's own package.json. */
  licence: 'Apache-2.0'
  /** The product's name as its authors write it. */
  product: string
  /** The product creator the licence asks us to name, and the link it asks for. */
  creator: { name: string; href: 'https://www.tradingview.com/' }
  /** The attribution notice, one entry per line, verbatim. */
  notice: readonly string[]
  /** Where each line was copied from, inside node_modules/<package>/ — the unit test reads
   *  these files back. */
  source: readonly ('LICENSE' | 'NOTICE' | 'README.md')[]
}

const TRADINGVIEW = { name: 'TradingView', href: 'https://www.tradingview.com/' } as const

export const SOFTWARE_NOTICES: readonly SoftwareNotice[] = [
  {
    package: 'lightweight-charts',
    version: '5.2.1',
    licence: 'Apache-2.0',
    product: 'Lightweight Charts™',
    creator: TRADINGVIEW,
    notice: [
      'Copyright 2023 TradingView, Inc.',
      'This software incorporates several parts of tslib (https://github.com/Microsoft/tslib, (c) Microsoft Corporation) that are covered by BSD Zero Clause License.',
    ],
    source: ['LICENSE', 'README.md'],
  },
  {
    package: '@tradingview/lwc-plugin-hlc-area-series',
    version: '1.0.0',
    licence: 'Apache-2.0',
    product: 'TradingView Lightweight Charts™ — HLC area series plugin',
    creator: TRADINGVIEW,
    notice: ['TradingView Lightweight Charts™ — HLC area series plugin', 'Copyright (c) 2026 TradingView, Inc. https://www.tradingview.com/'],
    source: ['NOTICE'],
  },
]
