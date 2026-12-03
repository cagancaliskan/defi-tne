#!/usr/bin/env python3
"""extract_base_v1.py — reconstructs base_v1.csv (the 26 August 2026 base model, values only)
from the rows the 7 September overlay embedded. model.py, the base generator, is not in the project.

    python3 extract_base_v1.py ORIGINAL.csv        # ORIGINAL = `git show ad1a5e8:financial-model-v2.csv`

What is exact, what is derived, what is reconstructed — see the header row written into base_v1.csv.
"""
import csv, sys

N = 48; T = range(N)
SHIFT = 6                         # the 7 Sep overlay shifted the base Clear curve M19 → M25
MEMBER_UNIT_MONTHS = 18           # M19, the first venue month, defines the per-member monthly fee


def sheet(rows, name):
    out, on = {}, False
    for r in rows:
        if r and r[0].startswith('§ '):
            on = (r[0] == f'§ {name}'); continue
        if on and r and len(r) > 40:
            try: out[r[0]] = [float(x) for x in r[1:N + 1]]
            except ValueError: pass
    return out


def main(path):
    rows = list(csv.reader(open(path)))
    A, B = sheet(rows, 'Overlay_A'), sheet(rows, 'Overlay_B')
    desk = A['Desk headcount (Base_v1)']; l0p = A['Layer 0 platform SaaS']; bps = A['Layer 0 bps on SUM']
    l1 = A['Layer 1 desk success fees']; l3 = A['Layer 3 index (unchanged)']; support = A['Customer support share (COR)']
    rev = A['Total revenue, Base_v1']; ebitda = A['EBITDA, Base_v1']; cap = A['Capital raised in month (Base_v1)']
    ucash = A['Unrestricted cash, Base_v1']

    # Base opex = v2 opex − the two v2 additions. Must agree between the scenarios.
    opex = [A['TOTAL OPERATING EXPENSE v2'][t] - A['Provider fee share (cost, opex)'][t] - A['Counsel templates, one-off (opex)'][t] for t in T]
    opexB = [B['TOTAL OPERATING EXPENSE v2'][t] - B['Provider fee share (cost, opex)'][t] - B['Counsel templates, one-off (opex)'][t] for t in T]
    assert max(abs(a - b) for a, b in zip(opex, opexB)) < 0.01, 'base opex differs between overlays'

    # Venue rows: un-shift. Exact for base M19–M42.
    def unshift(key):
        row = A[key]; return [row[t + SHIFT] if t + SHIFT < N else 0.0 for t in T]
    notional = unshift('Phase 2 cleared notional (shifted)'); take = unshift('Phase 2 take on cleared notional (shifted)')
    memb = unshift('Phase 2 membership and KYB fees (shifted)'); pay = unshift('Phase 2 payment processing on notional (shifted, COR)')
    prov = unshift('Phase 2 delivery-guarantee provision (shifted, COR)')
    for t in range(18, 42):   # base revenue identity
        assert abs(rev[t] - (l0p[t] + bps[t] + l1[t] + l3[t] + take[t] + memb[t])) <= 1.5, t + 1

    # Other COR = the v2 residual (identical in A and B). The base charged 1.1% payment processing on
    # subscription AND index revenue; the 7 Sep overlay's subscription row left index revenue out.
    other = [A['TOTAL COST OF REVENUE v2'][t] - A['Payment processing on transfer price (COR)'][t] - A['KYB cost (COR)'][t]
             - A['Phase 2 payment processing on notional (shifted, COR)'][t] - A['Phase 2 delivery-guarantee provision (shifted, COR)'][t]
             - support[t] - A['Payment processing on subscription revenue (COR)'][t] for t in T]
    subpay = [(l0p[t] + bps[t] + l1[t] + l3[t]) * 0.011 for t in T]
    cor_total = [rev[t] - ebitda[t] - opex[t] for t in T]
    for t in range(0, 42):
        assert abs(cor_total[t] - support[t] - subpay[t] - pay[t] - prov[t] - other[t]) <= 2.5, (t + 1)

    # M43–M48: venue COR is exact from the identity; notional follows from the 1.6% payment rate and the
    # provision rate held at its M42 level (that choice reproduces the notional's +13%/month trend and the
    # take rate's glide to 8.2% at M48); membership continues the observed member-count steps; take is the residual.
    unit = memb[MEMBER_UNIT_MONTHS]
    prov_rate = prov[41] / notional[41]
    members_ext = [45.5, 49, 52.5, 56.5, 60.5, 64.5]
    for i, t in enumerate(range(42, 48)):
        venue_cor = cor_total[t] - support[t] - subpay[t] - other[t]
        notional[t] = venue_cor / (0.016 + prov_rate)
        pay[t] = 0.016 * notional[t]; prov[t] = prov_rate * notional[t]
        memb[t] = members_ext[i] * unit
        take[t] = rev[t] - (l0p[t] + bps[t] + l1[t] + l3[t]) - memb[t]
    print('M43–48 implied take rate:', [round(take[t] / notional[t], 4) for t in range(42, 48)])

    r2 = lambda v: [round(x, 4) for x in v]
    hdr = ['Line'] + [f'M{t + 1}' for t in T]
    out = [[('base_v1.csv — the 26 August 2026 base model, values only, reconstructed 14 Sep 2026 by extract_base_v1.py from the rows '
             'the 7 Sep overlay embedded (model.py is not in the project). Exact: every row without a tag. [DERIVED]: by subtraction '
             'from exact rows. [M43–M48 RECONSTRUCTED]: venue COR exact, notional from the payment and provision rates, membership from '
             'the observed member-count steps, take as the residual — no overlay reads these six columns while the DGT GA input is ≥ M25.')],
           hdr, ['Model month t'] + [t + 1 for t in T],
           ['Calendar month'] + [f'{2026 + (t + 8) // 12}-{(t + 8) % 12 + 1:02d}' for t in T],
           ['Desk headcount'] + desk,
           ['Layer 0 platform SaaS'] + l0p, ['Layer 0 bps on SUM'] + bps, ['Layer 1 desk success fees'] + l1, ['Layer 3 index'] + l3,
           ['Clear cleared notional  [M43–M48 RECONSTRUCTED]'] + r2(notional),
           ['Clear take on cleared notional  [M43–M48 RECONSTRUCTED]'] + r2(take),
           ['Clear membership and KYB fees  [M43–M48 RECONSTRUCTED]'] + r2(memb),
           ['Clear payment processing on notional (COR)  [M43–M48 RECONSTRUCTED]'] + r2(pay),
           ['Clear delivery-guarantee provision (COR)  [M43–M48 RECONSTRUCTED]'] + r2(prov),
           ['Customer support share (COR)'] + support,
           ['Other cost of revenue (COR)  [DERIVED]'] + r2(other),
           ['Total operating expense  [DERIVED]'] + r2(opex),
           ['Total revenue'] + rev, ['EBITDA'] + ebitda, ['Capital raised in month'] + cap, ['Unrestricted cash'] + ucash]
    csv.writer(open('base_v1.csv', 'w')).writerows(out)
    print('base_v1.csv written')


if __name__ == '__main__':
    main(sys.argv[1])
