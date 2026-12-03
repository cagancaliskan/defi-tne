#!/bin/zsh
cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai"
B=../work/prod/before
out=/private/tmp/claude-501/-Users-cagancaliskan-Desktop-T-E/08f1ce45-a663-4aab-8f09-e02fc183f735/scratchpad/added.txt
: > $out
for f in $(cd $B && find . -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.yml' -o -name '*.css' \) | sed 's|^\./||' | grep -v '^\.generated'); do
  [ -e "$f" ] || continue
  diff "$B/$f" "$f" | grep '^>' | sed "s|^> |$f: |" >> $out
done
# brand-new files (and the moved landing page diffs vs old)
for f in lib/site/metadata.ts lib/site/page-metadata.ts app/robots.ts app/sitemap.ts app/global-error.tsx "app/[locale]/(landing)/loading.tsx" tests/unit/lib/site-metadata.test.ts tests/unit/lib/site-robots-sitemap.test.ts tests/unit/lib/page-metadata.test.ts tests/unit/components/app/global-error.test.ts tests/unit/shell/shell-footer.test.ts; do sed "s|^|$f: |" "$f" >> $out; done
diff "$B/app/[locale]/page.tsx" "app/[locale]/(landing)/page.tsx" | grep '^>' | sed 's|^> |landing-page: |' >> $out
wc -l $out
