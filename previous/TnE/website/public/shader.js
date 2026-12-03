/* HERO FIELD — a WebGL dot-grid lattice behind the masthead.
 *
 * PROVENANCE. The fragment shader below is adapted from Paper Shaders
 * (https://shaders.paper.design/dot-grid), licensed under Apache-2.0, by way of the
 * 21st.dev Shader Builder. The GLSL is kept verbatim so the attribution is honest and the
 * numerics stay as their authors tuned them. What is rewritten is the wrapper: the
 * catalogue ships a React client component, and this build strips the React runtime after
 * export, so the useRef/useEffect shell is replaced with plain DOM. No npm dependency is
 * added, nothing is fetched from a CDN, and script-src 'self' still holds.
 *
 * WHY THIS ONE. A lattice is the right family for a page about capacity: it reads as a
 * field of discrete units, which is what a GPU-hour is. The aurora, plasma and mesh-drift
 * shaders in the same catalogue are the AI-startup fingerprint BUILD.md §1.5 puts first on
 * its forbidden list, and they were not close calls.
 *
 * RECOLOURED to the site's own tokens — ground, deep accent, accent, near-white — and
 * detuned hard: slower, calmer, darker, with the vignette raised so display type sits on a
 * ground that is nearly black at the edges. The cyan palette it shipped with was one notch
 * from the crypto register this whole project exists to be distinguishable from.
 *
 * DEGRADES TO NOTHING. No JS, no WebGL, or prefers-reduced-motion: the canvas is never
 * initialised and the CSS gradient underneath it is what you see. The hero is complete
 * without this file.
 */
