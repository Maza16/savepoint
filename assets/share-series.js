// Series share cards (Fable 5.2, backlog/share-card/series): A Lead, B Shelf, C Years, D Branches. ES module, plain strings.
//   seriesModel(raw) → the model the cards read; raw = a series of data/hub/series-games.json (scoped to a sub-series by
//   assets/share.js loadSeries, which also adds `first`, RA `shot` per started game from the game's own file)
//   seriesDesigns(m, ctx) → [{ id, name, kind, html }] for designsFor in assets/share-cards.js
// Styles: the "Series" block at the end of assets/share-cards.css, all under .sr (the game cards own .v/.va/.vb, .tc, .rows, .bar)

import { parseT, titleHtml, baseHtml, subLine } from './share-title.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EDS = [64, 128, 150, 200, 208, 300, 424];
const xboxImg = (u, w) => !u ? u : u.includes('store-images.s-microsoft.com') ? `${u}${u.includes('?') ? '&' : '?'}w=${w}` : u.includes('images-eds') ? `${u}&w=${EDS.find(x => x >= w) ?? 424}` : u;
const hm = m => m >= 600 ? `${Math.round(m / 60).toLocaleString('en')}h` : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
const pctL = p => p > 0 && p < 1 ? '<1%' : `${Math.floor(p)}%`;
const DONE = { ra: 'Mastered', steam: 'Perfect', xbox: 'Completed' };
const CON = { 'SNES/Super Famicom': 'SNES', 'NES/Famicom': 'NES', 'PlayStation Portable': 'PSP', 'PlayStation': 'PS1', 'PlayStation 2': 'PS2', 'Game Boy Advance': 'GBA', 'Game Boy Color': 'GBC', 'Nintendo DS': 'DS', 'Genesis/Mega Drive': 'Genesis' };
const plat = (g, short) => g.p === 'steam' ? 'Steam' : g.p === 'xbox' ? 'Xbox' : (short ? CON[g.console] : 0) || g.console || 'RetroAchievements';
const title = g => parseT(g.title).base;
// A game's name as HTML: the shortened name, with the RA tilde badges and subset of its full title (share-title.js)
const nameHtml = (g, m) => titleHtml(g.title, false, shortT(g, m));
// The same with the subset on its own line under the name (tiles, lines, captions); nameHtml stays for the Branches name list
const nameLn = (g, m) => baseHtml(g.title, shortT(g, m)) + subLine(g.title);
// In a tile or a line the series name is already on the card: "The Legend of Heroes: Trails in the Sky" → "Trails in the Sky",
// ".hack//Infection" → "Infection". Only at a separator (":", "-", "//"; "Devil May Cry 4 Special Edition" stays) and when
// enough is left to be a name
const shortT = (g, m) => { const t = title(g), n = m.series.toLowerCase(); if (!t.toLowerCase().startsWith(n)) return t;
    const rest = t.slice(n.length), sep = rest.match(/^\s*[:\-–\/]+\s*/); if (!sep) return t; const r = rest.slice(sep[0].length); return r.length >= 8 ? r : t; };
// An <img> with fallbacks (share.js swaps to the next address in data-alt when one fails)
const im = (srcs, cls = '', style = '', extra = '') => { const l = [].concat(srcs).filter(Boolean); return l.length ? `<img class="${cls}" src="${esc(l[0])}"${l.length > 1 ? ` data-alt="${esc(l.slice(1).join('|'))}"` : ''}${style ? ` style="${style}"` : ''}${extra} alt="">` : ''; };
const SA = 'https://cdn.akamai.steamstatic.com/steam/apps';

