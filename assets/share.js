// Share: openShare(spec) shows a sheet with the share cards (assets/share-cards.js, Fable 5.2 designs) for one game,
// one of its unlocks or one Analytics period, drawn from the real data, and turns the picked card into a picture
// (html-to-image from the CDN) to hand to the phone's share menu, save or copy a link to.
//   spec: { kind: 'game', p, id }  ·  { kind: 'recap', recap }: a period (analytics/app.js shareRecap), the finished shelf
//   (completions/app.js shareShelf, kind 'shelf', with `year` to open on one year: a row of year chips picks it) or the last
//   7 days (activity/app.js shareWeek, kind 'week')
//   · { kind: 'series', id, sub? }: a shared series of data/hub/series-games.json, or one of its sub-series (group id, '_other')
//   · { kind: 'series', raw, link }: a profile's own series, games already in the series-games.json shape (profile Series tabs)
// Plain DOM, no React, so every page (and the vanilla hub) can load it on the first tap. Styles: .shr-* below.
// Cards are drawn at their real size (1080 × 1920 …) in a shadow root and scaled down to preview.
import { designsFor, fit } from './share-cards.js';
import { doneModel } from './share-done.js';
import { seriesModel } from './share-series.js';
import { titleHtml, plainT } from './share-title.js';

const ROOT = new URL('../', import.meta.url).href;
const RA = 'https://media.retroachievements.org';
const SA = 'https://cdn.akamai.steamstatic.com/steam/apps/';
const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Oxanium:wght@400;500;600;700;800&display=swap';
const H2I = 'https://cdn.jsdelivr.net/npm/html-to-image@1.11.11/dist/html-to-image.js';

