#!/usr/bin/env node
// Memory Card: measures the pictures of every game the cards show, once per game → data/hub/recap-art.json (on the data branch).
// The pages only link pictures, so they need to know beforehand how large each one is, where its subject stands, which part of
// a logo file is the logo, and whether that logo reads on dark ground. Needs sharp. Run by fetch-data.yml after the pipelines:
//   node scripts/build-recap.js . --colours-only --keys <file>     the games, with their addresses
//   node scripts/recap-art.js <file> [--all]                        only the games that are new or whose addresses changed
// Per game: { sig, b: { u, w, h, x: [l, t, r, b], f, y?, kb, lite? }, g: { u, w, h, x, lum }, c: { u }, t: { u, f } }
//   b key art, x the part to use (0-1), f where the subject stands in it (0-1), lite a light copy of the same picture;
//   g the logo, w × h of its trimmed part; c the portrait cover; t the small picture for tiles. Nothing found: the piece is left out
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { focusOf, pool } = require('./lib/game-art');

const ROOT = path.resolve(__dirname, '..'), OUT = path.join(ROOT, 'data', 'hub', 'recap-art.json');
const read = (f, or) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8')); } catch { return or; } };
const [keysFile] = process.argv.slice(2).filter(a => !a.startsWith('--')), ALL = process.argv.includes('--all');
if (!keysFile) { console.error('usage: recap-art.js <keys file>'); process.exit(1); }
const need = JSON.parse(fs.readFileSync(keysFile, 'utf8'));
const old = read('data/hub/recap-art.json', {}).games ?? {}, picks = read('data/hub/recap-picks.json', {}).games ?? {};
const art = { ra: read('data/ra/art.json', {}).games ?? {}, steam: read('data/steam/art.json', {}).games ?? {} };
const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps';
const SMALL = 3000;             // Steam's plain grey stand-in for missing art is smaller than this
const r3 = v => Math.round(v * 1000) / 1000;

class Offline extends Error {}  // no answer: the game is tried again next time instead of being stored without the picture
const load = async url => {
    for (let t = 0; t < 3; t++) try {
        const r = await fetch(url, { signal: AbortSignal.timeout(40000) });
        if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); return b.length >= SMALL || !url.includes('steamstatic.com') ? b : null; }
        if (r.status < 500 && r.status !== 429) return null;
    } catch { /* again */ }
    throw new Offline(url);
};
const first = async urls => { for (const u of urls.filter(Boolean)) { const b = await load(u); if (b) try { const m = await sharp(b).metadata(); return { u, b, w: m.width, h: m.height }; } catch { /* not a picture */ } } return null; };

// The middle of the square with the most detail in the upper part (faces, not grass), the picture's own middle slightly preferred
async function subject(b) {
    const H = 62, { data: d, info: { width: W, channels: n } } = await sharp(b).flatten({ background: '#171a21' }).resize({ height: H }).raw().toBuffer({ resolveWithObject: true });
    const at = (x, y) => { const k = (y * W + x) * n; return n < 3 ? d[k] * 3 : d[k] + d[k + 1] + d[k + 2]; }, sum = [0];
    for (let x = 0; x < W; x++) { let e = 0; for (let y = 0; y < H * .8; y++) e += (x ? Math.abs(at(x, y) - at(x - 1, y)) : 0) + (y ? Math.abs(at(x, y) - at(x, y - 1)) : 0); sum.push(sum[x] + e); }
    const w = Math.min(W, H); let best = -1, l = 0;
    for (let x = 0; x <= W - w; x++) { const v = (sum[x + w] - sum[x]) * (1 - .4 * Math.abs((x + w / 2) / W - .5)); if (v > best) { best = v; l = x; } }
    return (l + w / 2) / W;
}
// The trimmed part of a logo and how light its lettering is (0-255); null when it isn't see-through
async function logo(l) {
    const { data: d, info: { width: W, height: H } } = await sharp(l.b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let a = W, b = H, c = 0, e = 0, n = 0, lum = 0, light = 0, all = 0;
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++, k += 4) {
        const o = d[k + 3]; if (o > 18) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > e) e = y; n++; }
        const v = .3 * d[k] + .59 * d[k + 1] + .11 * d[k + 2]; lum += v * o; all += o; if (v > 140) light += o;
    }
    const w = c - a + 1, h = e - b + 1;
    if (!n || w < 40 || h < 20 || n > .97 * w * h) return null;
    return { u: l.u, w, h, x: [r3(a / W), r3(b / H), r3((c + 1) / W), r3((e + 1) / H)], lum: Math.round(Math.max(lum / all, light / all > .3 ? 130 : 0)) };
}