// ── The model: every game with its state; the accent is the best state reached in the series ──
const RANK = { done: 0, beaten: 1, progress: 2, none: 3 };
export function seriesModel(s) {
    const games = s.games.map(g => { const hasAch = g.total > 0, done = hasAch && g.unlocked >= g.total, started = hasAch && g.unlocked > 0;
        const st = done ? 'done' : started && g.beaten ? 'beaten' : started ? 'progress' : 'none';
        return { ...g, st, rank: RANK[st], pct: hasAch ? g.unlocked / g.total * 100 : 0 }; })
        .sort((a, b) => a.rank - b.rank || b.pct - a.pct || b.lastMs - a.lastMs);
    const n = st => games.filter(g => g.st === st).length, started = games.filter(g => g.st !== 'none');
    const best = n('done') ? 'done' : n('beaten') ? 'beaten' : 'progress';
    const doneP = [...new Set(games.filter(g => g.st === 'done').map(g => g.p))];
    return { name: s.name, series: s.series ?? s.name, kicker: s.kicker ?? 'Series', games, started, best, total: games.length,
        done: n('done'), beaten: n('beaten'), progress: n('progress'), none: n('none'),
        c: { done: 'var(--gold)', beaten: 'var(--silver)', progress: 'var(--steam)' }[best],
        doneWord: doneP.length === 1 ? DONE[doneP[0]].toLowerCase() : 'completed',
        minutes: games.reduce((t, g) => t + (g.minutes || 0), 0), ach: started.reduce((t, g) => t + g.unlocked, 0),
        lead: started[0], groups: s.groups };
}

const stWord = (g, long) => g.st === 'done' ? `★ ${long ? DONE[g.p] : '100%'}` : g.st === 'beaten' ? `Beaten${long ? ' · ' + pctL(g.pct) : ''}` : pctL(g.pct);
const on = (m, g) => g.st === m.best && g.st !== 'progress' ? ' best' : '';
const counts = m => [`${m.total} games`, m.done && `<b class="${m.best === 'done' ? 'c' : ''}">★ ${m.done} ${m.doneWord}</b>`, m.beaten && `<b class="${m.best === 'beaten' ? 'c' : ''}">${m.beaten} beaten</b>`, m.progress && `<b class="${m.best === 'progress' ? 'c' : ''}">${m.progress} in progress</b>`].filter(Boolean).map(x => `<span style="white-space:nowrap">${x}</span>`).join(' · ');
// The series as cells, one per game: solid = finished, part filled = in progress; the accent is the best state, the rest white
const cells = (games, m, gap = 4, h = 22) => `<div class="gc" style="gap:${gap}px;height:${h}px">${games.map(g => `<i>${g.st === 'none' ? '' : `<b class="${g.st === m.best ? 'on' : g.st === 'progress' ? 'p' : ''}" style="width:${g.st === 'progress' ? Math.max(18, g.pct) : 100}%"></b>`}</i>`).join('')}</div>`;
const ident = ctx => `<div class="id"><img class="av" src="${ctx.avatar}" alt=""><b>${esc(ctx.user)}</b><i></i><img class="mk" src="${ctx.mark}" alt=""><span>Savepoint</span></div>`;
const S = id => ({ hero: `${SA}/${id}/library_hero.jpg`, cap: `${SA}/${id}/capsule_616x353.jpg`, head: `${SA}/${id}/header.jpg` });
const banner = g => [g.icon, S(g.id).cap];   // series-games.json's Steam icon is the banner (headerUrl when Steam moved it)
const bgs = m => { const g = m.lead; const src = g.p === 'steam' ? banner(g) : g.p === 'xbox' ? xboxImg(g.art || g.icon, 640) : [g.shot, g.icon];
    return `${im(src, `bg${g.p === 'ra' ? ' px' : ''}`)}<div class="scrim"></div>`; };
// A game's art in a w × h box. Steam: the hero when the box is wider than the banner, else the banner (it has the logo).
// Xbox: the store hero at a width. RA (SteamGridDB sends no CORS): the icon at a whole multiple of 96px on the blurred
// in-game screenshot (the icon is the game's identity; a screenshot is one random moment, often mostly menus)
function pic(g, w, h, m) {
    const st = `width:${w}px;height:${h}px`, cls = `pic${m ? on(m, g) : ''}`;
    if (g.p === 'steam') return `<div class="${cls}" style="${st}">${im(w > 470 ? [S(g.id).hero, S(g.id).cap, g.icon] : banner(g), 'fill')}</div>`;
    if (g.p === 'xbox') return `<div class="${cls}" style="${st}">${im([xboxImg(g.art, w > 640 ? 1080 : 640), xboxImg(g.icon, 300)], 'fill')}</div>`;
    const blur = im([g.shot, g.icon], 'fill blur px');
    const s = Math.max(1, Math.min(4, Math.floor((h - 12) / 96))) * 96;
    return `<div class="${cls}" style="${st}">${blur}<div class="mid">${im(g.icon, 'px', `width:${s}px;height:${s}px`)}</div></div>`;
}
// A small cover at height h: Steam banner (460 × 215), RA icon (h = 96 or 192), Xbox box art (square)
const covW = (g, h) => g.p === 'steam' ? Math.round(h * 460 / 215) : h;
const cov = (g, h, m) => { const st = `width:${covW(g, h)}px;height:${h}px`, b = m ? on(m, g) : '';
    return g.p === 'steam' ? im(banner(g), `cv${b}`, st) : g.p === 'ra' ? im(g.icon, `cv px${b}`, st) : im(xboxImg(g.icon, 300), `cv${b}`, st); };
