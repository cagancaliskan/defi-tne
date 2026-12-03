import { pw, OUT, SP } from './lib';
import fs from 'fs';
// usage: sheet.ts <outName> <cols> <thumbW> <glob-prefix> [from] [to]
const [out, colsS, wS, prefix, from, to] = process.argv.slice(2);
const cols = +colsS, w = +wS, h = Math.round(w * 900 / 1440);
let files = fs.readdirSync(OUT + '/frames').filter(f => f.startsWith(prefix) && f.endsWith('.jpg')).sort();
if (from) files = files.filter(f => f >= prefix + from);
if (to) files = files.filter(f => f <= prefix + to);
const html = '<body style="margin:0;background:#444;display:grid;grid-template-columns:repeat(' + cols + ',' + w + 'px);gap:4px;padding:4px;font:12px monospace;color:#fff">' + files.map(f => '<div><img src="file://' + OUT + '/frames/' + f + '" width=' + w + ' height=' + h + '><br>' + f.replace(prefix, '').replace('.jpg', '') + '</div>').join('') + '</body>';
fs.writeFileSync(SP + '/sheets/_s.html', html);
(async () => {
  const b = await pw.chromium.launch({ headless: true });
  const p = await b.newPage({ viewport: { width: cols * (w + 4) + 8, height: 600 } });
  await p.goto('file://' + SP + '/sheets/_s.html'); await p.waitForTimeout(500);
  await p.screenshot({ path: SP + '/sheets/' + out + '.png', fullPage: true, type: 'png' });
  await b.close(); console.log(files.length, 'frames ->', out);
})();