function sources(k, g) {
    const [p, id] = k.split(':'), pick = art[p]?.[id] ?? {}, own = picks[k] ?? {}, w = (u, n) => u && u.includes('store-images') ? `${u}${u.includes('?') ? '&' : '?'}w=${n}` : u;
    const hero2 = g.heroUrl?.replace('library_hero.', 'library_hero_2x.');
    return {
        b: own.skip ? [] : [own.hero, pick.hero?.url, ...(p === 'steam' ? [`${CDN}/${id}/library_hero_2x.jpg`, hero2, g.heroUrl, `${CDN}/${id}/library_hero.jpg`] : p === 'xbox' ? [g.hero] : [])],
        g: g.subset ? [] : [pick.logo?.url, ...(p === 'steam' ? [`${CDN}/${id}/logo_2x.png`, `${CDN}/${id}/logo.png`, g.logoUrl] : [])],
        c: p === 'steam' ? [pick.cover?.url, g.coverUrl && !/portrait\.png/.test(g.coverUrl) ? g.coverUrl : null, `${CDN}/${id}/library_600x900_2x.jpg`] : p === 'xbox' ? [w(g.poster, 400)] : [],
        t: [pick.hero?.thumb, ...(p === 'steam' ? [g.heroUrl, `${CDN}/${id}/library_hero.jpg`, `${CDN}/${id}/capsule_616x353.jpg`, g.cover] : p === 'xbox' ? [w(g.hero, 720), w(g.poster, 400)] : [g.cover])],
        focus: pick.hero?.focus, own,
    };
}
// A light copy of the same picture, for a phone to start on: SteamGridDB's own small one, Steam's 1x, Xbox at 1280
const liteOf = u => /steamgriddb\.com\/hero\//.test(u) ? u.replace('/hero/', '/hero_thumb/').replace(/\.\w+$/, '.jpg') : u.includes('library_hero_2x.') ? u.replace('library_hero_2x.', 'library_hero.') : u.includes('store-images') ? `${u}${u.includes('?') ? '&' : '?'}w=1280` : null;

async function measure(k, g, sig) {
    const s = sources(k, g), out = { sig }, h = await first(s.b);
    if (h) {
        const { box, look, middle } = s.own;
        const b = out.b = { u: h.u, w: h.w, h: h.h };
        if (box) { b.x = box; b.f = look?.[0] ?? .5; if (look?.[1] != null) b.y = look[1]; }
        else {      // 1.4 : 1 round the subject
            const m = middle ?? await subject(h.b), w = Math.min(1, h.h * 1.4 / h.w), l = Math.max(0, Math.min(1 - w, m - w / 2));
            b.x = [r3(l), 0, r3(l + w), 1]; b.f = r3(Math.max(0, Math.min(1, (m - l) / w)));
        }
        b.kb = Math.round(h.b.length / 1024);
        const lite = liteOf(h.u); if (lite && b.kb > 350 && await load(lite)) b.lite = lite;
    }
    const l = await first(s.g), lg = l && await logo(l).catch(() => null); if (lg) out.g = lg;
    const c = await first(s.c); if (c && c.h > c.w) out.c = { u: c.u };
    const t = await first(s.t); if (t) out.t = { u: t.u, f: s.focus && t.u.includes('thumb') ? s.focus : t.w / t.h > 2.2 ? await focusOf(t.u).catch(() => '50%') : '50%' };
    return out;
}

(async () => {
    const games = {}, todo = []; let failed = 0;
    for (const [k, g] of Object.entries(need)) {
        const sig = require('crypto').createHash('sha1').update(JSON.stringify(sources(k, g))).digest('hex').slice(0, 10);
        const lost = old[k] && !old[k].b && !picks[k]?.skip && art[k.split(':')[0]]?.[k.split(':')[1]]?.hero;      // a picked picture that wasn't taken: look again
        if (!ALL && old[k]?.sig === sig && !lost) games[k] = old[k]; else todo.push([k, g, sig]);
    }
    await pool(todo, 6, async ([k, g, sig]) => { try { games[k] = await measure(k, g, sig); } catch (e) { failed++; if (old[k]) games[k] = old[k]; console.log(`  ${k} ${g.name}: ${e instanceof Offline ? 'no answer' : e.message}`); } });
    const text = `{\n "about": "Memory Card: size, subject and light copy of each game's pictures, measured once by scripts/recap-art.js",\n "games": {\n${Object.keys(games).sort().map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(games[k])}`).join(',\n')}\n }\n}\n`;
    if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, text); }
    console.log(`recap art: ${Object.keys(games).length} games, ${todo.length - failed} measured${failed ? `, ${failed} failed` : ''}`);
})();
