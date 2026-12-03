/* The four acts. Same-origin, deferred, no framework, no timeline library.

   I had budgeted ~70 KB for GSAP and did not need it: a timed boot, a timed cursor, scroll
   reveals and a scroll-triggered draw are IntersectionObserver and CSS transitions. GSAP
   earns its weight for scrubbed scroll and pinning, and this page does neither. Spending
   70 KB to avoid writing forty lines would have been the wrong trade on a site whose whole
   argument is that it is careful with other people's resources.

   THE ANIMATE-AWAY PATTERN, which is why this file can be deleted without breaking the
   page: every animated element is server-rendered in its FINAL state. CSS hides it only
   once <html data-js> confirms script is running, and this file reveals it on cue. Reverse
   that and the page's argument disappears for anyone whose bundle failed on hotel wifi —
   which is exactly what the prototype did.

   prefers-reduced-motion is handled in CSS, never here, so it is correct before this file
   loads and correct if it never loads. */
;(function () {
  'use strict'

  var root = document.documentElement
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  /* ---- theme switch ------------------------------------------------------ */
  var group = document.querySelector('[data-theme-switch]')
  if (group) {
    var buttons = group.querySelectorAll('[data-theme-set]')
    var paint = function (t) {
      for (var i = 0; i < buttons.length; i++) {
        buttons[i].setAttribute('aria-pressed', String(buttons[i].dataset.themeSet === t))
      }
    }
    try {
      paint(localStorage.getItem('eoa-theme'))
    } catch (e) {}
    group.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-theme-set]')
      if (!b) return
      var t = b.dataset.themeSet
      root.setAttribute('data-theme', t)
      paint(t)
      try {
        localStorage.setItem('eoa-theme', t)
      } catch (e) {}
    })
  }

  /* ---- ACT 0 · the load sequence -----------------------------------------
     A readout resolves into the masthead, then the mark's three bars draw in their own
     order — 9, 16, 11, which is the logo's actual geometry. Once per session, not once per
     navigation: a curtain you have already watched is an obstacle, not an entrance. */
  function boot(done) {
    var el = document.getElementById('boot')
    var seen = false
    try {
      seen = sessionStorage.getItem('eoa-booted') === '1'
    } catch (e) {}

    if (!el || reduce || seen) {
      root.removeAttribute('data-booting')
      return done()
    }

    var line = el.querySelector('.boot-typed')
    var bars = el.querySelectorAll('.boot-mark rect')
    var text = (line && line.dataset.text) || ''
    var i = 0

    function type() {
      if (i <= text.length) {
        line.textContent = text.slice(0, i)
        i++
        setTimeout(type, 16)
      } else {
        drawBars(0)
      }
    }
    function drawBars(n) {
      if (n < bars.length) {
        bars[n].style.transition = 'opacity 160ms steps(2,end)'
        bars[n].style.opacity = '1'
        setTimeout(function () {
          drawBars(n + 1)
        }, 130)
      } else {
        setTimeout(function () {
          el.style.transition = 'opacity 380ms ease'
          el.style.opacity = '0'
          setTimeout(function () {
            root.removeAttribute('data-booting')
            try {
              sessionStorage.setItem('eoa-booted', '1')
            } catch (e) {}
            done()
          }, 380)
        }, 200)
      }
    }
    type()
  }

  /* ---- ACT 1 · the hero cursor -------------------------------------------
     A block cursor blinks on row 1, fails to fill it, moves to row 2, and so on. After
     row 4 the verdict appears. Runs once. Never loops — a loop is ambience, and ambience
     is decoration.

     Stepped, never eased: an eased curve reads as designed, a mechanical counter reads as
     instrumentation, and that distinction is the reason motion is allowed here at all. */
  function heroCursor() {
    var verdict = document.querySelector('[data-verdict]')
    var rows = document.querySelectorAll('[data-blank-form] [data-row]')
    var reveal = function (el) {
      if (el) el.classList.add('is-on')
    }

    if (reduce || !rows.length) return reveal(verdict)

    var i = 0
    var step = function () {
      for (var k = 0; k < rows.length; k++) rows[k].classList.remove('is-trying')
      if (i < rows.length) {
        rows[i].classList.add('is-trying')
        i++
        setTimeout(step, 900)
      } else {
        reveal(verdict)
      }
    }
    setTimeout(step, 420)
  }

  /* ---- ACT 2 · section reveals -------------------------------------------
     Elements arrive as they enter. One observer for the page, disconnected per element
     after it fires, so nothing keeps observing what it has already revealed. */
  function reveals() {
    var items = document.querySelectorAll('[data-animate]:not([data-verdict])')
    if (!items.length) return
    if (reduce || !('IntersectionObserver' in window)) {
      for (var i = 0; i < items.length; i++) items[i].classList.add('is-on')
      return
    }

    /* FAILSAFE. If the observer never fires — a headless capture that paints the full page
       without scrolling, a browser quirk, an element in a container that never intersects —
       the content would stay hidden forever. Permanently invisible content is exactly the
       defect this architecture exists to prevent, so nothing may depend on an event that
       might not arrive. */
    setTimeout(function () {
      for (var f = 0; f < items.length; f++) items[f].classList.add('is-on')
    }, 3000)
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return
          var d = Number(e.target.dataset.animateDelay || 0)
          setTimeout(function () {
            e.target.classList.add('is-on')
          }, d)
          io.unobserve(e.target)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -8% 0px' },
    )
    for (var j = 0; j < items.length; j++) io.observe(items[j])
  }

  /* ---- ACT 3 · the dispersion draw ---------------------------------------
     Lines land one at a time when the plot enters view: observations arriving, which is a
     real thing changing. Held on completion, never replayed. */
  function askForm() {
    var form = document.querySelector('[data-ask]')
    if (!form) return
    var loaded = Date.now()
    var t = form.querySelector('[data-ask-time]')
    var path = form.querySelector('[data-ask-path]')
    var msg = document.querySelector('[data-ask-msg]')
    if (path) path.value = location.pathname
    form.addEventListener('submit', function (ev) {
      if (t) t.value = String(Date.now() - loaded)
      var email = (form.email.value || '').trim()
      if (email.indexOf('@') === -1) {
        ev.preventDefault()
        if (msg) msg.textContent = 'That address is missing an @.'
        form.email.focus()
      }
    })
  }

  askForm()
  boot(function () {
    heroCursor()
    reveals()
  })
})()
