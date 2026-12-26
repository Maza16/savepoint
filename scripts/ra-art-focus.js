#!/usr/bin/env node
// Which part of a picked RA hero (data/ra/art.json) to keep when a phone crops it to its own width: `hero.focus`, a CSS
// object-position. The site works this out in the browser for Steam and Xbox art (artFocus in assets/art-tools.js, the same
// rule: the crop with the most detail, the middle slightly preferred), but SteamGridDB sends no CORS, so a page can't read
// these pictures. Only fills picks that have none (--all: every pick). The admin runs it when RA Art is saved.
// Needs the `sharp` dev dependency: node scripts/ra-art-focus.js [--all]
const fs = require('fs'), path = require('path'), sharp = require('sharp');
const FILE = path.join(__dirname, '../data/ra/art.json');
const SHAPE = 1.1;   // width / height of the stage on a phone (450 / 392 to 450 / 500)
const H = 62;

async function focusOf(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const { data: d, info: { width: W, channels: n } } = await sharp(Buffer.from(await r.arrayBuffer())).flatten({ background: '#171a21' }).resize({ height: H }).raw().toBuffer({ resolveWithObject: true });
    const at = (a, b) => { const k = (b * W + a) * n; return n < 3 ? d[k] * 3 : d[k] + d[k + 1] + d[k + 2]; }, sum = [0];
    for (let a = 0; a < W; a++) { let e = 0; for (let b = 0; b < H; b++) e += (a ? Math.abs(at(a, b) - at(a - 1, b)) : 0) + (b ? Math.abs(at(a, b) - at(a, b - 1)) : 0); sum.push(sum[a] + e); }
    const w = Math.min(W, Math.round(H * SHAPE)); let best = -1, l = 0;
    for (let a = 0; a <= W - w; a++) { const v = (sum[a + w] - sum[a]) * (1 - .5 * Math.abs((a + w / 2) / W - .5)); if (v > best) { best = v; l = a; } }
    return W > w ? `${Math.round(100 * l / (W - w))}%` : '50%';
}

(async () => {
    const all = process.argv.includes('--all'), found = {};
    const todo = Object.entries(JSON.parse(fs.readFileSync(FILE, 'utf8')).games ?? {}).filter(([, g]) => g.hero?.url && (all || !g.hero.focus));
    for (let i = 0; i < todo.length; i += 6) await Promise.all(todo.slice(i, i + 6).map(async ([id, g]) => {
        try { found[id] = { url: g.hero.url, focus: await focusOf(g.hero.thumb ?? g.hero.url) }; } catch (e) { console.warn(`${id} ${g.sgdbName}: ${e.message}`); }
    }));
    // Read again before writing: the admin may have saved in the meantime
    const art = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const [id, f] of Object.entries(found)) if (art.games[id]?.hero?.url === f.url) art.games[id].hero.focus = f.focus;
    if (Object.keys(found).length) fs.writeFileSync(FILE, JSON.stringify(art, null, 2) + '\n');
    console.log(`${Object.keys(found).length} of ${todo.length} heroes got a focus`);
})();