const once = {};
const getJson = path => once[path] ??= fetch(ROOT + path).then(r => r.ok ? r.json() : null).catch(() => null);
const toMs = s => { if (!s) return 0; const t = Date.parse(/^\d{4}-\d{2}-\d{2} \d/.test(s) ? s.replace(' ', 'T') + 'Z' : s); return isNaN(t) ? 0 : t; };
const EDS = [64, 128, 150, 200, 208, 300, 424];
const xboxImg = (u, w) => !u ? u : u.includes('store-images.s-microsoft.com') ? `${u}${u.includes('?') ? '&' : '?'}w=${w}` : u.includes('images-eds') ? `${u}&w=${EDS.find(x => x >= w) ?? 424}` : u;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ── The game, in one shape for the three platforms ──────────────────────────
// Art: hero = wide picture behind things (RA: the in-game screenshot, drawn pixelated: SteamGridDB picks
// can't be exported, the host sends no CORS header), cover = portrait (Steam library, Xbox poster), icon.
// The first address in the list that loads (with CORS, as the export needs it), else null
const firstLoad = srcs => new Promise(ok => {
    const l = [].concat(srcs).filter(Boolean);
    const next = () => { const u = l.shift(); if (!u) return ok(null);
        const i = new Image(); i.crossOrigin = 'anonymous';
        // A picture host that stalls must not keep the sheet from opening: 12 s, then the next address
        const t = setTimeout(() => { i.onload = i.onerror = null; next(); }, 12000);
        i.onload = () => { clearTimeout(t); ok(u); }; i.onerror = () => { clearTimeout(t); next(); }; i.src = u; };
    next();
});
// The game's own logo (Steam library art: white or coloured lettering on nothing), cut to its lettering: most files carry
// wide empty margins. Null when there's none, or when it isn't one that reads on a dark card: a whole picture with no
// transparency (Rocket League), or near-black lettering (FEZ, Ryse). Dark on average is fine when bright lettering fills a
// tenth of the logo and most of its width and height: a black plate behind it (Drunken Goddess Reflux), but not a name half
// in black (F1 2015). The cards then write the name out
async function loadLogo(srcs) {
    const u = await firstLoad(srcs);
    if (!u) return null;
    try {
        const i = new Image(); i.crossOrigin = 'anonymous'; i.src = u; await i.decode();
        const W = i.naturalWidth, H = i.naturalHeight, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(i, 0, 0);
        const px = x.getImageData(0, 0, W, H), d = px.data;
        let l = W, t = H, r = 0, b = 0, n = 0, lum = 0;
        for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) { const k = (yy * W + xx) * 4;
            if (d[k + 3] < 40) continue;
            if (xx < l) l = xx; if (xx > r) r = xx; if (yy < t) t = yy; b = yy;
            if (d[k + 3] > 120) { n++; lum += .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]; } }
        const w = r - l + 1, h = b - t + 1;
        if (!n || n > .95 * w * h) return null;
        if (lum / n < 59) {
            const cols = new Uint32Array(w), rows = new Uint32Array(h); let lit = 0;
            for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const k = ((yy + t) * W + xx + l) * 4;
                if (d[k + 3] > 120 && Math.max(d[k], d[k + 1], d[k + 2]) > 150) { lit++; cols[xx]++; rows[yy]++; } }
            const span = (a, size) => a.filter(v => v > .02 * size).length / a.length;
            if (lit < .1 * w * h || span(cols, h) < .8 || span(rows, w) < .6) return null;
        }
        // A soft glow round the letters would end in a hard box edge at the trim: fade it to nothing there
        for (let k = 3; k < d.length; k += 4) d[k] = Math.max(0, (d[k] - 40) * 255 / 215);
        x.putImageData(px, 0, 0);
        const o = Object.assign(document.createElement('canvas'), { width: w, height: h }); o.getContext('2d').drawImage(c, l, t, w, h, 0, 0, w, h);
        return { src: o.toDataURL('image/png'), w, h };
    } catch { return null; }
}
// Where the subject of a Steam key art is. It's three times as wide as a story, and the subject is often off centre: a crop
// round the middle cut faces in half (Drunken Goddess Reflux) or missed the figure (Icarus, Assassin's Creed Origins).
// The answer is a function: box shape (width / height) → object-position, the crop with the most detail, the middle
// slightly preferred. Null when the picture can't be read (the cards then crop round the middle)
async function artFocus(src) {
    try {
        const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode();
        const H = 62, W = Math.round(i.naturalWidth * H / i.naturalHeight), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
        x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, W, H);
        const d = x.getImageData(0, 0, W, H).data, at = (a, b) => { const k = (b * W + a) * 4; return d[k] + d[k + 1] + d[k + 2]; }, sum = [0];
        for (let a = 0; a < W; a++) { let e = 0; for (let b = 0; b < H; b++) e += (a ? Math.abs(at(a, b) - at(a - 1, b)) : 0) + (b ? Math.abs(at(a, b) - at(a, b - 1)) : 0); sum.push(sum[a] + e); }
        return shape => { const w = Math.min(W, Math.round(H * shape)); let best = -1, l = 0;
            for (let a = 0; a <= W - w; a++) { const v = (sum[a + w] - sum[a]) * (1 - .5 * Math.abs((a + w / 2) / W - .5)); if (v > best) { best = v; l = a; } }
            return W > w ? `${Math.round(100 * l / (W - w))}%` : '50%'; };
    } catch { return null; }
}
export async function loadGame(p, id) {
    const d = await getJson(`data/${p}/games/${id}.json`);
    if (!d) return null;
    let g;
    if (p === 'ra') {
        const awards = (await getJson('data/ra/profile.json'))?.pageAwards?.visibleUserAwards ?? [];
        const aw = t => awards.find(a => String(a.awardData) === String(id) && a.awardType === t);
        const players = d.numDistinctPlayersCasual || 0;
        const img = x => x && !/\/00000[12]\.png$/.test(x) ? RA + x : null;
        const achs = Object.values(d.achievements ?? {}).sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map(a => ({
            key: String(a.id), n: a.title, d: a.description, img: `${RA}/Badge/${a.badgeName}.png`, lock: `${RA}/Badge/${a.badgeName}_lock.png`,
            on: !!a.dateEarned, t: toMs(a.dateEarned), r: players ? Math.min(100, 100 * a.numAwarded / players) : null, v: a.points || 0, px: true, type: a.type, hcOn: !!a.dateEarnedHardcore }));
        const mast = aw('Mastery/Completion'), beat = aw('Game Beaten');
        g = { p, id, title: d.title, plat: d.consoleName, achs,
            minutes: Math.round((d.userTotalPlaytime || 0) / 60),
            points: achs.reduce((n, a) => n + (a.on ? a.v : 0), 0),
            art: { hero: [img(d.imageIngame), img(d.imageTitle), RA + d.imageIcon], cover: null, icon: RA + d.imageIcon, px: true },
            state: mast ? 'mastered' : beat ? 'beaten' : 'progress', hc: (mast ?? beat)?.awardDataExtra === 1, t: toMs((mast ?? beat)?.awardedAt) };
        if (beat && !mast) g.endName = beat.winCondition?.name;
    } else {
        const steam = p === 'steam';
        const cdn = x => x ? `https://shared.akamai.steamstatic.com/community_assets/images/apps/${id}/${x}` : null;
        const beat = ((await getJson(`data/${p}/beaten.json`))?.games ?? []).find(x => String(x.appId ?? x.titleId) === String(id));
        const achs = (d.achievements ?? []).map((a, i) => ({ key: a.apiName ?? String(i), n: a.displayName, d: a.description,
            img: steam ? cdn(a.iconUrl) : xboxImg(a.iconUrl, 256), lock: steam ? cdn(a.iconGrayUrl) : null,
            on: !!a.unlocked, t: toMs(a.unlockedAt), r: a.globalPct ?? null, v: a.gamerscore || 0 }));
        const total = d.total ?? achs.length, unlocked = d.unlocked ?? achs.filter(a => a.on).length;
        const header = d.headerUrl || `${SA}${id}/header.jpg`;
        const done = total > 0 && (unlocked >= total || (!steam && d.totalGamerscore > 0 && d.gamerscore >= d.totalGamerscore));
        g = { p, id, title: d.gameName, plat: steam ? 'Steam' : 'Xbox', achs, total, unlocked,
            minutes: d.playtimeForever ?? 0, gs: d.gamerscore ?? 0, gsTotal: steam ? 0 : d.totalGamerscore ?? 0,
            art: steam ? { hero: [d.heroUrl || `${SA}${id}/library_hero.jpg`, header], banner: d.capsuleUrl ? [d.capsuleUrl, header] : d.headerUrl ? [header, `${SA}${id}/capsule_616x353.jpg`] : [`${SA}${id}/capsule_616x353.jpg`, header], cover: realCover(d) ? [realCover(d)] : [`${SA}${id}/library_600x900_2x.jpg`, `${SA}${id}/library_600x900.jpg`], header, icon: header }
                : { hero: [xboxImg(d.heroUrl, 1920), xboxImg(d.posterUrl, 1080)].filter(Boolean), cover: d.posterUrl ? xboxImg(d.posterUrl, 720) : null, header: xboxImg(d.iconUrl, 300), icon: xboxImg(d.iconUrl, 300) },
            state: done ? (steam ? 'perfect' : 'completed') : beat ? 'beaten' : 'progress', t: beat ? toMs(beat.beatenAt) : 0 };
        if (beat && !done) g.endName = beat.winConditionName;
    }
    // The cover designs (Poster, Plate, Cover story, Split) only where a cover loads: some Steam games
    // have none at all, and a missing picture left an empty card
    [g.art.cover, g.art.logo] = await Promise.all([g.art.cover && firstLoad(g.art.cover), p === 'steam' ? loadLogo([d.logoUrl, `${SA}${id}/logo_2x.png`, `${SA}${id}/logo.png`]) : null]);
    // Steam games without library art have only their banner, which carries the name: the cards show it whole (`flat`)
    if (p === 'steam') { const h = await firstLoad(g.art.hero); if (h) g.art.hero = h; g.art.flat = !/library_hero/.test(h ?? ''); if (!g.art.flat) g.art.focus = await artFocus(h); }
    g.total ??= g.achs.length; g.unlocked ??= g.achs.filter(a => a.on).length;
    g.pointsTotal = g.achs.reduce((n, a) => n + a.v, 0);
    // RA hardcore before any award: every earned achievement earned in hardcore
    if (p === 'ra' && !g.hc) g.hc = g.unlocked > 0 && g.achs.every(a => !a.on || a.hcOn);
    g.unl = g.achs.filter(a => a.on && a.t).sort((a, b) => a.t - b.t);
    g.latest = g.unl.at(-1) ?? null; g.first = g.unl[0] ?? null;
    g.rare = g.unl.filter(a => a.r != null).sort((a, b) => a.r - b.r)[0] ?? null;
    if (g.state !== 'progress') {
        // The finish: the win condition for beaten, the last unlock for a full set
        g.end = (g.endName && g.unl.find(a => a.n === g.endName)) || g.latest || g.achs[0];
        if (!g.t) g.t = g.end?.t || Date.now();
        if (g.state !== 'beaten' && g.latest) g.t = Math.max(g.t, g.latest.t);
        g.days = g.first ? Math.max(0, Math.round((g.t - g.first.t) / 864e5)) : null;
    }
    return g;
}