// As many covers as fit in `width`, the last place counting the rest
function fitCovers(list, width, h, gap) { const out = []; let x = 0;
    for (const g of list) { const w = covW(g, h); if (x + w > width) break; out.push(g); x += w + gap; }
    if (out.length < list.length) { while (out.length && x + h > width) x -= covW(out.pop(), h) + gap; }
    return [out, list.length - out.length]; }
const head = (m, f) => `<div class="lab c">${esc(m.kicker)}</div><h1 data-fit="${f}">${esc(m.name)}</h1>`;
const tally = m => `<div class="tly">${m.minutes ? `<div><b class="num">${hm(m.minutes)}</b><span>played</span></div>` : ''}<div><b class="num">${m.ach.toLocaleString('en')}</b><span>unlocks</span></div><div><b class="num">${m.started.length}<small>/${m.total}</small></b><span>started</span></div></div>`;
const leftCol = (m, ctx) => `<div class="l">${head(m, '66,34,2')}<p class="cnt">${counts(m)}</p><div class="sp"></div>${tally(m)}${cells(m.games, m, m.total > 40 ? 2 : 3, 14)}${ident(ctx)}</div>`;

// ── A · Lead: the game you got furthest in, big; the rest of the series as context ──
function leadCard(m, k, ctx) {
    const g = m.lead, wide = k === 'wide', others = m.started.slice(1);
    const kick = `${g.st === 'done' ? '★ ' + DONE[g.p] : g.st === 'beaten' ? 'Beaten' : 'Furthest in'} · ${esc(plat(g))}`;
    const cap = `<div class="cap"><div class="tx"><div class="k">${kick}</div><b class="hn${wide ? ' one' : ''}" data-fit="${wide ? '34,24,1' : '54,36,2'}">${titleHtml(g.title, true, shortT(g, m))}</b>
        <p><b>${g.unlocked}</b> of ${g.total} achievements${g.minutes ? ` · <b>${hm(g.minutes)}</b> played` : ''}</p></div><div class="num">${Math.floor(g.pct)}<small>%</small></div></div>`;
    // A few others: their covers at double size (story); else one line of small covers, the last place counting the rest
    const ch = !wide && others.reduce((x, o) => x + covW(o, 192) + 14, -14) <= 936 ? 192 : 96, [show, more] = fitCovers(others, wide ? 668 : 936, ch, wide ? 10 : 14);
    const also = !others.length ? '' : `<div class="also">${show.map(o => `<div>${cov(o, ch, m)}${wide ? '' : `<span class="${o.st === m.best ? 'c' : ''}">${stWord(o)}</span>`}</div>`).join('')}${more ? `<div><div class="plus">+${more}</div></div>` : ''}</div>`;
    if (!wide) return `<div class="card story sr sra" style="--c:${m.c}">${bgs(m)}<div class="safe">${head(m, '108,60,2')}<p class="cnt">${counts(m)}</p>${cells(m.games, m)}
        <div class="lead">${pic(g, 936, 520)}${cap}</div>${others.length ? '<div class="k dim">Also started</div>' : ''}${also}${m.none ? `<p class="rest"><b>${m.none}</b> not started</p>` : ''}${ident(ctx)}</div></div>`;
    return `<div class="card wide sr sra" style="--c:${m.c}">${bgs(m)}${leftCol(m, ctx)}<div class="rt"><div class="lead">${pic(g, 668, 330)}${cap}</div><div class="sp"></div>${also}</div></div>`;
}

// ── B · Shelf: every started game as a tile, full rows only; the untouched ones are a count ──
// R rows, each one tile or two. Every row is full: few games get whole rows, more share them, past 2R the last place counts the rest
function shelfRows(list, R) { const n = list.length, split = Math.max(0, Math.min(R, n - R)), full = Math.min(n, R) - split, cap = full + split * 2;
    const items = n > cap ? [...list.slice(0, cap - 1), { more: list.slice(cap - 1) }] : list, rows = []; let i = 0;
    for (let r = 0; r < full; r++) rows.push([items[i++]]); for (let r = 0; r < split; r++) rows.push([items[i++], items[i++]]);
    return rows; }
