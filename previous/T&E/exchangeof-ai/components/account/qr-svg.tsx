/* <QrCode> — a QR code as one inline SVG (SECURITY-R1 SEC-011; the encoder is ./qr.ts).

   Drawn from the string in this process and handed to the page as markup: no <img>, no data
   URL fetched from anywhere, no third-party request (house rule 8). The `otpauth://` link it
   carries holds the TOTP secret, so it never leaves the page that received it.

   Dark modules on a light ground with a four-module quiet zone, whatever the theme: a camera
   reads a dark-on-light code, and many authenticator apps do not read an inverted one. Black
   and white are greys, not hues (tests/perimeter/no-coloured-edges.test.ts), and the square is
   content, not a container, so it carries no edge. `shape-rendering="crispEdges"` keeps the
   module boundaries sharp at any size.

   No 'use client': it has no state, so the wizard (a client component, because the secret
   exists only in the action's answer and is never stored) renders it in place. */
import { encodeQr } from './qr'

const QUIET = 4

export function QrCode({ value, label, size = 176 }: { value: string; label: string; size?: number }) {
  const qr = encodeQr(value)
  const dim = qr.size + QUIET * 2
  let d = ''
  for (let y = 0; y < qr.size; y++) {
    for (let x = 0; x < qr.size; x++) if (qr.modules[y][x]) d += `M${x + QUIET} ${y + QUIET}h1v1h-1z`
  }
  return (
    <svg
      role="img"
      aria-label={label}
      data-qr-version={qr.version}
      width={size}
      height={size}
      viewBox={`0 0 ${dim} ${dim}`}
      shapeRendering="crispEdges"
      className="block shrink-0"
    >
      <rect width={dim} height={dim} fill="white" />
      <path d={d} fill="black" />
    </svg>
  )
}
