#!/usr/bin/env node
/* Copies the capture evidence into public/ so /method can link to it.

   BUILD.md §9.4 requires /method to carry "links to the evidence screenshots". A claim
   whose workings are on someone's laptop is not checkable, and checkable is the entire
   product. The originals in data/evidence/ are the immutable record; these are the
   published copies, downscaled so 23 MB of full-page captures does not become 23 MB of
   deploy. Nothing on any page loads them — they are linked, not embedded. */
import { readdirSync, mkdirSync, copyFileSync, statSync, existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

// Full-page pricing captures are genuinely enormous; Pillow's decompression-bomb guard is
// aimed at hostile input, and these are our own screenshots.
process.env.PYTHONWARNINGS = 'ignore'

const src = 'data/evidence'
const dst = 'public/evidence'
if (!existsSync(src)) process.exit(0)
if (existsSync(dst)) rmSync(dst, { recursive: true })

let before = 0
let after = 0
let n = 0
for (const day of readdirSync(src)) {
  const inDir = join(src, day)
  if (!statSync(inDir).isDirectory()) continue
  const outDir = join(dst, day)
  mkdirSync(outDir, { recursive: true })
  for (const f of readdirSync(inDir)) {
    const a = join(inDir, f)
    // Screenshots publish as JPEG: PNG ignores a quality setting, and a full-page capture
    // re-saved as PNG comes out LARGER, not smaller. The immutable original in data/ stays
    // PNG; this is the readable copy.
    const b = join(outDir, f.endsWith('.png') ? f.replace(/\.png$/, '.jpg') : f)
    before += statSync(a).size
    if (f.endsWith('.png')) {
      // Downscale to 1000px wide and quantise. The evidence has to be READABLE, not
      // pixel-exact — a reader is checking that the rate on the page is the rate we
      // recorded, and the original stays in data/ either way.
      execFileSync('python3', [
        '-c',
        `from PIL import Image
Image.MAX_IMAGE_PIXELS = None
im = Image.open(${JSON.stringify(a)}).convert('RGB')
w, h = im.size
# JPEG caps either dimension at 65500, and a full-page capture of a long price list can
# be 100k pixels tall. Scale to satisfy BOTH constraints rather than cropping — cropping
# an evidence artefact is how you lose the row the claim depends on.
s = min(1000 / w, 60000 / h, 1.0)
if s < 1.0:
    im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
im.save(${JSON.stringify(b)}, 'JPEG', optimize=True, quality=70, progressive=True)`,
      ])
    } else {
      copyFileSync(a, b)
    }
    after += statSync(b).size
    n++
  }
}
console.log(
  `  publish-evidence: ${n} artefacts, ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`,
)