// A shared series (series-games.json), scoped to a sub-series when `sub` is given. Each started game's own file adds
// `first` (its first unlock, for Years) and the RA in-game screenshot `shot` (the series file's RA art is SteamGridDB: no CORS)
export async function loadSeries(id, sub) {
    const s = ((await getJson('data/hub/series-games.json'))?.series ?? []).find(x => x.id === id);
    if (!s) return null;
    let raw = { name: s.name, games: s.games, groups: s.groups };
    if (sub && s.groups?.length) {
        const inG = new Set(s.groups.flatMap(g => g.keys)), grp = s.groups.find(g => g.id === sub);
        const keys = new Set(grp ? grp.keys : sub === '_other' ? s.games.filter(g => !inG.has(g.key)).map(g => g.key) : []);
        if (keys.size) raw = { name: grp ? grp.name : s.name, kicker: grp ? s.name : 'Series · Other', series: s.name, games: s.games.filter(g => keys.has(g.key)) };
    }
    return enrichSeries(raw);
}
// raw: { name, kicker?, series?, groups?, games: [{ key, p, id, title, console?, icon, art?, unlocked, total, minutes?, beaten?, lastMs }] }
export async function enrichSeries(raw) {
    raw = { ...raw };
    raw.games = await Promise.all(raw.games.map(async g => {
        if (!(g.total > 0 && g.unlocked > 0)) return g;
        const d = await getJson(`data/${g.p}/games/${g.id}.json`);
        if (!d) return g;
        const list = Array.isArray(d.achievements) ? d.achievements : Object.values(d.achievements ?? {});
        const first = Math.min(...list.flatMap(a => [a.unlockedAt, a.dateEarnedHardcore, a.dateEarned].filter(Boolean).map(toMs)).filter(t => t > 0));
        const shot = g.p === 'ra' && d.imageIngame && !/\/00000[12]\.png$/.test(d.imageIngame) ? RA + d.imageIngame : null;
        return { ...g, first: isFinite(first) ? first : 0, shot };
    }));
    return seriesModel(raw);
}

