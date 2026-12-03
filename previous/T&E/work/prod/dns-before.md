# exchangeof.ai DNS at Squarespace, before the switch to Vercel (read 20 Oct 2026)

Kept for rollback. Squarespace → Domains → exchangeof.ai → DNS → DNS Settings.

## Removed (the "Squarespace Defaults" preset — the "Coming Soon" page)
| Type | Name | TTL | Data |
|---|---|---|---|
| A | @ | 4 hrs | 198.185.159.144 |
| A | @ | 4 hrs | 198.185.159.145 |
| A | @ | 4 hrs | 198.49.23.144 |
| A | @ | 4 hrs | 198.49.23.145 |
| CNAME | www | 4 hrs | ext-sq.squarespace.com |
| HTTPS | @ | 4 hrs | 1 . alpn="h2,http/1.1" ipv4hint="198.185.159.144,198.185.159.145,198.49.23.144,198.49.23.145" |

Rollback: DNS Settings → ADD PRESET → Squarespace Defaults (and delete the two Vercel records below).

## Added (Vercel, project tn-e/exchangeof-ai)
| Type | Name | Data |
|---|---|---|
| A | @ | 216.198.79.1 |
| CNAME | www | bf5161c7745b4d2e.vercel-dns-017.com |

## Untouched
- Squarespace Domain Connect: CNAME `_domainconnect` → `_domainconnect.domains.squarespace.com`
- Domain Connect to Google: TXT @ `google-site-verification=…`
- Custom (Google Workspace mail): MX @ 1 `smtp.google.com`; TXT @ `v=spf1 include:_spf.google.com ~all`; TXT `google._domainkey` (DKIM)