function shelfCard(m, k, ctx) {
    const wide = k === 'wide', W = wide ? 668 : 952, gap = wide ? 16 : 32, H = wide ? 124 : m.started.length <= 2 ? 300 : 205;
    // Past the last full tile: the other started games as small covers, two lines of them on a post
    const moreTile = (l, w) => { const [r1, x1] = fitCovers(l, w, 96, 10), two = !wide && x1 > 0, [r2, x2] = two ? fitCovers(l.slice(r1.length), w, 96, 10) : [[], x1];
        const line = (r, x) => `<div class="mrow">${r.map(g => cov(g, 96, m)).join('')}${x ? `<div class="plus" style="width:96px;height:96px">+${x}</div>` : ''}</div>`;
        return `<div class="tile" style="width:${w}px"><div class="more" style="height:${H}px">${line(r1, two ? 0 : x2)}${two ? line(r2, x2) : ''}</div><div class="tcp"><b class="one">${l.length} more started</b></div></div>`; };
    const tile = (g, w) => g.more ? moreTile(g.more, w)
        : `<div class="tile" style="width:${w}px">${pic(g, w, H, m)}<div class="tcp"><b class="one">${nameLn(g, m)}</b><span class="${g.st === m.best ? 'c' : ''}">${stWord(g, w > 400)}</span></div><div class="mb"><b class="${g.st === m.best ? 'on' : ''}" style="width:${g.pct}%"></b></div></div>`;
    const grid = `<div class="grid">${shelfRows(m.started, 3).map(r => `<div class="grow">${r.map(g => tile(g, r.length === 1 ? W : (W - gap) / 2)).join('')}</div>`).join('')}</div>`;
    const foot = `<p class="foot"><b>${m.started.length}</b> of ${m.total} started${m.minutes ? ` · <b>${hm(m.minutes)}</b> played` : ''} · <b>${m.ach.toLocaleString('en')}</b> unlocks</p>`;
    if (!wide) return `<div class="card post sr srb" style="--c:${m.c}">${bgs(m)}<div class="safe">${head(m, '92,52,1')}<p class="cnt">${counts(m)}</p>${grid}<div class="sp"></div>${cells(m.games, m, 4, 16)}${foot}${ident(ctx)}</div></div>`;
    return `<div class="card wide sr srb" style="--c:${m.c}">${bgs(m)}${leftCol(m, ctx)}<div class="rt">${grid}</div></div>`;
}

