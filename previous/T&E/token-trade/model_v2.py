#!/usr/bin/env python3
"""model_v2.py — regenerates financial-model-v2.csv from INPUTS + base_v1.csv.

Sections: Inputs · Base_v1 · Overlay_A · Overlay_B · Summary. Same rows and order as the 7 September 2026
file (plus two base pass-through rows), with the row labels of 20 §0·b D13: Layer 2·1 / 2·2, Modes 1–3.

    python3 model_v2.py                              # write financial-model-v2.csv with INPUTS below (DGT GA = M31)
    python3 model_v2.py --ga 25 --check ORIGINAL.csv # parity check against the 7 Sep values (v2.0 maths)
    python3 model_v2.py --summary                    # print the Summary numbers as JSON (for the docs)

Every formula here is the one the xlsx will carry; keep the two in step.
"""
import argparse, csv, json

N = 48; T = range(1, N + 1)

# key, label, value, note. Every number is [EST] unless the note names a source.
INPUTS = [
 ('H', 'LAYER 2·1 — ASSIGNMENT MARKET (doc 20; price modes per 20 §4)', '', ''),
 ('first_slice',   'First executed slice, model month', 2, '14-yc-roadmap §0 Fact 5: first print by 23 Oct 2026 = M2'),
 ('founder_cap',   'Founder desk capacity, FTE-equivalent', 1, 'Founders run the desk before the desk lead (M7)'),
 ('founder_end',   'Founder desk capacity ends, model month', 12, ''),
 ('prod_start',    'Slices executed per desk FTE per month, at first slice month', 0.3, 'Consent-gated, bespoke; doc 20 §3'),
 ('prod_end',      'Slices executed per desk FTE per month, at M48', 1.5, 'Standing carve-outs + RFQ tooling; doc 19 Phase B/C'),
 ('face_start',    'Face value per slice (USD), at first slice month', 200000, 'Fraction of a Tier-B stranded position (07 §3.2: $8M × 25%)'),
 ('face_end',      'Face value per slice (USD), at M48', 500000, ''),
 ('fee_desk',      'Mode 1 (desk) seller fee, % of face value', 0.10, 'doc 20 §6; corpus band 5–15% (01 L14); AWS 12% of upfront'),
 ('rfq_start',     'Mode 2 (RFQ board) start, model month', 13, 'Trigger-based in doc 20 §4; month is a modelling stand-in'),
 ('fee_rfq',       'Mode 2/3 seller fee, % of face value', 0.08, 'doc 20 §6'),
 ('posted_start',  'Mode 3 (posted listings) start, model month', 25, 'doc 20 §4 Mode 3 thresholds; stand-in'),
 ('fee_buyer',     'Buyer fee from Mode 3, % of face value', 0.02, 'doc 20 §6 — only with a buyer-facing guarantee'),
 ('waived',        'Fee-waived first slices, count', 3, 'doc 20 §6 launch rule; [FOUNDER INPUT]'),
 ('phase_c',       'Provider Phase C (native) start, model month', 24, 'doc 19 §3 Phase C: months 12–24+'),
 ('provider_share','Provider share of seller fee on native instruments', 0.5, 'doc 19 §4 rung 5 ceiling; [FOUNDER INPUT]'),
 ('native_full',   'Native-instrument share of slices at full ramp', 0.6, ''),
 ('native_ramp',   'Ramp months to full native share', 12, ''),
 ('transfer_pct',  'Transfer price as % of face value (avg, both signs)', 0.25, 'What actually moves through Stripe; fee base is face'),
 ('pay_transfer',  'Payment processing on transfer price', 0.016, 'Base model row 38 (Stripe Connect blended)'),
 ('kyb_cost',      'KYB cost per new participant (USD)', 350, 'Vendor KYB, T1/T2 (08 §2.1)'),
 ('repeat_start',  'Repeat-participant rate, at first slice month', 0.1, ''),
 ('repeat_end',    'Repeat-participant rate, at M48', 0.4, 'Doc 20 §12 uses ≥30% repeat as an entry condition for the standardised form'),
 ('counsel',       'Counsel: consent + slice-schedule templates, one-off (USD)', 15000, 'doc 19 §3 A artefacts (i)–(ii)'),
 ('counsel_month', 'Counsel one-off, model month', 3, ''),
 ('H', 'LAYER 2·2 — STANDARDISED VENUE (doc 04 DGT)', '', ''),
 ('ga',            'Layer 2·2 (DGT) GA, model month  [base model: M19; v2.0: M25]', 31, 'doc 20 §12: Mode 3 (M25 stand-in) held for two consecutive quarters → M31 earliest (06-v2 D14). Must be ≥ M25: base_v1 venue columns M43–M48 are reconstructed and no overlay may read them. Base curve is shifted, not re-derived.'),
 ('levy',          'Guarantee levy diverted from take, % of cleared notional', 0.008, 'doc 06 correction A1: 40 bps each side, missing from the base'),
 ('levy_apply',    'Apply levy (1 = yes)', 1, ''),
 ('pay_sub',       'Payment processing on subscription and index revenue', 0.011, 'Base model row 37; applies to Layer 0, Layer 1 and Layer 3 revenue'),
 ('H', 'SCENARIO B — CHEAP MEASUREMENT FEEDING THE RAIL', '', ''),
 ('b_fee_mult',    'Scenario B: Register platform-fee multiplier', 0.4, 'e.g. Register Business $3,500 → ~$1,400/mo'),
 ('b_cust_mult',   'Scenario B: paying-customer multiplier', 1.3, 'Cheaper entry lifts scan-to-paid; base 24.5% → ~32% (bull uses 32.5%)'),
 ('b_slice_mult',  'Scenario B: slice-productivity multiplier', 1.2, 'More attested inventory shortens time-to-fill'),
 ('H', 'COMMITMENT UPLIFT (U) — HYPOTHESIS, NOT IN BASE', '', ''),
 ('U',             'U: commitment uplift once transfers are native (0 = base case)', 0, 'doc 19 §1 evidence status and §7 — unmeasured; sensitivity only'),
 ('u_ramp',        'U ramp months from Phase C start', 12, ''),
]
INP = {k: v for k, l, v, n in INPUTS if k != 'H'}


