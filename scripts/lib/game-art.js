// Steam games whose library pictures are missing, and pictures for them and for RA games from SteamGridDB. Used by the admin (Art) and
// scripts/art-focus.js. Old games never got the hero (library_hero.jpg), the portrait cover and the logo Steam's library asks
// for: 106 of 720 on 2026-12-27, all of them with a store banner.
const sharp = require('sharp');

const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';
const FILES = { hero: 'library_hero.jpg', cover: 'library_600x900.jpg', logo: 'logo.png' };
const MOVED = { hero: 'heroUrl', cover: 'coverUrl', logo: 'logoUrl' };   // found by the pipeline at another address
const BLANK_BYTES = 3000;      // a plain grey picture (scripts/steam-pipeline.js has the same rule)
const HEAVY_BYTES = 1.5e6;     // SteamGridDB originals go up to 13 MB, and a phone loads the full hero

// Runs `fn` over a list, `n` at a time
async function pool(list, n, fn) {
    let i = 0; const out = [];
    await Promise.all(Array.from({ length: Math.min(n, list.length) }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]); } }));
    return out;
}
const head = async url => {
    for (let t = 0; t < 3; t++) try { return await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) }); } catch { /* again */ }
    return null;
};

// Which of the three a game lacks; null when Steam didn't answer. `d`: its entry in the games index
async function gapsOf(id, d = {}) {
    const miss = [];
    for (const k of Object.keys(FILES)) {
        const moved = d[MOVED[k]];
        if (moved && !/(^|\/)portrait\.png/.test(moved)) continue;   // portrait.png: Steam's own stand-in, not a cover
        const r = await head(`${CDN}/${id}/${FILES[k]}`);
        if (!r || (!r.ok && r.status !== 404 && r.status !== 403)) return null;
        if (!r.ok || (k !== 'logo' && Number(r.headers.get('content-length') ?? BLANK_BYTES) < BLANK_BYTES)) miss.push(k);
    }
    return miss;
}

const load = async url => {
    const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return Buffer.from(await r.arrayBuffer());
};

// Where a phone crops a hero to its own width: a CSS object-position (the crop with the most detail, the middle slightly
// preferred: artFocus in assets/art-tools.js). SteamGridDB sends no CORS, so the pages can't work it out themselves
const SHAPE = 1.1, H = 62;   // width / height of the stage on a phone (450 / 392 to 450 / 500); the copy it reads is 62px high
async function focusOf(url) {
    const { data: d, info: { width: W, channels: n } } = await sharp(await load(url)).flatten({ background: '#171a21' }).resize({ height: H }).raw().toBuffer({ resolveWithObject: true });
    const at = (a, b) => { const k = (b * W + a) * n; return n < 3 ? d[k] * 3 : d[k] + d[k + 1] + d[k + 2]; }, sum = [0];
    for (let a = 0; a < W; a++) { let e = 0; for (let b = 0; b < H; b++) e += (a ? Math.abs(at(a, b) - at(a - 1, b)) : 0) + (b ? Math.abs(at(a, b) - at(a, b - 1)) : 0); sum.push(sum[a] + e); }
    const w = Math.min(W, Math.round(H * SHAPE)); let best = -1, l = 0;
    for (let a = 0; a <= W - w; a++) { const v = (sum[a + w] - sum[a]) * (1 - .5 * Math.abs((a + w / 2) / W - .5)); if (v > best) { best = v; l = a; } }
    return W > w ? `${Math.round(100 * l / (W - w))}%` : '50%';
}

// A logo that reads on the dark pages: see-through, and its lettering not near black on average (loadLogo in assets/art-tools.js)
async function readable(url) {
    const { data: d, info: { width: W, height: Hh } } = await sharp(await load(url)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let n = 0, lum = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 120) { n++; lum += .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]; }
    return n > 0 && n < .95 * W * Hh && lum / n >= 59;
}

const keep = x => ({ id: x.id, url: x.url, thumb: x.thumb, width: x.width, height: x.height });
// A square logo comes last: for a PlayStation game it is often a photo of the disc
const square = x => x.width < x.height * 1.15;
// "Fill the gaps": SteamGridDB's own order, English first, with the ones that wouldn't work passed over. `art`: { heroes, covers,
// grids, logos } from lib/steamgriddb.js. A kind with nothing fitting is left out
async function suggest(miss, art) {
    const out = {}, en = l => [...l].sort((a, b) => (b.language === 'en') - (a.language === 'en'));
    if (miss.includes('hero')) {
        const l = art.heroes.filter(x => !['blurred', 'material'].includes(x.style)).slice(0, 5);
        const size = await pool(l, 5, async x => Number((await head(x.url))?.headers.get('content-length')) || Infinity);
        const x = l.find((_, i) => size[i] <= HEAVY_BYTES) ?? l[size.indexOf(Math.min(...size))];
        if (x) out.hero = { ...keep(x), focus: await focusOf(x.thumb ?? x.url).catch(() => '50%') };
    }
    if (miss.includes('cover')) { const x = en(art.covers).find(x => x.style !== 'no_logo') ?? art.covers[0]; if (x) out.cover = keep(x); }
    // The wide banner (RA games: rows, tiles, Playing), with the game's name on it
    if (miss.includes('grid')) { const x = en(art.grids).find(x => x.style !== 'no_logo') ?? art.grids[0]; if (x) out.grid = keep(x); }
    if (miss.includes('logo')) for (const x of en(art.logos).sort((a, b) => square(a) - square(b) || (b.language === 'en') - (a.language === 'en') || (b.style === 'official') - (a.style === 'official')).slice(0, 6))
        if (await readable(x.thumb ?? x.url).catch(() => false)) { out.logo = keep(x); break; }
    return out;
}

// The SteamGridDB game an RA game is, out of the results of a search by its name (RA has no id SteamGridDB knows): only one with
// exactly that name, the closest in year, and at most 6 years off (ports). A hack, homebrew or prototype shares its name with
// another game more often than not ("2048"), so those are left to a pick by hand
const MADE = ['Arduboy', 'WASM-4', 'Uzebox', 'Standalone'], plain = s => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');
const raBase = t => t.replace(/\s*\[Subset[^\]]*\]\s*$/, '').trim();
function raMatch(g, results) {
    if (/^~/.test(g.title) || MADE.includes(g.consoleName)) return null;
    const name = plain(raBase(g.title)), year = Number(String(g.released ?? '').slice(0, 4)) || null, off = r => r.year && year ? Math.abs(r.year - year) : 0;
    return results.filter(r => plain(r.name) === name && off(r) <= 6).sort((a, b) => off(a) - off(b))[0] ?? null;
}

module.exports = { pool, gapsOf, focusOf, suggest, raBase, raMatch };