// The portrait cover's real address where Steam moved it (`portrait.png` is Steam's stand-in, not a cover)
const realCover = d => d?.coverUrl && !/(^|\/)portrait\.png$/.test(d.coverUrl) ? d.coverUrl : null;
// Recap art: Steam portrait cover + hero, RA screenshot (pixelated) and icon, Xbox hero / poster
async function recapArt(r) {
    if (r.kind === 'shelf') return r;   // cut per year by shelfCut
    const games = [...(r.top ?? []), ...(r.months ?? []).flatMap(m => m.top ?? [])];
    await Promise.all(games.map(async g => {
        if (g.art) return;
        const d = await getJson(`data/${g.p}/games/${g.id}.json`);
        if (g.p === 'steam') { const h = d?.headerUrl || `${SA}${g.id}/header.jpg`; g.art = { hero: [d?.heroUrl || `${SA}${g.id}/library_hero.jpg`, h], cover: [realCover(d) || `${SA}${g.id}/library_600x900_2x.jpg`, h] }; return; }
        g.art = g.p === 'ra'
            ? { hero: d?.imageIngame ? RA + d.imageIngame : g.icon, icon: g.icon, px: true }
            : { hero: xboxImg(d?.heroUrl, 1920), cover: d?.posterUrl ? xboxImg(d.posterUrl, 720) : null };
    }));
    if (r.played || r.rare || r.wall) await periodArt(r);
    return r;
}
// Finished games (Completions) cut to one year (null = all): the timeline model (share-done.js) and the Shelf's tiles, square:
// Steam's portrait cover cropped (the banner if it has none), RA and Xbox box art; top tier first, then beaten, newest first in each
function shelfCut(r, year) {
    const P = doneModel(r, year), recent = [...P.items].reverse();
    const items = [...recent.filter(c => c.top), ...recent.filter(c => !c.top)].map(c => ({ ...c,
        tile: c.p === 'steam' ? [realCover(c) || `${SA}${c.id}/library_600x900.jpg`, c.headerUrl || `${SA}${c.id}/header.jpg`] : c.p === 'xbox' ? xboxImg(c.icon, 256) : c.icon }));
    return { ...r, year, P, items, label: year ? `${r.label} · ${year}` : r.label };
}
// A completed Steam / Xbox game's rarest unlock (the page's loadRarest), for the few cards that show it (a year of up to 8)
async function doneFacts(P) {
    if (P.items.length > 8) return;
    await Promise.all(P.items.filter(e => e.top && !e.fact && e.p !== 'ra').map(async e => {
        const f = await getJson(`data/${e.p}/games/${e.id}.json`), l = Array.isArray(f?.achievements) ? f.achievements : Object.values(f?.achievements ?? {});
        const a = l.filter(x => x.globalPct != null && x.unlocked !== false).sort((x, y) => x.globalPct - y.globalPct)[0];
        if (a) e.fact = { n: a.displayName || a.name, r: a.globalPct };
    }));
}
// The period cards (assets/share-period.js): art and badges from each game's own file. Steam: a moved banner; RA: the real
// icon (the index's can be the admin's SteamGridDB pick, which has no CORS) and the in-game screenshot; Xbox: the hero.
// Rarest: the badge picture and the description of each unlock
const SCDN = 'https://shared.akamai.steamstatic.com/community_assets/images/apps/';
// Mosaic: the cover of the bigger pieces (checked: a game without one shows its banner), RA's own icon and screenshot
async function wallArt(r) {
    await Promise.all((r.wall ?? []).slice(0, 60).map(async (x, i) => {
        const d = await getJson(`data/${x.p}/games/${x.id}.json`), no = u => !u || /\/00000[12]\.png$/.test(u);
        if (x.p === 'ra') Object.assign(x, { icon: no(d?.imageIcon) ? null : RA + d.imageIcon, shot: no(d?.imageIngame) ? null : RA + d.imageIngame });
        else if (x.p === 'steam') Object.assign(x, { headerUrl: d?.headerUrl ?? null, cv: i < 24 ? await firstLoad([realCover(d), `${SA}${x.id}/library_600x900.jpg`]) : null }); }));
}
async function periodArt(r) {
    const art = async x => { const d = await getJson(`data/${x.p}/games/${x.id}.json`);
        if (x.p === 'steam') return { d, headerUrl: d?.headerUrl ?? null, coverUrl: realCover(d), heroUrl: d?.heroUrl ?? null, capsuleUrl: d?.capsuleUrl ?? null };
        if (x.p === 'xbox') return { d, hero: d?.heroUrl ?? null, icon: d?.iconUrl ?? x.icon };
        return { d, shot: d?.imageIngame && !/\/00000[12]\.png$/.test(d.imageIngame) ? RA + d.imageIngame : null, icon: d?.imageIcon ? RA + d.imageIcon : x.icon }; };
    // Not waited for: the sheet opens with the other cards, Mosaic fills in (its lazy())
    if (r.wall && !r.wallReady) r.wallReady = wallArt(r).then(() => { r.wallDone = true; }).catch(() => {});
    const top = r.played?.top ?? [], rare = r.rare?.list ?? [];
    await Promise.all([...top, ...rare].map(async x => { const { d, ...a } = await art(x); Object.assign(x, a);
        if (!('a' in x)) return;
        const list = Array.isArray(d?.achievements) ? d.achievements : Object.values(d?.achievements ?? {});
        const ach = list.find(y => String(x.p === 'ra' ? y.id : y.apiName) === x.a);
        x.img = !ach ? null : x.p === 'ra' ? `${RA}/Badge/${ach.badgeName}.png` : x.p === 'steam' ? (ach.iconUrl ? `${SCDN}${x.id}/${ach.iconUrl}` : null) : ach.iconUrl;
        x.d = ach?.description ?? ''; }));
}