def load_base(path='base_v1.csv'):
    base = {}
    for r in list(csv.reader(open(path)))[1:]:
        if len(r) > N:
            key = r[0].split('  [')[0]
            try: base[key] = [0.0] + [float(x) for x in r[1:N + 1]]   # 1-indexed
            except ValueError: pass
    return base


def overlay(base, inp, fee_mult=1.0, cust_mult=1.0, slice_mult=1.0, U=0.0, ga=None):
    ga = ga or inp['ga']; assert ga >= 25, 'DGT GA must be ≥ M25 (reconstructed base columns)'
    z = lambda: [0.0] * (N + 1)
    clamp = lambda x: max(0.0, min(1.0, x))
    desk = base['Desk headcount']
    fcap, fte, prod, slices, cum, umult, face, efv = z(), z(), z(), z(), z(), z(), z(), z()
    srate, brate, waiv, sfee, bfee, p1rev, native, pshare, ptr, rep, newp, kyb, counsel = (z() for _ in range(13))
    for t in T:
        fcap[t] = inp['founder_cap'] if inp['first_slice'] <= t <= inp['founder_end'] else 0
        fte[t] = desk[t] + fcap[t]
        prod[t] = 0 if t < inp['first_slice'] else (inp['prod_start'] + (inp['prod_end'] - inp['prod_start']) * (t - inp['first_slice']) / (N - inp['first_slice'])) * slice_mult
        slices[t] = fte[t] * prod[t]; cum[t] = cum[t - 1] + slices[t]
        umult[t] = 1 + U * clamp((t - inp['phase_c'] + 1) / inp['u_ramp']) if t >= inp['phase_c'] else 1
        face[t] = inp['face_start'] + (inp['face_end'] - inp['face_start']) * (t - 1) / (N - 1)
        efv[t] = slices[t] * face[t] * umult[t]
        srate[t] = inp['fee_desk'] if t < inp['rfq_start'] else inp['fee_rfq']
        brate[t] = inp['fee_buyer'] if t >= inp['posted_start'] else 0
        waiv[t] = 1 if cum[t] >= inp['waived'] else 0
        sfee[t] = efv[t] * srate[t] * waiv[t]; bfee[t] = efv[t] * brate[t] * waiv[t]; p1rev[t] = sfee[t] + bfee[t]
        native[t] = min(inp['native_full'], inp['native_full'] * (t - inp['phase_c'] + 1) / inp['native_ramp']) if t >= inp['phase_c'] else 0
        pshare[t] = native[t] * inp['provider_share'] * sfee[t]
        ptr[t] = efv[t] * inp['transfer_pct'] * inp['pay_transfer']
        rep[t] = inp['repeat_start'] + (inp['repeat_end'] - inp['repeat_start']) * (t - 1) / (N - 1)
        newp[t] = 2 * slices[t] * (1 - rep[t]); kyb[t] = newp[t] * inp['kyb_cost']
        counsel[t] = inp['counsel'] if t == inp['counsel_month'] else 0
    shift = ga - 19
    sh = lambda key: [0.0] + [base[key][t - shift] if t >= ga else 0.0 for t in T]
    notional, take, memb = sh('Clear cleared notional'), sh('Clear take on cleared notional'), sh('Clear membership and KYB fees')
    p2pay, p2prov = sh('Clear payment processing on notional (COR)'), sh('Clear delivery-guarantee provision (COR)')
    levy = [0.0] + [inp['levy'] * inp['levy_apply'] * notional[t] for t in T]
    p2rev = [0.0] + [take[t] + memb[t] - levy[t] for t in T]
    l0p = [0.0] + [base['Layer 0 platform SaaS'][t] * fee_mult * cust_mult for t in T]
    bps = [0.0] + [base['Layer 0 bps on SUM'][t] * cust_mult * umult[t] for t in T]
    l1 = [0.0] + [base['Layer 1 desk success fees'][t] * cust_mult for t in T]
    l3 = base['Layer 3 index']
    support = [0.0] + [base['Customer support share (COR)'][t] * cust_mult for t in T]
    subpay = [0.0] + [(l0p[t] + bps[t] + l1[t] + l3[t]) * inp['pay_sub'] for t in T]
    other, bopex = base['Other cost of revenue (COR)'], base['Total operating expense']
    rev = [0.0] + [p1rev[t] + p2rev[t] + l0p[t] + bps[t] + l1[t] + l3[t] for t in T]
    cor = [0.0] + [other[t] + ptr[t] + kyb[t] + p2pay[t] + p2prov[t] + support[t] + subpay[t] for t in T]
    gp = [0.0] + [rev[t] - cor[t] for t in T]
    gm = [0.0] + [gp[t] / rev[t] if rev[t] else 0 for t in T]
    opex = [0.0] + [bopex[t] + pshare[t] + counsel[t] for t in T]
    ebitda = [0.0] + [gp[t] - opex[t] for t in T]
    cap = base['Capital raised in month']
    cash, reserve, ucash, runway, helper = z(), z(), z(), z(), z()
    for t in T:
        cash[t] = cash[t - 1] + ebitda[t] + cap[t]
        reserve[t] = 0.08 * sum(notional[max(1, t - 2):t + 1])
        ucash[t] = cash[t] - reserve[t]
        runway[t] = min(99, ucash[t] / -ebitda[t]) if ebitda[t] < 0 else 99
        helper[t] = t if ebitda[t] > 0 else 999
    rows = [
     ('Desk headcount (Base_v1)', desk), ('Founder desk capacity', fcap), ('Desk capacity, FTE-eq', fte),
     ('Slices per FTE per month', prod), ('Slices executed', slices), ('Slices executed, cumulative', cum),
     ('U multiplier (1 in base)', umult), ('Face value per slice (USD)', face), ('EXECUTED FACE VALUE (USD)', efv),
     ('Seller fee rate', srate), ('Buyer fee rate', brate), ('Fee waiver factor (first N slices)', waiv),
     ('Seller fee revenue', sfee), ('Buyer fee revenue', bfee), ('LAYER 2·1 REVENUE (assignment)', p1rev),
     ('Native-instrument share of slices', native), ('Provider fee share (cost, opex)', pshare),
     ('Payment processing on transfer price (COR)', ptr), ('Repeat-participant rate', rep),
     ('New participants onboarded', newp), ('KYB cost (COR)', kyb), ('Counsel templates, one-off (opex)', counsel),
     ('H', 'LAYER 2·2 — STANDARDISED VENUE (doc 04), base Clear curve shifted to the DGT GA month'),
     ('Shift, months', [0.0] + [shift] * N), ('2·2 cleared notional (shifted)', notional), ('2·2 take on cleared notional (shifted)', take),
     ('2·2 membership and KYB fees (shifted)', memb), ('Guarantee levy diverted from take', levy), ('LAYER 2·2 REVENUE (net of levy)', p2rev),
     ('2·2 payment processing on notional (shifted, COR)', p2pay), ('2·2 delivery-guarantee provision (shifted, COR)', p2prov),
     ('H', 'LAYER 0 / 1 / 3'),
     ('Layer 0 platform SaaS', l0p), ('Layer 0 bps on SUM', bps), ('Layer 1 desk success fees', l1), ('Layer 3 index (unchanged)', l3),
     ('Customer support share (COR)', support), ('Payment processing on subscription and index revenue (COR)', subpay),
     ('Other cost of revenue (Base_v1)', other), ('Operating expense, base (Base_v1)', bopex),
     ('H', 'TOTALS — v2'),
     ('TOTAL REVENUE v2', rev), ('Total revenue, Base_v1', base['Total revenue']),
     ('Δ revenue vs Base_v1', [0.0] + [rev[t] - base['Total revenue'][t] for t in T]),
     ('TOTAL COST OF REVENUE v2', cor), ('GROSS PROFIT v2', gp), ('Gross margin v2', gm), ('TOTAL OPERATING EXPENSE v2', opex),
     ('EBITDA v2', ebitda), ('EBITDA, Base_v1', base['EBITDA']), ('Δ EBITDA vs Base_v1', [0.0] + [ebitda[t] - base['EBITDA'][t] for t in T]),
     ('Capital raised in month (Base_v1)', cap), ('Cash balance v2 (total)', cash),
     ('Guarantee reserve v2 (8% of trailing 3-mo 2·2 notional, restricted)', reserve), ('UNRESTRICTED CASH v2', ucash),
     ('Unrestricted cash, Base_v1', base['Unrestricted cash']), ('Runway v2 (months, 99 = profitable)', runway),
     ('Revenue run-rate v2 (annualised)', [0.0] + [rev[t] * 12 for t in T]), ('helper: month if EBITDA v2 > 0 else 999', helper)]
    series = dict(rows); series.update(dict(p1rev=p1rev, p2rev=p2rev, l0p=l0p, bps=bps, l1=l1, l3=l3, rev=rev, cor=cor, ebitda=ebitda,
                  ucash=ucash, cash=cash, slices=slices, cum=cum, efv=efv, pshare=pshare, srate=srate, waiv=waiv, sfee=sfee, gm=gm, cap=cap))
    return rows, series