// ── C · Years: the series in the order you came to it, a row per year (by each game's first unlock) ──
function yearsCard(m, k, ctx) {
    const wide = k === 'wide', yr = t => new Date(t).getFullYear();
    const list = m.started.map(g => ({ ...g, y: yr(g.first || g.lastMs) })).sort((a, b) => (a.first || a.lastMs) - (b.first || b.lastMs));
    const y0 = list[0].y, y1 = Math.max(...list.map(g => yr(g.lastMs || g.first))), years = [...new Set(list.map(g => g.y))].map(y => [y, list.filter(g => g.y === y)]);
    // The arrow is drawn: Oxanium has no →, and the fallback glyph sat small on the baseline (Android). Square ends, a mitred
    // head and about the digits' stroke, so it reads as part of the numerals
    const span = `<div class="span num">${y0}${y1 > y0 ? `<svg class="ar" viewBox="0 0 56 40" fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="butt" stroke-linejoin="miter" aria-hidden="true"><path d="M0 20H48M32 4L48 20L32 36"/></svg>${y1}` : ''}</div>`;
    const sub = `<b>${list.length}</b> of ${m.total} games started${m.minutes ? ` · <b>${hm(m.minutes)}</b> played` : ''}`;
    const state = g => `<u class="${g.st === m.best ? 'c' : ''}">${stWord(g, true)}</u>`;
    // Wide: every year on one row, so the covers take the largest height that fits (Steam banners are 2.1× wide);
    // with names only from 128px. Past four games, or nothing fits, the small covers wrap like a strip
    const rowW = h => years.reduce((x, [, l]) => x + l.reduce((w, g) => w + covW(g, h) + 12, -12) + 22, -22);
    const wh = wide && list.length <= 4 ? [192, 160, 128].find(h => rowW(h) <= 1120) : null;
    const mode = wide ? (wh ? 'big' : 'strip') : list.length <= 4 ? 'big' : list.length <= 7 ? 'lines' : 'strip', h = wide ? wh ?? 96 : mode === 'big' ? 192 : 96;
    if (!wide) {
        // Every game is a line with its name while there is room (7 lines); past that the fullest years fold into a line of covers
        const fold = new Set(), cost = () => years.reduce((n, [y, l]) => n + (fold.has(y) ? 1.3 : l.length), 0);
        while (mode !== 'big' && cost() > 7) { const next = years.filter(([y, l]) => !fold.has(y) && l.length > 1).sort((a, b) => b[1].length - a[1].length)[0]; if (!next) break; fold.add(next[0]); }
        // One picture column for every line: banners and square icons in one box width, so the names start in one place
        const lines = list.filter(g => !fold.has(g.y)), bw = Math.max(h, ...lines.map(g => covW(g, h)));
        const line = g => `<div class="ln"><div class="cvb" style="width:${bw}px;height:${h}px">${cov(g, h, m)}</div><div><b>${nameLn(g, m)}</b><span>${state(g)} · ${esc(plat(g, true))}${g.minutes ? ` · ${hm(g.minutes)}` : ''}</span></div></div>`;
        const strip = l => { const r = [...l].sort((a, b) => a.rank - b.rank || b.pct - a.pct), [show, more] = fitCovers(r, 480, 96, 14);
            return `${show.map(g => `<div class="cc">${cov(g, 96, m)}<span class="${g.st === m.best ? 'c' : ''}">${stWord(g)}</span></div>`).join('')}${more ? `<div class="plus" style="width:96px;height:96px">+${more}</div>` : ''}
                <div class="tx"><b>${nameLn(r[0], m)}</b><span>and ${l.length - 1} more</span></div>`; };
        return `<div class="card story sr src" style="--c:${m.c}">${bgs(m)}<div class="safe">${head(m, '96,56,2')}${span}<p class="ysub">${sub}</p>
            <div class="rail ${mode}">${years.map(([y, l]) => `<div class="yg${fold.has(y) ? ' strip' : ''}"><div class="y num">${y}</div><div class="ys">${fold.has(y) ? strip(l) : l.map(line).join('')}</div></div>`).join('')}</div><div class="sp"></div>${cells(m.games, m)}${ident(ctx)}</div></div>`; }
    const oneRow = mode === 'strip' && rowW(h) <= 1120;
    const item = g => `<div class="cc" style="width:${covW(g, h)}px">${cov(g, h, m)}${mode === 'big' ? `<b>${nameLn(g, m)}</b>` : ''}<span class="${g.st === m.best ? 'c' : ''}">${stWord(g, mode === 'big')}</span></div>`;
    return `<div class="card wide sr src" style="--c:${m.c}">${bgs(m)}<div class="pad"><div class="top"><div>${head(m, '60,34,1')}</div><div>${span}<p class="ysub">${sub}</p></div></div>
        <div class="axis ${mode}">${years.map(([y, l]) => `<div class="yg"><div class="y num">${y}</div><div class="ys">${l.map(item).join('')}</div></div>`).join('')}</div>${oneRow ? `<div class="sp"></div><p class="cnt">${counts(m)}</p>${cells(m.games, m, m.total > 40 ? 3 : 4, 16)}` : '<div class="sp"></div>'}${ident(ctx)}</div></div>`;
}

// ── D · Branches: the sub-series, each with its own meter (only for a series with sub-series) ──
const subsOf = m => { const inG = new Set((m.groups || []).flatMap(g => g.keys)), rest = m.games.filter(g => !inG.has(g.key));
    return [...(m.groups || []), ...(rest.length ? [{ name: 'Other', keys: rest.map(g => g.key) }] : [])].map(s => { const games = m.games.filter(g => s.keys.includes(g.key)); return { name: s.name, games, started: games.filter(g => g.st !== 'none') }; }).filter(s => s.games.length); };