// ── Styles of the sheet (the cards' own are in share-cards.css) ──────────────
const CSS = `
.shr-root{position:fixed;inset:0;z-index:300;font-family:'Segoe UI',Arial,sans-serif;color:#c6d4df}
.shr-back{position:absolute;inset:0;background:rgba(0,0,0,.6);animation:shr-fade .2s ease-out backwards}
.shr{position:absolute;left:0;right:0;bottom:0;max-height:calc(100% - 24px - env(safe-area-inset-top));display:flex;flex-direction:column;background:#1b2838;border-top:1px solid #2a475e;border-radius:14px 14px 0 0;box-shadow:0 -10px 40px rgba(0,0,0,.6),0 40px 0 0 #1b2838;animation:shr-up var(--sheet-up-ms,.28s) var(--sheet-up,cubic-bezier(.2,.8,.2,1)) backwards}
.shr.out{transform:translateY(100%);transition:transform .2s ease-in}.shr-root.out .shr-back{opacity:0;transition:opacity .2s}
.shr-in{overflow-y:auto;overscroll-behavior:contain;padding:0 16px calc(14px + env(safe-area-inset-bottom))}
@keyframes shr-up{from{transform:translateY(100%)}}@keyframes shr-fade{from{opacity:0}}@keyframes shr-in{from{opacity:0;transform:translateY(4px)}}
@media (min-width:768px){.shr{left:50%;right:auto;bottom:50%;width:460px;border:1px solid #2a475e;border-radius:6px;box-shadow:0 -10px 40px rgba(0,0,0,.6);transform:translate(-50%,50%);animation:shr-pop .22s ease-out backwards}.shr.out{transform:translate(-50%,50%) scale(.97);opacity:0;transition:transform .15s,opacity .15s}@keyframes shr-pop{from{opacity:0;transform:translate(-50%,50%) scale(.97)}}}
@media (prefers-reduced-motion:reduce){.shr,.shr-back,.shr-prev .fr,.shr-toast{animation:none!important;transition:none!important}}
.shr-grab{display:block;width:40px;height:4px;border-radius:2px;background:rgba(255,255,255,.3);margin:8px auto 2px}
.shr-head{display:flex;align-items:center;gap:8px;padding:6px 0 10px}
.shr-head b{font-size:13px;color:#fff;text-transform:uppercase;letter-spacing:.07em;font-weight:500}
.shr-head .w{font-size:12px;color:#8f98a0;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.shr-head .rsub{color:#c8a84b}
.shr-head .rtag{font-style:normal;font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;margin-left:6px;padding:1px 4px;border-radius:2px;vertical-align:1px;color:rgb(var(--t));border:1px solid rgba(var(--t),.3);background:rgba(var(--t),.1)}
.shr-x{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;background:#131a22;border:1px solid #2a475e;color:#c6d4df;flex-shrink:0;cursor:pointer}
.shr-seg{display:flex;background:#131a22;border:1px solid #2a475e;border-radius:3px;padding:2px;margin-bottom:10px}
.shr-seg button{flex:1;font:inherit;font-size:12px;padding:6px 0;border:0;border-radius:2px;color:#8f98a0;background:none;cursor:pointer}
.shr-seg button[aria-pressed=true]{background:#2a475e;color:#fff}
.shr-unl{display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;margin-bottom:2px;scrollbar-width:none}
.shr-unl::-webkit-scrollbar{display:none}
.shr-unl button{flex-shrink:0;width:40px;height:40px;padding:0;border:2px solid transparent;border-radius:4px;background:#131a22;cursor:pointer;position:relative}
.shr-unl button img{width:100%;height:100%;border-radius:2px;display:block;object-fit:cover}
.shr-unl button[aria-pressed=true]{border-color:#e5b143}
.shr-unl button i{position:absolute;right:-1px;bottom:-1px;font-style:normal;font-size:8px;line-height:1;padding:2px 2px 1px;border-radius:2px;background:#e5b143;color:#101214;font-weight:700}
.shr-un{display:flex;align-items:baseline;gap:6px;font-size:12px;margin-bottom:8px;min-width:0}
.shr-un b{color:#fff;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
.shr-un span{color:#e5b143;flex-shrink:0;font-family:Oxanium,'Segoe UI',sans-serif;font-weight:700}
.shr-un em{color:#546270;font-style:normal;flex-shrink:0;margin-left:auto}
.shr-prev{height:min(46vh,340px);display:flex;align-items:center;justify-content:center;background:#0e141b;border:1px solid #101214;border-radius:4px;margin-bottom:10px;overflow:hidden;position:relative}
.shr-prev.stk{background:repeating-conic-gradient(#1a222c 0 25%,#141b23 0 50%) 0 0/16px 16px}
.shr-prev .fr{box-shadow:0 6px 20px rgba(0,0,0,.6);border-radius:3px;overflow:hidden;animation:shr-in .22s ease-out backwards}
.shr-prev.stk .fr{box-shadow:none;border-radius:0;overflow:visible}
.shr-fmt{display:flex;gap:6px;margin-bottom:8px;overflow-x:auto;scrollbar-width:none}
.shr-yr{display:flex;gap:6px;margin:0 -16px 10px;padding:0 16px;overflow-x:auto;scrollbar-width:none}.shr-yr::-webkit-scrollbar{display:none}
.shr-yr .sep{width:1px;background:#2a475e;margin:5px 2px;flex-shrink:0}
.shr-fmt button,.shr-yr button{height:28px;padding:0 11px;display:inline-flex;align-items:center;flex-shrink:0;border-radius:3px;font:inherit;font-size:12px;border:1px solid #2a475e;color:#8f98a0;background:#131a22;cursor:pointer}
.shr-fmt button[aria-pressed=true],.shr-yr button[aria-pressed=true]{color:#66c0f4;border-color:#66c0f4;background:rgba(102,192,244,.12)}
.shr-fmt button i,.shr-yr button i{font-style:normal;color:#546270;margin-left:5px}
.shr-th{display:flex;gap:8px;overflow-x:auto;padding:2px 0 10px;scrollbar-width:none}
.shr-th::-webkit-scrollbar{display:none}
.shr-t{flex-shrink:0;text-align:center;font:inherit;font-size:10px;color:#8f98a0;background:none;border:0;padding:0;cursor:pointer}
.shr-t .fr{border-radius:3px;border:2px solid transparent;margin-bottom:3px;overflow:hidden;background:#0e141b}
.shr-t[aria-pressed=true]{color:#fff}.shr-t[aria-pressed=true] .fr{border-color:#66c0f4}
.shr-act{display:flex;gap:8px}
.shr-act button{flex:1;height:38px;display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:3px;font:inherit;font-size:13px;font-weight:600;border:1px solid #2a475e;background:#131a22;color:#c6d4df;cursor:pointer}
.shr-act button.pri{background:#66c0f4;border-color:#66c0f4;color:#0b1520;flex:1.4}
.shr-act button:disabled{opacity:.6;cursor:progress}
.shr-act button:active{transform:scale(.97)}
.shr-toast{position:absolute;left:50%;bottom:calc(70px + env(safe-area-inset-bottom));transform:translateX(-50%);background:#0e141b;border:1px solid #2a475e;color:#c6d4df;font-size:12px;padding:7px 12px;border-radius:16px;white-space:nowrap;animation:shr-in .2s ease-out backwards;z-index:2}
.shr-skel{border-radius:3px;background:linear-gradient(90deg,#1f2c3a 25%,#2a3a4c 50%,#1f2c3a 75%);background-size:200% 100%;animation:shr-sh 1.4s infinite linear}
@keyframes shr-sh{to{background-position:-200% 0}}
`;
const SHARE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>';
const X_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';