def yr(v, y): return sum(v[(y - 1) * 12 + 1:y * 12 + 1])
def sustained_positive(e):
    for t in T:
        if all(e[s] > 0 for s in range(t, N + 1)): return t
    return None


def summary(base, inp, ga):
    A = overlay(base, inp, ga=ga)[1]; B = overlay(base, inp, inp['b_fee_mult'], inp['b_cust_mult'], inp['b_slice_mult'], ga=ga)[1]
    def head(s):
        e, u = s['ebitda'], s['ucash']; pb = min(e[1:]); mc = min(u[1:])
        first_fee = next(t for t in T if s['p1rev'][t] > 0)
        waived = sum(s['efv'][t] * s['srate'][t] for t in T if s['waiv'][t] == 0)
        return dict(rev48=sum(s['rev'][1:]), ebitda48=sum(e[1:]), rev_y=[yr(s['rev'], y) for y in (1, 2, 3, 4)],
                    runrate48=s['rev'][48] * 12, ebitda_pos=sustained_positive(e), peak_burn=pb, peak_burn_m=e.index(pb),
                    min_cash=mc, min_cash_m=u.index(mc), p1rev48=sum(s['p1rev'][1:]), p2rev48=sum(s['p2rev'][1:]),
                    slices48=sum(s['slices'][1:]), l0_48=sum(s['l0p'][1:]), efv48=sum(s['efv'][1:]), first_fee_month=first_fee,
                    waived_fee=waived, waived_slices=sum(s['slices'][t] for t in T if s['waiv'][t] == 0),
                    cum_m6=s['cum'][6], cum_m12=s['cum'][12], cum_m24=s['cum'][24], cum_m28=s['cum'][28], cum_m36=s['cum'][36],
                    t12m_efv_m28=sum(s['efv'][17:29]), min_cash_m28_48_no_A=min(s['cash'][t] - 14e6 for t in range(28, N + 1)),
                    pshare48=sum(s['pshare'][1:]))
    out = dict(ga=ga, A=head(A), B=head(B))
    out['A_layers'] = {k: [yr(A[k], y) for y in (1, 2, 3, 4)] for k in ('l0p', 'bps', 'l1', 'p1rev', 'p2rev', 'l3', 'rev', 'cor', 'ebitda')}
    out['A_layers']['gm'] = [1 - yr(A['cor'], y) / yr(A['rev'], y) for y in (1, 2, 3, 4)]
    out['base_layers'] = {'rev': [yr(base['Total revenue'], y) for y in (1, 2, 3, 4)], 'ebitda': [yr(base['EBITDA'], y) for y in (1, 2, 3, 4)],
                          'rev48': sum(base['Total revenue'][1:]), 'ebitda48': sum(base['EBITDA'][1:]), 'runrate48': base['Total revenue'][48] * 12,
                          'ebitda_pos': sustained_positive(base['EBITDA']), 'peak_burn': min(base['EBITDA'][1:]), 'peak_burn_m': base['EBITDA'].index(min(base['EBITDA'][1:])),
                          'min_cash': min(base['Unrestricted cash'][1:]), 'min_cash_m': base['Unrestricted cash'].index(min(base['Unrestricted cash'][1:]))}
    out['A_waypoints'] = {m: dict(rev=A['rev'][m], ebitda=A['ebitda'][m], ucash=A['ucash'][m], slices=A['slices'][m], cum=A['cum'][m]) for m in (12, 18, 24, 30, 36, 48)}
    out['U'] = {}
    for u in (0, 0.15, 0.35):
        s = overlay(base, inp, U=u, ga=ga)[1]
        out['U'][u] = dict(rev48=sum(s['rev'][1:]), ebitda48=sum(s['ebitda'][1:]), rev_y4=yr(s['rev'], 4), runrate48=s['rev'][48] * 12, p1rev48=sum(s['p1rev'][1:]))
    out['B_breakeven'] = {}
    for m in (1.3, 1.5, 1.7, 2.0):
        s = overlay(base, inp, inp['b_fee_mult'], m, inp['b_slice_mult'], ga=ga)[1]
        out['B_breakeven'][m] = dict(rev48=sum(s['rev'][1:]), ebitda48=sum(s['ebitda'][1:]), ebitda_pos=sustained_positive(s['ebitda']), conv=0.245 * m)
    out['prod_sens'] = {}
    for m in (0.5, 1.0, 2.0):
        s = overlay(base, inp, slice_mult=m, ga=ga)[1]
        out['prod_sens'][m] = dict(p1rev48=sum(s['p1rev'][1:]), ebitda48=sum(s['ebitda'][1:]), ebitda_pos=sustained_positive(s['ebitda']))
    return out


