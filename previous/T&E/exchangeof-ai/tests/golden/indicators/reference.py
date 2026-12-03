# The reference for spec Appendix B (charts spec, lane C). Python `decimal` at precision 40,
# quantised to 10 dp ROUND_HALF_EVEN. Copied verbatim from scratchpad/charts/work/golden.py;
# run `python3 tests/golden/indicators/reference.py` to print the vectors that
# tests/golden/indicators/vectors.ts transcribes.
from decimal import Decimal as D, getcontext, ROUND_HALF_EVEN
getcontext().prec = 40
Q = D('0.0000000001')
def r(v): return None if v is None else str(v.quantize(Q, rounding=ROUND_HALF_EVEN))
xs = [D(s) for s in ['10','11','12','13','12','11','12','14','15','14']]
def sma(xs,n): return [None if i<n-1 else sum(xs[i-n+1:i+1])/n for i in range(len(xs))]
def ema(xs,n):
    a = D(2)/(n+1); out=[None]*len(xs); start=None
    vals=[(i,x) for i,x in enumerate(xs) if x is not None]
    # assumes contiguous non-null from first index
    first=[i for i,x in enumerate(xs) if x is not None][0]
    seed_i = first+n-1
    if seed_i>=len(xs): return out
    out[seed_i]=sum(xs[first:seed_i+1])/n
    for i in range(seed_i+1,len(xs)): out[i]=a*xs[i]+(1-a)*out[i-1]
    return out
def bb(xs,n,k):
    m=sma(xs,n); out=[]
    for i in range(len(xs)):
        if m[i] is None: out.append(None); continue
        w=xs[i-n+1:i+1]; var=sum((x-m[i])**2 for x in w)/n; sd=var.sqrt()
        out.append((m[i]+k*sd, m[i], m[i]-k*sd))
    return out
def rsi(xs,n):
    out=[None]*len(xs); ch=[None]+[xs[i]-xs[i-1] for i in range(1,len(xs))]
    if len(xs)<=n: return out
    g=sum(max(c,D(0)) for c in ch[1:n+1])/n; l=sum(max(-c,D(0)) for c in ch[1:n+1])/n
    def val(g,l):
        if l==0 and g==0: return None
        if l==0: return D(100)
        return D(100)-D(100)/(1+g/l)
    out[n]=val(g,l)
    for i in range(n+1,len(xs)):
        c=ch[i]; g=(g*(n-1)+max(c,D(0)))/n; l=(l*(n-1)+max(-c,D(0)))/n; out[i]=val(g,l)
    return out
def macd(xs,f,s,sg):
    ef=ema(xs,f); es=ema(xs,s)
    m=[None if (ef[i] is None or es[i] is None) else ef[i]-es[i] for i in range(len(xs))]
    sig=ema(m,sg)
    h=[None if (m[i] is None or sig[i] is None) else m[i]-sig[i] for i in range(len(xs))]
    return m,sig,h
# ≤ 0, not == 0 (spec §2.6: a % of a non-positive base does not exist); identical on x, which is positive.
def roc(xs,n): return [None if i<n or xs[i-n]<=0 else (xs[i]/xs[i-n]-1)*100 for i in range(len(xs))]
print('x      ', [str(x) for x in xs])
print('sma3   ', [r(v) for v in sma(xs,3)])
print('ema3   ', [r(v) for v in ema(xs,3)])
b=bb(xs,3,2)
print('bb_up  ', [None if v is None else r(v[0]) for v in b])
print('bb_mid ', [None if v is None else r(v[1]) for v in b])
print('bb_lo  ', [None if v is None else r(v[2]) for v in b])
print('rsi3   ', [r(v) for v in rsi(xs,3)])
m,sg,h=macd(xs,2,4,2)
print('macd244', [r(v) for v in m]); print('signal ', [r(v) for v in sg]); print('hist   ', [r(v) for v in h])
print('roc2   ', [r(v) for v in roc(xs,2)])
flat=[D('5')]*5
print('rsi3 flat', [r(v) for v in rsi(flat,3)])

# ── C-M3 (lane C): the seven more, on the same x, same precision and rounding ─────────────
def wma(xs,n):
    tot=D(n*(n+1))/2
    return [None if i<n-1 else sum(xs[i-n+1+q]*(q+1) for q in range(n))/tot for i in range(len(xs))]
def donchian(xs,n):
    out=[]
    for i in range(len(xs)):
        if i<n-1: out.append(None); continue
        w=xs[i-n+1:i+1]; hi=max(w); lo=min(w); out.append((hi,(hi+lo)/2,lo))
    return out
def pstdev(w):
    m=sum(w)/len(w); return (sum((x-m)**2 for x in w)/len(w)).sqrt()
def stdev(xs,n): return [None if i<n-1 else pstdev(xs[i-n+1:i+1]) for i in range(len(xs))]
def hv(xs,n):
    ch=[None]+[(xs[i]/xs[i-1]-1)*100 for i in range(1,len(xs))]
    return [None if i<n else pstdev(ch[i-n+1:i+1]) for i in range(len(xs))]
def linreg(xs,n,k):
    out=[]; xbar=D(n-1)/2; sxx=sum((D(q)-xbar)**2 for q in range(n))
    for i in range(len(xs)):
        if i<n-1: out.append(None); continue
        w=xs[i-n+1:i+1]; ybar=sum(w)/n
        b=sum((D(q)-xbar)*(w[q]-ybar) for q in range(n))/sxx; a=ybar-b*xbar
        rss=sum((w[q]-(a+b*q))**2 for q in range(n)); mid=a+b*(n-1); band=k*(rss/n).sqrt()
        out.append((mid+band,mid,mid-band))
    return out
def corr(xs,ys,n):
    out=[]
    for i in range(len(xs)):
        if i<n-1: out.append(None); continue
        wx=xs[i-n+1:i+1]; wy=ys[i-n+1:i+1]; mx=sum(wx)/n; my=sum(wy)/n
        cxy=sum((a-mx)*(b-my) for a,b in zip(wx,wy)); cxx=sum((a-mx)**2 for a in wx); cyy=sum((b-my)**2 for b in wy)
        out.append(None if cxx==0 or cyy==0 else cxy/(cxx*cyy).sqrt())
    return out
def drawdown(xs):
    out=[]; peak=xs[0]
    for x in xs:
        peak=max(peak,x); out.append((x/peak-1)*100)
    return out
ys=[D(s) for s in ['20','19','21','22','20','18','19','23','24','22']]
print('wma3   ', [r(v) for v in wma(xs,3)])
d=donchian(xs,3)
print('dc_up  ', [None if v is None else r(v[0]) for v in d])
print('dc_mid ', [None if v is None else r(v[1]) for v in d])
print('dc_lo  ', [None if v is None else r(v[2]) for v in d])
print('sd3    ', [r(v) for v in stdev(xs,3)])
print('hv3    ', [r(v) for v in hv(xs,3)])
l=linreg(xs,4,D(2))
print('lr_up  ', [None if v is None else r(v[0]) for v in l])
print('lr_mid ', [None if v is None else r(v[1]) for v in l])
print('lr_lo  ', [None if v is None else r(v[2]) for v in l])
print('y      ', [str(y) for y in ys])
print('corr4  ', [r(v) for v in corr(xs,ys,4)])
print('dd     ', [r(v) for v in drawdown(xs)])