let cardSheet = null;
const cardCss = () => cardSheet ??= fetch(ROOT + 'assets/share-cards.css').then(r => r.text()).then(t => { const s = new CSSStyleSheet(); s.replaceSync(t); return s; });
// A design with its own stylesheet (`css`: the period cards, share-period.css) gets only that one, so its class names never meet the game cards'
const sheets = {};
const cssSheet = f => sheets[f] ??= fetch(ROOT + 'assets/' + f).then(r => r.text()).then(t => { const s = new CSSStyleSheet(); s.replaceSync(t); return s; });
const addOnce = (id, make) => { if (!document.getElementById(id)) { const el = make(); el.id = id; document.head.appendChild(el); } };

// Fallback chains (Steam portrait covers 404 on some games, RA screenshots can be missing): the next address in data-alt.
// Run again after a design's after() adds pictures (share-done.js); an image already wired is skipped
function altChains(root) {
    root.querySelectorAll('img[data-alt]:not([data-chain])').forEach(img => {
        img.dataset.chain = 1;
        const next = () => {
            const alts = (img.dataset.alt || '').split('|').filter(Boolean);
            if (!alts.length) { img.removeEventListener('error', next); img.style.visibility = 'hidden'; return; }
            img.dataset.alt = alts.slice(1).join('|'); img.src = alts[0];
        };
        img.addEventListener('error', next);
        if (img.complete && !img.naturalWidth && img.currentSrc) next();   // failed before it was wired
    });
}
// A card drawn at full size in a shadow root, scaled to `scale`. Returns { el, card }
export async function drawCard(design, scale) {
    const fr = document.createElement('div');
    fr.className = 'fr';
    // Rounded down: a part of a pixel more shows the art's edge as a light line beside the scrim
    fr.style.cssText = `width:${Math.floor(design.w * scale)}px;height:${Math.floor(design.h * scale)}px;flex-shrink:0`;
    const host = document.createElement('div');
    host.style.cssText = `width:${design.w}px;height:${design.h}px;transform:scale(${scale});transform-origin:0 0`;
    const sh = host.attachShadow({ mode: 'open' });
    sh.adoptedStyleSheets = [await (design.css ? cssSheet(design.css) : cardCss())];
    sh.innerHTML = design.html;
    altChains(sh);
    fr.appendChild(host);
    return { el: fr, card: sh.firstElementChild, root: sh };
}

// ── Picture export ───────────────────────────────────────────────────────────
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
const toData = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
let fontEmbed = null;
// Oxanium, latin only, inlined: a picture can't fetch fonts on its own
// A failed download is tried again (three times, then the next tap starts over): a card drawn without the font has wrapping
// numbers, so no picture is better than that one
const grab = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const loadFont = async (n = 3) => { try {
    const css = await grab(FONT_CSS).then(r => r.text());
    const faces = css.split('@font-face').slice(1).map(f => '@font-face' + f.slice(0, f.indexOf('}') + 1)).filter(f => /U\+0000-00FF/.test(f));
    return (await Promise.all(faces.map(async f => { const u = f.match(/url\(([^)]+)\)/)?.[1]; if (!u) return f;
        return f.replace(u, await grab(u).then(r => r.blob()).then(toData)); }))).join('\n');
} catch (e) { if (n <= 1) throw e; await new Promise(ok => setTimeout(ok, 600)); return loadFont(n - 1); } };
const fontCss = () => fontEmbed ??= loadFont().catch(e => { fontEmbed = null; throw e; });
async function picture(card, design) {
    if (design.lazy) { await design.lazy(card.getRootNode()); altChains(card.getRootNode()); }
    if (!window.htmlToImage) await loadScript(H2I);
    const sticker = design.kind === 'sticker';
    await Promise.all([...card.getRootNode().querySelectorAll('img')].map(i => i.complete ? null : new Promise(ok => { i.onload = i.onerror = ok; })));
    const opts = { width: design.w, height: design.h, pixelRatio: sticker ? 3 : 1, fontEmbedCSS: await fontCss(), cacheBust: false, includeQueryParams: true,   // without it Xbox badges, whose addresses differ only after the ?, all get the first one's picture
       
        style: { transform: 'none' }, imagePlaceholder: 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' };
    // Safari draws foreignObject images only from the second pass
    if (/^((?!chrome|android).)*safari/i.test(navigator.userAgent)) await window.htmlToImage.toBlob(card, opts);
    // Not its toBlob for the JPEG: that one ignores the type and gives a PNG, 2-3 MB for a card
    return sticker ? window.htmlToImage.toBlob(card, opts) : window.htmlToImage.toCanvas(card, opts).then(c => new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)));
}

