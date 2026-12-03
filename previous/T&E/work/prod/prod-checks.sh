#!/bin/zsh
# After a production build: start next on :3100 briefly and check what phase 1 ships. Stops what it starts.
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai" || exit 1
B=http://localhost:3100
lsof -nP -iTCP:3100 -sTCP:LISTEN | awk 'NR>1{print "3100 busy:",$1,$2}' | grep -q busy && { echo 'port 3100 busy; abort'; exit 1; }
pnpm start -p 3100 > /tmp/prod-checks-next.log 2>&1 &
PID=$!
for i in {1..40}; do curl -s -o /dev/null --max-time 2 "$B/en" && break; sleep 1; done
echo "== robots.txt"; curl -s "$B/robots.txt" | head -12
echo "== sitemap.xml (first 12 lines)"; curl -s "$B/sitemap.xml" | head -c 1200 | head -12
echo "== icons / og (status · type · bytes)"; for p in /favicon.ico /icon.svg /apple-icon.png /og/landing.png; do printf '%-18s %s\n' "$p" "$(curl -s -o /dev/null -w '%{http_code} %{content_type} %{size_download}' "$B$p")"; done
echo "== /en head meta"; curl -s "$B/en" | python3 -I -c "
import sys,re,html
h=sys.stdin.read()
for pat in [r'<title>[^<]*</title>', r'<meta name=\"description\"[^>]*>', r'<meta name=\"robots\"[^>]*>', r'<link rel=\"canonical\"[^>]*>', r'<link rel=\"alternate\"[^>]*>', r'<meta property=\"og:image\"[^>]*>', r'<meta property=\"og:title\"[^>]*>', r'<link rel=\"icon\"[^>]*>', r'<link rel=\"apple-touch-icon\"[^>]*>']:
    for m in re.findall(pat, h)[:3]: print('  ', html.unescape(m)[:160])
"
echo "== /tr head: canonical + robots"; curl -s "$B/tr" | grep -o '<link rel="canonical"[^>]*>\|<meta name="robots"[^>]*>' | head -3
echo "== a token page stays noindex (/en/forgot)"; curl -s "$B/en/forgot" | grep -o '<meta name="robots"[^>]*>' | head -1
echo "== /en/method has a footer for strangers"; curl -s "$B/en/method" | grep -c '<footer'
echo "== security headers on /en"; curl -s -I "$B/en" | grep -i -E 'content-security-policy|strict-transport|x-frame|x-robots' | cut -c1-120
echo "== health"; curl -s "$B/api/health" | head -c 300; echo
kill $PID 2>/dev/null; sleep 1; pkill -f 'next start -p 3100' 2>/dev/null; sleep 1
lsof -nP -iTCP:3100 -sTCP:LISTEN | awk 'NR>1{print "STILL LISTENING:",$1,$2}'; echo "== stopped next on :3100"
