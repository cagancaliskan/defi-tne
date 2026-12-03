/* Runs before first paint, from the top of <body>. A FILE, not an inline script, and that
   is the whole point: BUILD.md §12 ships a nonce-free strict CSP (script-src 'self'), which
   forbids inline script outright.

   Three jobs:
   1. Apply a stored theme choice so it never flashes. Three states — no data-theme
      attribute means "follow the system", and only an explicit choice stamps one. The
      unstamped ground is dark; see the note at the top of globals.css.
   2. Stamp data-js. Every element the motion layer animates is server-rendered in its
      FINAL state and hidden only once this attribute confirms script is running. That is
      what makes no-JS correctness structural rather than remembered.
   3. Arm the load sequence, once per session. Stamped here rather than in motion.js so the
      curtain is up before anything paints — decided at this moment, or the boot would flash
      the page first and then cover it, which is worse than no boot at all. */
document.documentElement.setAttribute('data-js', '')
try {
  var t = localStorage.getItem('eoa-theme')
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t)
} catch (e) {}
try {
  if (sessionStorage.getItem('eoa-booted') !== '1') {
    document.documentElement.setAttribute('data-booting', '')
  }
} catch (e) {}
