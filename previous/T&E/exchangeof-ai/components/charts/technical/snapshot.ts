/* Save image and Copy image (spec §1.5, §3.3.10, C14). The chart as drawn (`takeScreenshot`), with
   a 28 px footer painted in the resolved foreground on the resolved background carrying the stamp:
   "{code} · {method} · published {date} · Licensed to {org}" — the code, the methodology version
   and the published stamp of the last visible day, and the licensee's own organisation.

   Nothing is uploaded and no clock is read: the blob goes to a local download
   (`<code>_<last day>.png`, an object URL revoked at once) or to the clipboard. The caller decides
   whether a snapshot is allowed at all (licensees only, never with an index-staff layer). */

export type StampTheme = { background: string; foreground: string; sans: string }

const FOOTER = 28

/** The screenshot with its stamp, as a PNG blob (null when the browser cannot encode one). */
export function stampedBlob(shot: HTMLCanvasElement, cssWidth: number, stamp: string, theme: StampTheme): Promise<Blob | null> {
  const ratio = cssWidth > 0 ? shot.width / cssWidth : 1
  const out = document.createElement('canvas')
  out.width = shot.width
  out.height = shot.height + Math.round(FOOTER * ratio)
  const ctx = out.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  ctx.fillStyle = theme.background
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(shot, 0, 0)
  ctx.fillStyle = theme.foreground
  ctx.font = `${Math.round(12 * ratio)}px ${theme.sans}`
  ctx.textBaseline = 'middle'
  ctx.fillText(stamp, Math.round(12 * ratio), shot.height + Math.round((FOOTER / 2) * ratio))
  return new Promise((resolve) => out.toBlob((b) => resolve(b), 'image/png'))
}

/** A local download: an object URL, a transient <a download>, revoked at once. */
export function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // One task later: the download has started from the URL by then.
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** The image on the clipboard; false when the browser refuses (no ClipboardItem, no permission). */
export async function copyImage(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
    return true
  } catch {
    return false
  }
}

/** Plain text on the clipboard (Copy link, Copy this day's value). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