// ── The sheet ────────────────────────────────────────────────────────────────
const FORMATS = [['story', 'Story'], ['post', 'Post'], ['wide', 'Wide'], ['sticker', 'Sticker']];
const slug = s => plainT(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'card';

export async function openShare(spec) {
    addOnce('shr-css', () => Object.assign(document.createElement('style'), { textContent: CSS }));
    addOnce('shr-font', () => Object.assign(document.createElement('link'), { rel: 'stylesheet', href: FONT_CSS }));
    document.querySelector('.shr-root')?.remove();
    const root = document.createElement('div');
    root.className = 'shr-root';
    root.innerHTML = `<div class="shr-back"></div><div class="shr" role="dialog" aria-label="Share"><div class="shr-in">
        <span class="shr-grab"></span><div class="shr-head"><b>Share</b><span class="w"></span><button class="shr-x" aria-label="Close">${X_SVG}</button></div>
        <div class="shr-body"><div class="shr-prev"><div class="shr-skel" style="width:150px;height:266px"></div></div>
          <div class="shr-th">${'<div class="shr-skel" style="width:42px;height:74px;flex-shrink:0"></div>'.repeat(5)}</div></div></div></div>`;
    document.body.appendChild(root);
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    const $ = s => root.querySelector(s);
    const close = () => { root.classList.add('out'); $('.shr').classList.add('out'); document.removeEventListener('keydown', onKey);
        document.documentElement.style.overflow = prevOverflow; setTimeout(() => root.remove(), 220); };
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true);
    $('.shr-back').onclick = close; $('.shr-x').onclick = close;

    const [cfg] = await Promise.all([getJson('data/hub/config.json')]);
    const ctx = { user: cfg?.username ?? 'Player', avatar: ROOT + 'assets/avatar.png', mark: ROOT + 'assets/favicon.svg', mosaic: ROOT + 'assets/art-fallback.webp' };
    let g = null, recap = null, series = null, link;
    if (spec.kind === 'series') {
        series = spec.raw ? await enrichSeries(spec.raw) : await loadSeries(spec.id, spec.sub);
        if (!series?.started.length) { $('.shr-body').innerHTML = '<p style="padding:24px 0;text-align:center;color:#546270;font-size:12px">Nothing started in this series yet.</p>'; return; }
        $('.shr-head .w').textContent = series.kicker === 'Series' ? series.name : `${series.series} · ${series.name}`;
        link = spec.raw ? ROOT + spec.link : `${ROOT}series/?open=${encodeURIComponent(spec.id)}${spec.sub ? `&sub=${encodeURIComponent(spec.sub)}` : ''}`;
    } else if (spec.kind === 'game') {
        g = await loadGame(spec.p, spec.id);
        if (!g) { $('.shr-body').innerHTML = '<p style="padding:24px 0;text-align:center;color:#546270;font-size:12px">This game isn\'t in your data.</p>'; return; }
        $('.shr-head .w').innerHTML = titleHtml(g.title);
        link = `${ROOT}profile/${spec.p}/?game=${encodeURIComponent(spec.id)}`;
    } else {
        recap = await recapArt(spec.recap);
        $('.shr-head .w').textContent = recap.label;
        link = recap.kind === 'shelf' ? `${ROOT}completions/` : recap.kind === 'week' ? `${ROOT}activity/` : `${ROOT}analytics/${recap.kind === '30d' ? '' : `?period=${recap.kind}`}`;
    }
    // Picks that survive re-renders
    const unlocks = g ? [...g.unl].reverse() : [];
    const st = { subject: 'game', format: 'story', design: null, unlock: unlocks[0]?.key ?? null, year: spec.year ?? null };
    // Finished games: the years to pick from (every year the page's filters show), and the list cut to the picked one
    const years = recap?.kind === 'shelf' ? doneModel(recap, null).years : null;
    if (years && !years.some(y => y.y === st.year)) st.year = null;
    let cut = null;
    const cutFor = () => cut?.year === st.year ? cut : (cut = shelfCut(recap, st.year));
    const subjectOf = () => series ? { type: 'series', m: series } : years ? { type: 'recap', r: cutFor() } : recap ? { type: 'recap', r: recap } : st.subject === 'unlock' ? { type: 'unlock', g, u: unlocks.find(a => a.key === st.unlock) } : { type: 'game', g };

    let current = null, gen = 0;
    async function render() {
        const my = ++gen;
        if (years) { await doneFacts(cutFor().P); if (my !== gen) return; $('.shr-head .w').textContent = cutFor().label; }
        const all = designsFor(subjectOf(), ctx);
        const counts = Object.fromEntries(FORMATS.map(([f]) => [f, all.filter(d => d.kind === f).length]));
        if (!counts[st.format]) st.format = FORMATS.find(([f]) => counts[f])[0];
        const list = all.filter(d => d.kind === st.format);
        const d = list.find(x => x.id === st.design) ?? list[0];
        st.design = d.id;
        const u = st.subject === 'unlock' ? unlocks.find(a => a.key === st.unlock) : null;
        const body = $('.shr-body');
        body.innerHTML = `
          ${g && unlocks.length ? `<div class="shr-seg" role="group" aria-label="What to share"><button data-sub="game" aria-pressed="${st.subject === 'game'}">This game</button><button data-sub="unlock" aria-pressed="${st.subject === 'unlock'}">An unlock</button></div>` : ''}
          ${u ? `<div class="shr-unl" role="group" aria-label="Pick an unlock">${unlocks.map(a => `<button data-u="${esc(a.key)}" aria-pressed="${a.key === st.unlock}" title="${esc(a.n)}"><img src="${esc(a.img)}" alt="" ${a.px ? 'style="image-rendering:pixelated"' : ''}>${a.r != null && a.r < 10 ? `<i>${a.r < 1 ? a.r.toFixed(1) : Math.round(a.r)}%</i>` : ''}</button>`).join('')}</div>
            <div class="shr-un"><b>${esc(u.n)}</b>${u.r != null ? `<span>${u.r < 1 ? u.r.toFixed(1) : Math.round(u.r * 10) / 10}%</span>` : ''}<em>${new Date(u.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</em></div>` : ''}
          ${years ? `<div class="shr-yr" role="group" aria-label="Year"><button data-y="" aria-pressed="${st.year == null}">All years<i>${years.reduce((a, y) => a + y.n, 0)}</i></button><span class="sep"></span>${years.map(y => `<button data-y="${y.y}" aria-pressed="${y.y === st.year}">${y.y}<i>${y.n}</i></button>`).join('')}</div>` : ''}
          <div class="shr-prev${st.format === 'sticker' ? ' stk' : ''}"></div>
          <div class="shr-fmt" role="group" aria-label="Format">${FORMATS.filter(([f]) => counts[f]).map(([f, l]) => `<button data-f="${f}" aria-pressed="${f === st.format}">${l}<i>${counts[f]}</i></button>`).join('')}</div>
          <div class="shr-th" role="group" aria-label="Design"></div>
          <div class="shr-act"><button class="pri" data-a="share">${SHARE_SVG} Share</button><button data-a="save">Save</button><button data-a="link">Copy link</button></div>`;
        body.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { st.subject = b.dataset.sub; st.design = null; render(); });
        body.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { st.unlock = b.dataset.u; render(); });
        body.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { st.format = b.dataset.f; st.design = null; render(); });
        body.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { st.year = b.dataset.y ? +b.dataset.y : null; render(); });
        body.querySelector('.shr-yr [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        body.querySelector('.shr-unl [aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
        // Preview: the picked design scaled into the box (stickers up to 1.6× their size)
        const box = body.querySelector('.shr-prev'), bw = box.clientWidth - 24, bh = box.clientHeight - 24;
        const k = Math.min(bw / d.w, bh / d.h, d.kind === 'sticker' ? 1.6 : 1);
        const big = await drawCard(d, k);
        if (my !== gen) return;
        box.appendChild(big.el); current = { card: big.card, design: d };
        // Thumbnails: every design of this format, 74px tall
        const th = body.querySelector('.shr-th'), drawn = [[d, big.root]];
        for (const x of list) {
            const b = document.createElement('button');
            b.className = 'shr-t'; b.setAttribute('aria-pressed', x.id === d.id); b.title = x.name;
            const t = await drawCard(x, Math.min(74 / x.h, 110 / x.w));
            if (my !== gen) return;
            drawn.push([x, t.root]);
            b.append(t.el, document.createTextNode(x.name));
            b.onclick = () => { st.design = x.id; render(); };
            th.appendChild(b);
        }
        if (document.fonts) await document.fonts.ready;
        if (my !== gen) return;
        // A design that fills its box after it is in the page (share-done.js) lays out first, then titles and icons are fitted
        for (const [x, r] of drawn) { if (x.after) { x.after(r); altChains(r); } fit(r); }
        // Late work: Badge art is painted for the picked design only, over the plain art already there; Mosaic (`quick`) in its thumbnail too
        for (const [x, r] of drawn) if (x.lazy && (x.id === d.id || x.quick)) x.lazy(r).then(() => altChains(r));
        body.querySelectorAll('[data-a]').forEach(b => b.onclick = () => act(b.dataset.a, b));
    }

    const toast = msg => { root.querySelector('.shr-toast')?.remove(); const t = document.createElement('div'); t.className = 'shr-toast'; t.textContent = msg; $('.shr').appendChild(t); setTimeout(() => t.remove(), 2200); };
    async function act(a, btn) {
        if (a === 'link') { try { await navigator.clipboard.writeText(link); toast('Link copied'); } catch { toast(link); } return; }
        const { card, design } = current;
        const rl = years ? cutFor().label : recap?.label;
        const name = `${slug(g ? (st.subject === 'unlock' ? unlocks.find(x => x.key === st.unlock)?.n : g.title) : series ? series.name : rl)}-${design.id}.${design.kind === 'sticker' ? 'png' : 'jpg'}`;
        const label = btn.innerHTML; btn.disabled = true; btn.textContent = 'Drawing…';
        try {
            const blob = await picture(card, design);
            const file = new File([blob], name, { type: blob.type });
            if (a === 'share' && navigator.canShare?.({ files: [file] })) {
                await navigator.share({ files: [file], title: g ? plainT(g.title) : series ? series.name : rl }).catch(e => { if (e.name !== 'AbortError') throw e; });
            } else {
                const url = URL.createObjectURL(blob), el = Object.assign(document.createElement('a'), { href: url, download: name });
                document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
                toast(a === 'share' ? 'Saved: this browser can\'t share pictures' : 'Saved');
            }
        } catch (e) { console.error('[share]', e); toast('Couldn\'t draw the picture'); }
        finally { btn.disabled = false; btn.innerHTML = label; }
    }
    render();
}

// The round button beside a sheet's close button (React pages: ShareButton in assets/sheet.js)
export const shareIcon = SHARE_SVG;
