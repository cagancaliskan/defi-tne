cd "/Users/cagancaliskan/Desktop/T&E/exchangeof-ai"
F=(components/landing/hero-scene.tsx components/landing/lit-letters.tsx components/landing/index-matrix.tsx components/landing/landing-header.tsx components/landing/landing-frame.tsx components/landing/hero-tiles/audiences.tsx components/landing/hero-tiles/consent.tsx components/landing/hero-tiles/index.tsx components/landing/hero-tiles/quotes.tsx components/landing/hero-tiles/ticket.tsx components/landing/hero-tiles/sample-label.tsx components/landing/hero-tiles/sample-data.ts lib/landing/matrix-frames.ts "app/[locale]/page.tsx")
# strip block/line comments crudely: only show lines that are not inside the leading /* */ header or // comment
nocomment() { awk 'BEGIN{c=0} { line=$0; if (c==0 && line ~ /^\/\*/ ) c=1; if (c==1) { if (line ~ /\*\/[[:space:]]*$/ || line ~ /\*\//) c=0; next } if (line ~ /^[[:space:]]*\/\//) next; print FILENAME":"FNR":"line }' "$@"; }
echo "== coloured edge / ring / shadow / glow / outline"; nocomment "${F[@]}" | grep -E "(^|[^a-z-])(border|ring|shadow|outline|glow|drop-shadow|text-shadow|box-shadow|divide|stroke)([-:\[ ]|$)" | cut -c1-230
echo "== underline/decoration"; nocomment "${F[@]}" | grep -E "underline|decoration|border-b|border-t|line-through" | cut -c1-200
echo "== uppercase / tracking"; nocomment "${F[@]}" | grep -E "uppercase|tracking-(wide|wider|widest)|capitalize|small-caps" | cut -c1-200
echo "== hex/rgb/hsl in TSX"; nocomment "${F[@]}" | grep -E "#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(|oklch\(" | cut -c1-200
echo "== href"; nocomment "${F[@]}" | grep -E "href" | cut -c1-200
echo "== digits in JSX text"; nocomment "${F[@]}" | grep -E ">[^<>{}]*[0-9][^<>{}]*<" | cut -c1-200
echo "== any digit in className-free string literals shown to users (t( calls excluded) - skip"