def write_csv(base, inp, ga, path):
    A = overlay(base, inp, ga=ga)[0]; B = overlay(base, inp, inp['b_fee_mult'], inp['b_cust_mult'], inp['b_slice_mult'], ga=ga)[0]
    S = summary(base, inp, ga)
    r4 = lambda v: [round(x, 4) if isinstance(x, float) else x for x in v[1:]]
    W = [[f'financial-model-v2 — values only (14 Sep 2026, v2.1). Generated by model_v2.py from INPUTS + base_v1.csv; formulas will live in financial-model-v2.xlsx. DGT GA = M{ga}. Change INPUTS in model_v2.py and re-run.'], []]
    W += [['§ Inputs'], ['Inputs — v2.1 overlay (14 Sep 2026). Blue = editable. Every number here is [EST] unless a source is named.', '', '']]
    for k, l, v, n in INPUTS:
        W.append([l, '', ''] if k == 'H' else [l, ga if k == 'ga' else v, n])
    W += [[], ['§ Base_v1']] + list(csv.reader(open('base_v1.csv')))
    for name, rows, title in (('Overlay_A', A, 'Overlay A — Register kept at base pricing + transfer rail (2·1) + shifted DGT (2·2). Black = formula, green = link to Base_v1/Inputs.'),
                              ('Overlay_B', B, 'Overlay B — cheap measurement feeding the rail + transfer rail (2·1) + shifted DGT (2·2). Black = formula, green = link to Base_v1/Inputs.')):
        mult = (1, 1, 1) if name == 'Overlay_A' else (inp['b_fee_mult'], inp['b_cust_mult'], inp['b_slice_mult'])
        W += [[], [f'§ {name}'], [title], ['Scenario multipliers'], ['Platform-fee multiplier', mult[0]], ['Customer multiplier', mult[1]], ['Slice-productivity multiplier', mult[2]],
              ['Line'] + [f'M{t}' for t in T], ['Model month t'] + list(T), ['Calendar month'] + [f'{2026 + (t + 7) // 12}-{(t + 7) % 12 + 1:02d}' for t in T],
              ['LAYER 2·1 — ASSIGNMENT MARKET (doc 20)']]
        for label, v in rows:
            W.append([v] if label == 'H' else [label] + r4(v))
    a, b = S['A'], S['B']; f = lambda x: round(x)
    W += [[], ['§ Summary'], ['Summary — v2.1 (14 Sep 2026), DGT GA = M%d. Scenario A is the base case.' % ga],
          ['Scenario', 'A · Register at base pricing + rail', 'B · cheap measurement + rail'],
          ['48-month revenue', f(a['rev48']), f(b['rev48'])], ['48-month EBITDA', f(a['ebitda48']), f(b['ebitda48'])],
          ['Y1 / Y2 / Y3 / Y4 revenue', ' / '.join(str(f(x)) for x in a['rev_y']), ' / '.join(str(f(x)) for x in b['rev_y'])],
          ['M48 run-rate', f(a['runrate48']), f(b['runrate48'])], ['First EBITDA-positive month (sustained)', a['ebitda_pos'], b['ebitda_pos']],
          ['Peak monthly burn (month)', f'{f(a["peak_burn"])} (M{a["peak_burn_m"]})', f'{f(b["peak_burn"])} (M{b["peak_burn_m"]})'],
          ['Minimum unrestricted cash (month)', f'{f(a["min_cash"])} (M{a["min_cash_m"]})', f'{f(b["min_cash"])} (M{b["min_cash_m"]})'],
          ['Layer 2·1 revenue, 48-mo', f(a['p1rev48']), f(b['p1rev48'])], ['Layer 2·2 revenue, 48-mo', f(a['p2rev48']), f(b['p2rev48'])],
          ['Slices executed, 48-mo', round(a['slices48'], 1), round(b['slices48'], 1)], ['Layer 0 platform, 48-mo', f(a['l0_48']), f(b['l0_48'])],
          ['Fee waived on the first slices (USD / slices)', f'{f(a["waived_fee"])} / {a["waived_slices"]:.2f}', f'{f(b["waived_fee"])} / {b["waived_slices"]:.2f}'],
          ['First fee-bearing month', f'M{a["first_fee_month"]}', f'M{b["first_fee_month"]}'],
          [], ['U sensitivity (Scenario A)', '48-mo revenue', '48-mo EBITDA', 'Y4 revenue', 'M48 run-rate', '2·1 revenue 48-mo']]
    for u, s in S['U'].items(): W.append([f'U = {u:.0%}', f(s['rev48']), f(s['ebitda48']), f(s['rev_y4']), f(s['runrate48']), f(s['p1rev48'])])
    W += [[], ['Scenario B break-even by customer multiplier', 'scan-to-paid implied', '48-mo revenue', '48-mo EBITDA', 'First EBITDA-positive month']]
    for m, s in S['B_breakeven'].items(): W.append([f'{m}×', f'{s["conv"]:.1%}', f(s['rev48']), f(s['ebitda48']), s['ebitda_pos']])
    W += [[], ['Slice-productivity driver (Scenario A)', '2·1 revenue 48-mo', '48-mo EBITDA', 'First EBITDA-positive month']]
    for m, s in S['prod_sens'].items(): W.append([f'{m}×', f(s['p1rev48']), f(s['ebitda48']), s['ebitda_pos']])
    W += [[], ['Waypoints (Scenario A)'] + [f'M{m}' for m in S['A_waypoints']]]
    for k, lab in (('rev', 'Monthly revenue'), ('ebitda', 'Monthly EBITDA'), ('ucash', 'Unrestricted cash'), ('slices', 'Slices executed / month'), ('cum', 'Slices, cumulative')):
        W.append([lab] + [round(v[k], 1) if k in ('slices', 'cum') else f(v[k]) for v in S['A_waypoints'].values()])
    csv.writer(open(path, 'w')).writerows(W)