;(function () {
  'use strict'

  var VERT = 'attribute vec2 a_position;\nvoid main() {\n  gl_Position = vec4(a_position, 0.0, 1.0);\n}'

  var FRAG = [
'#ifdef GL_FRAGMENT_PRECISION_HIGH',
'precision highp float;',
'#else',
'precision mediump float;',
'#endif',
'uniform vec3 u_colors[8];',
'uniform vec4 u_scene;',
'uniform vec4 u_shape;',
'uniform vec4 u_surface;',
'uniform vec4 u_finish;',
'uniform vec4 u_transform;',
'uniform vec4 u_space;',
'uniform vec4 u_cursor;',
'#define u_resolution u_scene.xy',
'#define u_time u_scene.z',
'#define u_colorCount u_scene.w',
'#define u_scale u_shape.x',
'#define u_intensity u_shape.y',
'#define u_paramA u_shape.z',
'#define u_warp u_shape.w',
'#define u_detail u_surface.x',
'#define u_contrast u_surface.y',
'#define u_brightness u_surface.z',
'#define u_saturation u_surface.w',
'#define u_hue u_finish.x',
'#define u_vignette u_finish.y',
'#define u_blur u_finish.z',
'#define u_grain u_finish.w',
'#ifdef GL_FRAGMENT_PRECISION_HIGH',
'#define u_seed u_transform.x',
'#else',
'#define u_seed mod(u_transform.x, 31.0)',
'#endif',
'#define u_rotate u_transform.y',
'#define u_drift u_transform.z',
'#define u_oklab u_transform.w',
'#define u_offset u_space.xy',
'#define u_mouse u_space.zw',
'#define u_cursorPresence u_cursor.x',
'#define u_cursorEffect u_cursor.y',
'#define u_cursorStrength u_cursor.z',
'#define u_cursorRadius u_cursor.w',
'float hash21(vec2 p) {',
'#ifndef GL_FRAGMENT_PRECISION_HIGH',
'  p = mod(p, 31.0);',
'#endif',
'  p = fract(p * vec2(234.34, 435.345));',
'  p += dot(p, p + 34.23);',
'  return fract(p.x * p.y);',
'}',
'float grainHash(vec2 p) {',
'  vec3 p3 = fract(vec3(p.xyx) * 0.1031);',
'  p3 += dot(p3, p3.yzx + 33.33);',
'  return fract((p3.x + p3.y) * p3.z);',
'}',
'vec2 hash22(vec2 p) {',
'#ifndef GL_FRAGMENT_PRECISION_HIGH',
'  p = mod(p, 31.0);',
'#endif',
'  float n = sin(dot(p, vec2(41.0, 289.0)));',
'  return fract(vec2(15731.743, 7892.321) * n);',
'}',
'float noise(vec2 p) {',
'  vec2 i = floor(p);',
'  vec2 f = fract(p);',
'  vec2 u = f * f * (3.0 - 2.0 * f);',
'  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),',
'    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);',
'}',
'float fbm(vec2 p) {',
'  float v = 0.0; float a = 0.5;',
'  for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + vec2(17.0, 9.2); a *= 0.5; }',
'  return v;',
'}',
'vec3 srgbToLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }',
'vec3 linearToSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }',
'vec3 linToOklab(vec3 c) {',
'  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;',
'  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;',
'  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;',
'  l = pow(max(l, 0.0), 1.0 / 3.0); m = pow(max(m, 0.0), 1.0 / 3.0); s = pow(max(s, 0.0), 1.0 / 3.0);',
'  return vec3(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,',
'    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,',
'    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);',
'}',
'vec3 oklabToLin(vec3 c) {',
'  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;',
'  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;',
'  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;',
'  l = l * l * l; m = m * m * m; s = s * s * s;',
'  return vec3(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,',
'    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,',
'    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);',
'}',
'vec3 mixColour(vec3 a, vec3 b, float t) {',
'  if (u_oklab > 0.5) { vec3 la = linToOklab(srgbToLinear(a)); vec3 lb = linToOklab(srgbToLinear(b));',
'    return clamp(linearToSrgb(oklabToLin(mix(la, lb, t))), 0.0, 1.0); }',
'  return mix(a, b, t);',
'}',
'vec3 palette(float x) {',
'  float n = max(u_colorCount - 1.0, 1.0);',
'  float f = clamp(x, 0.0, 1.0) * n;',
'  vec3 col = u_colors[0];',
'  for (int i = 0; i < 7; i++) {',
'    if (float(i) < n) col = mixColour(col, u_colors[i + 1], smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));',
'  }',
'  return col;',
'}',
'vec3 hueRotate(vec3 col, float a) {',
'  const mat3 toYIQ = mat3(0.299, 0.596, 0.211, 0.587, -0.274, -0.523, 0.114, -0.322, 0.312);',
'  const mat3 toRGB = mat3(1.0, 1.0, 1.0, 0.956, -0.272, -1.106, 0.621, -0.647, 1.703);',
'  vec3 yiq = toYIQ * col; float ca = cos(a), sa = sin(a);',
'  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);',
'  return toRGB * yiq;',
'}',
'vec3 shade(vec2 uv, vec2 p, float t) {',
'  float cells = 8.0 + u_intensity * 25.0;',
'  vec2 grid = p * cells;',
'  vec2 id = floor(grid);',
'  vec2 local = fract(grid) - 0.5;',
'  vec2 shift = (hash22(id + u_seed) - 0.5) * u_intensity * 0.35;',
'  float wave = 0.5 + 0.5 * sin(id.x * 0.6 + id.y * 0.4 + t);',
'  float radius = mix(0.08, 0.42, u_paramA) * mix(0.55, 1.0, wave);',
'  float dotMask = 1.0 - smoothstep(radius * 0.75, radius, length(local - shift));',
'  return mix(u_colors[0], palette(wave), dotMask);',
'}',
'void main() {',
'  vec2 uv = gl_FragCoord.xy / u_resolution.xy;',
'  vec2 screenUv = uv;',
'  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.x, u_resolution.y);',
'  float cursorMask = 0.0;',
'  if (u_cursorPresence > 0.001) {',
'    vec2 cursor = (0.5 * u_mouse * u_resolution.xy) / min(u_resolution.x, u_resolution.y);',
'    vec2 cursorDelta = p - cursor;',
'    if (u_cursorEffect < 0.5) { p += cursor * u_cursorPresence * u_cursorStrength * 0.55; }',
'    else {',
'      float cursorDistance = length(cursorDelta);',
'      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);',
'      cursorMask = u_cursorPresence * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));',
'      if (u_cursorEffect < 1.5) { p -= cursorDirection * cursorMask * u_cursorStrength * 0.24; }',
'      else if (u_cursorEffect < 2.5) {',
'        float cursorAngle = cursorMask * u_cursorStrength * 2.2;',
'        float cc = cos(cursorAngle), cs = sin(cursorAngle);',
'        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;',
'      } else if (u_cursorEffect < 3.5) {',
'        float ripple = sin(cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);',
'        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;',
'      }',
'    }',
'  }',
'  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;',
'  p *= u_scale;',
'  if (abs(u_rotate) > 0.0001) { float cr = cos(u_rotate), sr = sin(u_rotate); p = mat2(cr, -sr, sr, cr) * p; }',
'  p += u_offset;',
'  if (u_drift > 0.0001) p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));',
'  if (u_warp > 0.0) { p += u_warp * (vec2(fbm(p * u_detail + u_seed), fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5); }',
'  vec3 col;',
'  if (u_blur > 0.0) {',
'    float e = u_blur; float pe = e * u_scale;',
'    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;',
'    col  = shade(uv, p, u_time) * 0.36;',
'    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;',
'    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;',
'    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;',
'    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;',
'  } else { col = shade(uv, p, u_time); }',
'  if (abs(u_contrast - 1.0) > 0.0001) col = (col - 0.5) * u_contrast + 0.5;',
'  if (abs(u_saturation - 1.0) > 0.0001) { float luma = dot(col, vec3(0.299, 0.587, 0.114)); col = mix(vec3(luma), col, u_saturation); }',
'  if (abs(u_hue) > 0.0001) col = hueRotate(col, u_hue);',
'  if (abs(u_brightness) > 0.0001) col += u_brightness;',
'  if (u_vignette > 0.0001) { float vd = length(screenUv - 0.5) * 1.41421356; col *= 1.0 - u_vignette * smoothstep(0.28, 1.0, vd); }',
'  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5) col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;',
'  if (u_grain > 0.0001) col += (grainHash(gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;',
'  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
'}'].join('\n')

  /* Detuned from the catalogue recipe. Slower (timeScale -0.575 -> -0.20), calmer
     (saturation 1.38 -> 1.02), darker (brightness -0.07 -> -0.15), and a heavier vignette
     (0.41 -> 0.66) so the display type at the centre sits on near-black. Recoloured to the
     site's ground, deep accent, accent and a near-white highlight. */
  var U = {
    colors: [
      [0.0392, 0.0588, 0.0706], // #0a0f12  ground, slightly under --color-bg
      [0.0863, 0.2510, 0.3529], // #16405a  deep accent
      [0.4353, 0.7020, 0.8392], // #6fb3d6  --color-accent, dark theme
      [0.8392, 0.9216, 0.9686], // #d6ebf7  highlight
      [0.8392, 0.9216, 0.9686], [0.8392, 0.9216, 0.9686],
      [0.8392, 0.9216, 0.9686], [0.8392, 0.9216, 0.9686],
    ],
    colorCount: 4, scale: 1.26, intensity: 0.35, paramA: 0.3, warp: 0,
    detail: 1.824, contrast: 1.14, brightness: -0.15, saturation: 1.02,
    /* blur:0 and oklab:0 are PERFORMANCE decisions with a measured cause. The recipe
       shipped with a 5-tap blur (five shade() evaluations per fragment) and OKLab palette
       mixing (seven sRGB->linear->OKLab->back conversions per fragment, each with three
       pow() calls). Together, at two megapixels, that starved the main thread badly enough
       that the boot typewriter managed six characters in three and a half seconds. In
       sRGB, with one tap, these four hues interpolate indistinguishably. */
    hue: 0, vignette: 0.66, blur: 0, grain: 0.05,
    seed: 3185, rotate: 0, offsetX: -0.09, offsetY: 0.1, drift: 0.06,
    cursorEnabled: true, cursorEffect: 1, cursorStrength: 0.34, cursorRadius: 0.52,
    oklab: 0, timeScale: -0.2,
  }

  function init(canvas) {
    var gl = canvas.getContext('webgl', { antialias: false })
    if (!gl) return

    /* SOFTWARE RENDERING IS A HARD NO, decided before a single frame rather than after
       sixteen. A getContext('webgl') that succeeds says nothing about whether there is a
       GPU behind it: headless Chrome, VMs, machines with blocklisted drivers and browsers
       with acceleration disabled all hand back a context backed by SwiftShader or llvmpipe,
       which rasterises every fragment on the CPU. A full-viewport shader there does not
       merely run slowly, it takes the main thread — measured here as the boot typewriter
       managing six characters in three and a half seconds, and as the hero cursor act
       missing its cue. The watchdog below still exists as a backstop for slow GPUs; this
       check is for the case where there is no GPU at all. */
    var dbg = gl.getExtension('WEBGL_debug_renderer_info')
    var renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : ''
    if (/swiftshader|llvmpipe|software|basic render|microsoft basic/i.test(renderer)) return

    function compile(type, src) {
      var s = gl.createShader(type)
      gl.shaderSource(s, src)
      gl.compileShader(s)
      return s
    }
    var program = gl.createProgram()
    var vs = compile(gl.VERTEX_SHADER, VERT)
    var fs = compile(gl.FRAGMENT_SHADER, FRAG)
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    gl.useProgram(program)

    var buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    var loc = gl.getAttribLocation(program, 'a_position')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)

    function u(n) { return gl.getUniformLocation(program, n) }
    var uni = {
      colors: u('u_colors'), scene: u('u_scene'), shape: u('u_shape'),
      surface: u('u_surface'), finish: u('u_finish'), transform: u('u_transform'),
      space: u('u_space'), cursor: u('u_cursor'),
    }
    var flat = []
    for (var i = 0; i < U.colors.length; i++) flat.push(U.colors[i][0], U.colors[i][1], U.colors[i][2])
    gl.uniform3fv(uni.colors, new Float32Array(flat))
    gl.uniform4f(uni.shape, U.scale, U.intensity, U.paramA, U.warp)
    gl.uniform4f(uni.surface, U.detail, U.contrast, U.brightness, U.saturation)
    gl.uniform4f(uni.finish, U.hue, U.vignette, U.blur, U.grain)
    gl.uniform4f(uni.transform, U.seed, U.rotate, U.drift, U.oklab)

    var targetX = 0, targetY = 0, targetPresence = 0
    var mouseX = 0, mouseY = 0, presence = 0
    var pointerKnown = false, pcx = 0, pcy = 0
    var bounds = canvas.getBoundingClientRect()
    var raf = 0, lastNow = null, dead = false
    var visible = document.visibilityState === 'visible'
    var inView = true
    var start = performance.now()

    function resize() {
      /* DPR capped at 2 and the pixel count capped at 2 megapixels. A full-viewport
         fragment shader on a 6K display is otherwise the whole frame budget. */
      /* 1.5x DPR and a 1.1-megapixel ceiling. A dot lattice has no fine detail to lose
         and the browser's own bilinear upscale is free; the fragment count is not. */
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      var rw = Math.max(1, Math.round(bounds.width * dpr))
      var rh = Math.max(1, Math.round(bounds.height * dpr))
      var k = Math.min(1, Math.sqrt(1100000 / Math.max(1, rw * rh)))
      var w = Math.max(1, Math.round(rw * k))
      var h = Math.max(1, Math.round(rh * k))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
        gl.viewport(0, 0, w, h)
      }
    }
    function request() { if (!dead && visible && inView && raf === 0) raf = requestAnimationFrame(render) }

    function updatePointer() {
      if (!pointerKnown || bounds.width === 0 || bounds.height === 0) return
      var inside = pcx >= bounds.left && pcx <= bounds.right && pcy >= bounds.top && pcy <= bounds.bottom
      if (!inside) { targetPresence = 0; request(); return }
      var nx = ((pcx - bounds.left) / bounds.width) * 2 - 1
      var ny = -(((pcy - bounds.top) / bounds.height) * 2 - 1)
      if (targetPresence === 0 && presence < 0.01) { mouseX = nx; mouseY = ny }
      targetX = nx; targetY = ny; targetPresence = 1
      request()
    }
    function onMove(e) { pointerKnown = true; pcx = e.clientX; pcy = e.clientY; bounds = canvas.getBoundingClientRect(); updatePointer() }
    function onLeave() { pointerKnown = false; targetPresence = 0; request() }
    function onLayout() { bounds = canvas.getBoundingClientRect(); resize(); updatePointer(); request() }

    window.addEventListener('resize', onLayout)
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointercancel', onLeave)
    window.addEventListener('scroll', onLayout, true)
    window.addEventListener('blur', onLeave)
    document.documentElement.addEventListener('pointerleave', onLeave)

    new ResizeObserver(onLayout).observe(canvas)
    new IntersectionObserver(function (es) {
      inView = es[0] ? es[0].isIntersecting : true
      if (inView) request()
      else if (raf !== 0) { cancelAnimationFrame(raf); raf = 0; lastNow = null }
    }).observe(canvas)
    document.addEventListener('visibilitychange', function () {
      visible = document.visibilityState === 'visible'
      if (visible) request()
      else if (raf !== 0) { cancelAnimationFrame(raf); raf = 0; lastNow = null }
    })

    /* THE WATCHDOG. A full-viewport fragment shader is the one thing on this page that can
       be arbitrarily slow on hardware I cannot see — an old integrated GPU, a VM, a browser
       that has fallen back to software rendering. Rather than assume, measure: sample the
       first frames and if the machine cannot hold roughly 30fps, tear the whole thing down
       and let the CSS scrim be the hero. It was designed to carry that job alone anyway. */
    var samples = []
    var warm = 0
    function giveUp() {
      dead = true
      canvas.classList.remove('is-live')
      if (raf !== 0) { cancelAnimationFrame(raf); raf = 0 }
      gl.deleteBuffer(buf)
      gl.deleteProgram(program)
      var lose = gl.getExtension('WEBGL_lose_context')
      if (lose) lose.loseContext()
      canvas.width = 1
      canvas.height = 1
    }

    function render(now) {
      raf = 0
      if (dead || !visible || !inView) return
      /* Frames 5..16 only. The first frames after a shader link include compile, first
         upload and layout, and judging a machine on those would retire the lattice on
         hardware that runs it perfectly. Median > 34ms (below ~29fps) is the bar. */
      if (lastNow !== null) {
        warm++
        if (warm > 4 && samples.length < 12) {
          samples.push(now - lastNow)
          if (samples.length === 12) {
            var sorted = samples.slice().sort(function (a, b) { return a - b })
            if (sorted[6] > 34) { giveUp(); return }
          }
        }
      }
      var dt = lastNow === null ? 0 : Math.min((now - lastNow) / 1000, 0.1)
      lastNow = now
      var follow = 1 - Math.exp(-12 * dt)
      mouseX += (targetX - mouseX) * follow
      mouseY += (targetY - mouseY) * follow
      presence += (targetPresence - presence) * follow
      resize()
      gl.uniform4f(uni.scene, canvas.width, canvas.height, ((now - start) / 1000) * U.timeScale, U.colorCount)
      gl.uniform4f(uni.space, U.offsetX, U.offsetY, mouseX, mouseY)
      gl.uniform4f(uni.cursor, presence, U.cursorEffect, U.cursorStrength, U.cursorRadius)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      request()
    }

    onLayout()
    // The canvas is server-rendered transparent; it fades in only once the first frame
    // exists, so a failed context or a slow compile never shows a black rectangle.
    canvas.classList.add('is-live')
    request()
  }

  function boot() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    var c = document.querySelector('[data-shader]')
    if (!c) return
    /* Act 0 owns the first second. Compiling and running a fragment shader underneath a
       16ms-per-character typewriter is how that sequence ended up taking twenty seconds —
       so the lattice waits for the curtain to lift, then starts. */
    var el = document.documentElement
    if (!el.hasAttribute('data-booting')) { init(c); return }
    var obs = new MutationObserver(function () {
      if (!el.hasAttribute('data-booting')) { obs.disconnect(); init(c) }
    })
    obs.observe(el, { attributes: true, attributeFilter: ['data-booting'] })
    // A curtain that never lifts must not strand the hero without its background.
    setTimeout(function () { obs.disconnect(); if (!c.classList.contains('is-live')) init(c) }, 4000)
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