function branchCard(m, k, ctx) {
    const wide = k === 'wide', subs = subsOf(m);
    // Sub-series with something started get a row each, most started first; the untouched ones are one line of names
    const live = subs.filter(s => s.started.length).sort((a, b) => b.started.length - a.started.length), dead = subs.filter(s => !s.started.length);
    const n = live.length, gap = wide ? 8 : n <= 4 ? 16 : 10, H = wide ? Math.min(150, Math.floor((550 - (dead.length ? 44 : 0) - (n - 1) * gap) / n)) : n <= 2 ? 215 : n <= 4 ? 150 : n <= 5 ? 112 : 96;
    const ic = H >= 204 ? 192 : 96, aw = wide ? Math.min(300, Math.round(H * 460 / 215)) : 300;
    const art = g => H < 96 ? '' : g.p === 'ra' ? `<div class="art ra" style="width:${Math.max(H, 112)}px">${im(g.icon, 'px', `width:${ic}px;height:${ic}px`)}</div>`
        : `<div class="art" style="width:${aw}px">${im(g.p === 'steam' ? banner(g) : xboxImg(g.art || g.icon, 640), 'fill')}</div>`;
    const names = s => s.started.map(g => nameHtml(g, m)).join(' · ');
    const rows = `<div class="brs" style="gap:${gap}px">${live.map(s => `<div class="br" style="height:${H}px"><div class="tx"><b class="one">${esc(s.name)}</b>${H >= 112 ? `<p class="one">${names(s)}</p>` : ''}${cells(s.games, m)}</div>
        <div class="n num">${s.started.length}<small>/${s.games.length}</small></div>${art(s.started[0])}</div>`).join('')}
        ${dead.length ? `<div class="dead"><span class="k dim">Not started</span>${dead.map(s => `<span>${esc(s.name)} <b>${s.games.length}</b></span>`).join('')}</div>` : ''}</div>`;
    const fin = [m.done && `<b>★ ${m.done}</b> ${m.doneWord}`, m.beaten && `<b>${m.beaten}</b> beaten`].filter(Boolean).join(' · ');
    const tot = `<div class="tot"><div class="num">${m.started.length}<small>/${m.total}</small></div><p><b>games started</b>${wide ? '' : `<br>${fin ? fin + '<br>' : ''}${m.minutes ? `<b>${hm(m.minutes)}</b> played · ` : ''}<b>${m.ach.toLocaleString('en')}</b> unlocks`}</p></div>`;
    if (!wide) return `<div class="card post sr srd" style="--c:${m.c}">${bgs(m)}<div class="safe">${head(m, '92,52,1')}${tot}<div class="sp" style="flex:.4"></div>${rows}<div class="sp"></div>${ident(ctx)}</div></div>`;
    return `<div class="card wide sr srd" style="--c:${m.c}">${bgs(m)}<div class="l">${head(m, '66,34,2')}<div class="sp"></div>${tot}<p class="facts">${fin ? fin + '<br>' : ''}${m.minutes ? `<b>${hm(m.minutes)}</b> played · ` : ''}<b>${m.ach.toLocaleString('en')}</b> unlocks</p>${ident(ctx)}</div><div class="rt">${rows}</div></div>`;
}

// Lead and Years first (the picks), Shelf the post, Branches only with sub-series that have something started
// Shelf and Years need two started games: with one, Shelf is a lone tile and Years a single row (Lead says it better)
export function seriesDesigns(m, ctx) {
    if (!m.started.length) return [];
    const subs = subsOf(m), branches = m.groups?.length && subs.length >= 2 && subs.some(s => s.started.length), two = m.started.length >= 2;
    return [
        { id: 'sra-s', name: 'Lead', kind: 'story', html: leadCard(m, 'story', ctx) },
        two && { id: 'src-s', name: 'Years', kind: 'story', html: yearsCard(m, 'story', ctx) },
        two && { id: 'srb-p', name: 'Shelf', kind: 'post', html: shelfCard(m, 'post', ctx) },
        branches && { id: 'srd-p', name: 'Branches', kind: 'post', html: branchCard(m, 'post', ctx) },
        { id: 'sra-w', name: 'Lead', kind: 'wide', html: leadCard(m, 'wide', ctx) },
        two && { id: 'src-w', name: 'Years', kind: 'wide', html: yearsCard(m, 'wide', ctx) },
        two && { id: 'srb-w', name: 'Shelf', kind: 'wide', html: shelfCard(m, 'wide', ctx) },
        branches && { id: 'srd-w', name: 'Branches', kind: 'wide', html: branchCard(m, 'wide', ctx) },
    ].filter(Boolean);
}