def check(base, inp, ga, original):
    """Parity of the overlay maths against the 7 Sep values."""
    rows = list(csv.reader(open(original)))
    rename = {'PHASE 1 REVENUE': 'LAYER 2·1 REVENUE (assignment)', 'Phase 2 cleared notional (shifted)': '2·2 cleared notional (shifted)',
              'Phase 2 take on cleared notional (shifted)': '2·2 take on cleared notional (shifted)', 'Phase 2 membership and KYB fees (shifted)': '2·2 membership and KYB fees (shifted)',
              'PHASE 2 REVENUE (net of levy)': 'LAYER 2·2 REVENUE (net of levy)', 'Phase 2 payment processing on notional (shifted, COR)': '2·2 payment processing on notional (shifted, COR)',
              'Phase 2 delivery-guarantee provision (shifted, COR)': '2·2 delivery-guarantee provision (shifted, COR)',
              'Payment processing on subscription revenue (COR)': 'Payment processing on subscription and index revenue (COR)',
              'Guarantee reserve v2 (8% of trailing 3-mo Phase 2 notional, restricted)': 'Guarantee reserve v2 (8% of trailing 3-mo 2·2 notional, restricted)'}
    worst = 0
    for name, mult in (('Overlay_A', (1, 1, 1)), ('Overlay_B', (inp['b_fee_mult'], inp['b_cust_mult'], inp['b_slice_mult']))):
        ours = dict(overlay(base, inp, *mult, ga=ga)[0]); on = False; n = 0
        for r in rows:
            if r and r[0].startswith('§ '): on = (r[0] == f'§ {name}'); continue
            if not on or len(r) < 40: continue
            key = rename.get(r[0], r[0])
            if key not in ours: continue
            try: theirs = [float(x) for x in r[1:N + 1]]
            except ValueError: continue
            for t in T:
                d = abs(ours[key][t] - theirs[t - 1]); tol = 0.02 + 1e-6 * abs(theirs[t - 1])
                if d > tol: print(f'  MISMATCH {name} {key} M{t}: ours {ours[key][t]:.4f} theirs {theirs[t-1]:.4f}')
                worst = max(worst, d)
            n += 1
        print(f'{name}: {n} rows compared')
    print('parity worst abs diff:', round(worst, 4))


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--ga', type=int, default=INP['ga']); ap.add_argument('--check'); ap.add_argument('--summary', action='store_true')
    ap.add_argument('--out', default='financial-model-v2.csv'); a = ap.parse_args()
    base = load_base()
    if a.check: check(base, INP, a.ga, a.check)
    elif a.summary: print(json.dumps(summary(base, INP, a.ga), indent=1, default=str))
    else: write_csv(base, INP, a.ga, a.out); print(f'{a.out} written, DGT GA = M{a.ga}')
