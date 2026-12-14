// Finished-games share cards in timeline style (Fable 5.2, backlog/share-card/completions): A · Timeline (story, post: the
// Completions page's month timeline as a card) and B · Months (wide: the year's twelve months as an axis, every finished game
// a tile on its month). Both take one year or all years. ES module, plain strings, next to the Shelf (share-cards.js).
//   doneModel(r, year) → P: the Completions share (completions/app.js shareShelf, kind 'shelf') cut to one year (null = all)
//   doneDesigns(P, ctx) → [{ id, name, kind, css, html, after }] for designsFor
// Timeline: newest first like the page (the game just finished is the one on top; the oldest fold into "+N earlier" at the
// bottom). Months: an axis, January to December. P.items is oldest first; layoutA reverses it. Styles: assets/share-done.css, adopted
// alone (design.css). Both designs fill their box after the card is in the page: `after(root)` (called by share.js before fit())
import { parseT, baseHtml, subLine } from './share-title.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EDS = [64, 128, 150, 200, 208, 300, 424];
const xboxImg = (u, w) => !u ? u : u.includes('store-images.s-microsoft.com') ? `${u}${u.includes('?') ? '&' : '?'}w=${w}` : u.includes('images-eds') ? `${u}&w=${EDS.find(x => x >= w) ?? 424}` : u;
const hm = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r && h < 100 ? `${h}h ${r}m` : `${h.toLocaleString('en')}h`) : `${r}m`; };
const hmBig = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}<small>h</small>${h < 100 && m % 60 ? `${m % 60}<small>m</small>` : ''}` : `${m}<small>m</small>`; };
const rr = r => r < 1 ? r.toFixed(1) : String(Math.round(r * 10) / 10);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const CON = { 'SNES/Super Famicom': 'SNES', 'NES/Famicom': 'NES', 'PlayStation Portable': 'PSP', 'PlayStation': 'PS1', 'PlayStation 2': 'PS2', 'Game Boy Advance': 'GBA', 'Game Boy Color': 'GBC', 'Game Boy': 'GB', 'Nintendo DS': 'DS', 'Genesis/Mega Drive': 'Genesis' };
const plat = g => g.p === 'steam' ? 'Steam' : g.p === 'xbox' ? 'Xbox' : CON[g.console] || g.console || 'RetroAchievements';
const TOPWORD = { all: 'completed', ra: 'mastered', steam: 'perfect', xbox: 'completed' }, TIER = { ra: 'Mastered', steam: 'Perfect', xbox: 'Completed' };
// ★ and the medal (Lucide 0.263.1 Medal, the page's beaten icon) are drawn: Oxanium has neither. Beaten is never a flag
const STAR = '<svg class="mk g" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>';
const MEDAL = '<svg class="mk s" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/></svg>';
const mk = e => e.top ? STAR : MEDAL, tierWord = e => e.top ? TIER[e.p] : 'Beaten';
const sl = s => subLine(s, 'sl');
// An <img> with fallbacks (share.js swaps to the next address in data-alt when one fails)
const im = (srcs, cls = '', style = '') => { const l = [].concat(srcs).filter(Boolean); return l.length ? `<img class="${cls}" src="${esc(l[0])}"${l.length > 1 ? ` data-alt="${esc(l.slice(1).join('|'))}"` : ''}${style ? ` style="${style}"` : ''} alt="">` : ''; };
const ident = ctx => `<div class="id"><img class="av" src="${ctx.avatar}" alt=""><b>${esc(ctx.user)}</b><i></i><img class="mk" src="${ctx.mark}" alt=""><span>Savepoint</span></div>`;
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';
const S = id => ({ hero: `${CDN}/${id}/library_hero.jpg`, cap: `${CDN}/${id}/capsule_616x353.jpg`, head: `${CDN}/${id}/header.jpg`, cover: `${CDN}/${id}/library_600x900.jpg` });
const bgUrl = g => !g ? '' : g.p === 'steam' ? (g.headerUrl || S(g.id).head) : g.p === 'xbox' ? xboxImg(g.hero || g.icon, 640) : g.shot || g.icon;
const bgs = g => g ? `${im(bgUrl(g), 'bg')}<div class="scrim"></div>` : '';

// ── The model: the page's list cut to a year ──
// r.items (completions/app.js shareShelf): { p, id, top, at (ms), y, mo, day, name, console, pt (lifetime), ym (minutes in its year,
// from the play log), fact, icon, shot, headerUrl, hero }; r.loggedFrom: the play log's first day (hours exist only from there)
export function doneModel(r, year) {
    const all = [...r.items].sort((a, b) => a.at - b.at), items = all.filter(e => year == null || e.y === year), now = new Date();
    const ys = [...new Set(all.map(e => e.y))].sort((a, b) => b - a);
    return { year, plat: r.plat, platName: r.platName, running: year === now.getFullYear(), nowYear: now.getFullYear(), nowMonth: now.getMonth(),
        top: items.filter(e => e.top).length, beaten: items.filter(e => !e.top).length,
        // Hours played in the year(s), from the play log only; null when the log doesn't reach the year. since: the log began within it
        minutes: !r.loggedFrom || (year != null && +r.loggedFrom.slice(0, 4) > year) ? null : items.reduce((a, e) => a + (e.ym || 0), 0),
        since: !r.loggedFrom ? null : year == null ? r.loggedFrom : r.loggedFrom > `${year}-01-01` && +r.loggedFrom.slice(0, 4) === year ? r.loggedFrom : null,
        years: ys.map(y => ({ y, n: all.filter(e => e.y === y).length })), items };
}

// The RA icon in a box h tall: a whole multiple of 96px when it fits, else 48px (half, scaled smoothly)
const raSize = h => h >= 96 ? Math.min(4, Math.floor(h / 96)) * 96 : h >= 48 ? 48 : h;
// A game's art in a w × h box. Steam: library_hero above the banner's 460px, else the banner. Xbox: the hero. RA: the icon on its
// own blurred screenshot (never the SteamGridDB pick: no CORS). data-rd, not data-ra: fit() in share-cards.js would force 96px
function pic(g, w, h, cls = '') {
    const st = `width:${w}px;height:${h}px`, c = `pic ${cls} ${g.top ? 'top' : ''}`;
    if (g.p === 'steam') { const a = S(g.id), l = w > 470 ? [a.hero, a.cap, g.headerUrl || a.head] : [g.headerUrl || a.head, a.cap];
        return `<div class="${c}" style="${st}">${im(l, 'fill')}</div>`; }
    if (g.p === 'xbox' && g.hero) return `<div class="${c}" style="${st}">${im(xboxImg(g.hero, w > 640 ? 1080 : 640), 'fill')}</div>`;
    const n = raSize(h), x = g.p === 'xbox', s = x ? Math.min(h, 96) : n;
    return `<div class="${c}" ${x ? '' : 'data-rd="1"'} style="${st}">${im(x ? xboxImg(g.icon, 256) : g.shot || g.icon, 'fill blur')}<div class="mid">${im(x ? xboxImg(g.icon, 256) : g.icon, x || n < 96 ? '' : 'px', `width:${s}px;height:${s}px`).replace('<img ', '<img data-icon="1" ')}</div></div>`;
}
// After layout: an RA icon in a big card takes the largest whole multiple of 96px the box has room for
function fitIcons(root) { root.querySelectorAll('.e.big .pic[data-rd]').forEach(p => { const n = raSize(p.clientHeight - 20), i = p.querySelector('[data-icon]'); if (!i) return; i.style.width = i.style.height = n + 'px'; i.classList.toggle('px', n >= 96); }); }
// A small cover in the page's shapes (the closed-year line): a banner for Steam, a square for RA and Xbox
const covW = (g, h) => g.p === 'steam' ? Math.round(h * 460 / 215) : h;
const cov = (g, h) => pic(g.p === 'xbox' ? { ...g, hero: null } : g, covW(g, h), h, 'edge');
// A square tile (the Shelf's): Steam's portrait cover, else its banner; RA icon on its blurred screenshot; Xbox box art
function tile(g, t) { const b = t < 80 ? 3 : 4, i = t - 2 * b, c = `tile ${g.top ? 'top' : ''}`, st = `width:${t}px;height:${t}px;border-width:${b}px`;
    if (g.p === 'steam') return `<div class="${c}" style="${st}">${im([g.coverUrl || S(g.id).cover, g.headerUrl || S(g.id).head], 'f')}</div>`;
    if (g.p === 'xbox') return `<div class="${c}" style="${st}">${im(xboxImg(g.icon, 256), 'f')}</div>`;
    const n = i >= 96 ? Math.floor(i / 96) * 96 : i >= 88 ? 96 : 48;   // an 88px box (96 less the border) still takes the 96px icon, cut by the frame
    return `<div class="${c}" style="${st}">${im(g.shot || g.icon, 'f blur')}<div class="mid">${im(g.icon, n >= 96 ? 'px' : '', `width:${n}px;height:${n}px`)}</div></div>`; }

// ── What a set says about itself ──
const accent = P => P.top ? 'var(--gold)' : 'var(--silver)';
const lab = P => `<div class="lab c">Finished games${P.platName ? ` <u>· ${esc(P.platName)}</u>` : ''}</div>`;
const n = P => P.items.length;
const newest = P => P.items[P.items.length - 1];
function head(P) {
    const tw = TOPWORD[P.plat] ?? 'completed', marks = [P.top ? `<span class="g">${STAR} ${P.top} ${tw}</span>` : '', P.beaten ? `<span class="s">${MEDAL} ${P.beaten} beaten</span>` : ''].filter(Boolean).join(' · ');
    const first = P.years[P.years.length - 1]?.y, hours = P.minutes >= 60 ? `<b>${Math.round(P.minutes / 60).toLocaleString('en-US')}h</b> played${P.since ? ` <u class="sn">since ${sinceOf(P)}</u>` : ''}` : '';
    if (P.year) return `<div class="hd"><div class="num">${P.year}</div><p><b>${n(P)}</b> game${n(P) === 1 ? '' : 's'} finished${P.running ? ' so far' : ''}<br>${marks}${hours ? `<br>${hours}` : ''}</p></div>`;
    return `<div class="hd"><div class="num">${n(P)}</div><p>game${n(P) === 1 ? '' : 's'} finished <b>since ${first}</b><br>${marks}${hours ? `<br>${hours}` : ''}</p></div>`;
}
// Groups in the order of the list given: the months of a year, or the years of all time
const keyOf = (P, e) => P.year ? e.mo : e.y;
// "17 Nov" within a year, "Nov 2026" on All years
const sinceOf = P => { const [y, m, d] = P.since.split('-').map(Number), mo = new Date(y, m - 1, d).toLocaleDateString('en-GB', { month: 'short' }); return P.year ? `${d} ${mo}` : `${mo} ${y}`; };
const groupsOf = (P, list = P.items) => { const out = []; for (const e of list) { const key = keyOf(P, e), g = out[out.length - 1]; if (g && g.key === key) g.items.push(e); else out.push({ key, label: P.year ? MON[e.mo] : String(e.y), items: [e] }); } return out; };

// ── A · Timeline ──
// Filled after layout: the list takes the height the card has left and picks its own zoom: big cards (few games) → rows of
// 3, 2 or 1 lines → the oldest folded into one "earlier" line at the bottom; all years: rows under year rings, or one line per year
const fact = (e, long) => !e.fact ? '' : e.top ? `${long ? 'Rarest unlock ' : ''}<u>${esc(e.fact.n)}</u>${e.fact.r != null ? ` · ${rr(e.fact.r)}%` : ''}` : `${long ? 'Beaten with ' : ''}<u>${esc(e.fact.n)}</u>${e.fact.r != null && long ? ` · ${rr(e.fact.r)}%` : ''}`;
const dm = e => `${e.day} ${MON[e.mo]}`;
const gut = (o, mh) => !o ? '' : `<div class="mo${o.cont ? ' cont' : ''}"><b>${o.label}</b>${o.count > 1 && !o.cont && mh >= 56 ? `<span>${o.count} games</span>` : ''}</div>${o.cont ? '' : '<i class="ring"></i>'}`;
function rowHtml(e, rh, wide, o) {
    const lines = rh >= 150 ? 3 : rh >= 96 ? 2 : 1, th = Math.min(rh, wide ? 96 : lines === 2 ? 110 : 131), tw = Math.round(th * 460 / 215), tier = `<b class="${e.top ? 'g' : 's'}">${tierWord(e)}</b>`;
    const tx = lines === 1 ? `<b class="nm one">${baseHtml(e.name)}</b>${sl(e.name)}`
        : lines === 2 ? `<b class="nm one">${baseHtml(e.name)}</b>${sl(e.name)}<span class="st one">${mk(e)} ${tier} · ${esc(plat(e))} · ${dm(e)}${e.pt ? ` · ${hm(e.pt)}` : ''}</span>`
        : `<b class="nm">${baseHtml(e.name)}</b>${sl(e.name)}<span class="st one">${mk(e)} ${tier} · ${esc(plat(e))}</span>${e.fact ? `<span class="st one">${fact(e, true)}</span>` : ''}`;
    const d = lines === 1 ? `<div class="d">${mk(e)}<span style="margin:0">${dm(e)}</span></div>` : lines === 2 ? '' : `<div class="d"><b>${dm(e)}</b>${e.pt ? `<span>${hm(e.pt)}</span>` : ''}</div>`;
    return `<div class="e l${lines}${o ? ' grp' : ''}${parseT(e.name).sub ? ' hs' : ''}" style="height:${rh}px">${gut(o, rh)}${pic(e, tw, th, 'edge')}<div class="tx">${tx}</div>${d}</div>`;
}
function bigHtml(e, per, kind, o, single) {
    const wide = kind === 'wide', f = single ? (wide ? '44,30,2' : '64,40,2') : wide ? '32,24,1' : '46,32,1';
    return `<div class="e big grp" style="height:${per}px;--mh:${per - (wide ? 96 : 140)}px">${gut(o, 200)}${pic(e, 800, 200, 'edge')}<div class="cap"><div class="tx"><div class="k">${mk(e)} <span class="${e.top ? 'g' : 's'}">${tierWord(e)}</span> · ${esc(plat(e))} · ${dm(e)}</div>
        <b class="hn${single ? '' : ' one'}" data-fit="${f}">${baseHtml(e.name)}</b>${sl(e.name)}${e.fact ? `<p class="one">${fact(e, true)}</p>` : ''}</div>${e.pt ? `<div><div class="num">${hmBig(e.pt)}</div><div class="pl">played</div></div>` : ''}</div></div>`;
}
// One year as one line: the year, its counts, its covers (wrapping); what does not fit is "+N"
function foldHtml(g, th, rows, W, rh, wide) {
    const top = g.items.filter(e => e.top).length, bt = g.items.length - top; let x = 0, r = 1, shown = 0;
    for (const e of g.items) { const w = covW(e, th) + 6; if (x + w - 6 > W - (shown < g.items.length - 1 && r === rows ? 70 : 0)) { if (r === rows) break; r++; x = 0; } x += w; shown++; }
    const marks = [top ? `${STAR} ${top}` : '', bt ? `${MEDAL} ${bt}` : ''].filter(Boolean).join(wide ? ' ' : '&nbsp; ');
    return `<div class="e fold grp" style="min-height:${rh}px"><div class="mo"><b>${g.label}</b><span>${marks}</span></div><i class="ring"></i><div class="strip">${g.items.slice(0, shown).map(e => cov(e, th)).join('')}${shown < g.items.length ? `<span class="plus">+${g.items.length - shown}</span>` : ''}</div></div>`;
}
function layoutA(box, P, kind) {
    const items = [...P.items].reverse(), wide = kind === 'wide', H = box.clientHeight, W = box.clientWidth, G = groupsOf(P, items), N = n(P), RG = wide ? 6 : 8, GG = wide ? 6 : 12, minRh = wide ? 40 : 58, maxRh = wide ? 150 : 170;
    if (!H || !N) return;
    box.style.setProperty('--rg', RG + 'px'); box.style.setProperty('--gg', GG + 'px');
    // Few games: each is a card with its art across
    const gapB = wide ? 20 : 30, per = Math.floor((H - (N - 1) * gapB) / N);
    if (per >= (wide ? 250 : 240)) { box.style.setProperty('--rg', '0px'); box.style.setProperty('--gg', gapB + 'px'); const p = Math.min(per, wide ? 550 : N === 1 ? 900 : 420);
        box.innerHTML = `<div class="col">${items.map(e => bigHtml(e, p, kind, { label: P.year ? MON[e.mo] : e.y, count: 1 }, N === 1)).join('')}</div>`; return; }
    const rhFor = (rows, groups) => Math.floor((H - (rows - 1) * RG - (groups - 1) * GG) / rows);
    const cap = Math.floor((H - (G.length - 1) * GG + RG) / (minRh + RG));
    // All years and more games than rows: one line per year
    if (!P.year && N > cap) { const gw = wide ? 236 : 176, w = W - gw, gapY0 = wide ? 8 : 20;
        for (const th of wide ? [48] : [64, 56, 48]) { const rowsOf = g => { let x = 0, r = 1; for (const e of g.items) { const cw = covW(e, th) + 6; if (x + cw - 6 > w) { r++; x = 0; } x += cw; } return r; };
            const maxRows = wide ? 1 : 3, hs = G.map(g => Math.max(wide ? 48 : 70, Math.min(maxRows, rowsOf(g)) * (th + 6) - 6)), sum = hs.reduce((a, v) => a + v, 0), gapY = th === 48 ? Math.max(2, Math.min(gapY0, Math.floor((H - sum) / Math.max(1, G.length - 1)))) : gapY0, tot = sum + (G.length - 1) * gapY;
            if (tot <= H || th === 48) { box.style.setProperty('--rg', '0px'); box.style.setProperty('--gg', gapY + 'px'); box.innerHTML = `<div class="col wideg">${G.map((g, i) => foldHtml(g, th, maxRows, w, hs[i], wide)).join('')}</div>`; return; } } }
    // Rows. Too many for the smallest row: the oldest go into one "earlier" line at the bottom
    let list = items, rest = [], g = G.length;
    while (list.length > 1 && rhFor(list.length + (rest.length ? 1 : 0), g) < minRh) { rest = [list[list.length - 1], ...rest]; list = list.slice(0, -1); g = new Set(list.map(e => keyOf(P, e))).size + 1; }
    const flat = []; let last = null;
    for (const e of list) { const key = keyOf(P, e); flat.push({ e, o: key !== last ? { label: P.year ? MON[e.mo] : e.y, count: P.items.filter(x => keyOf(P, x) === key).length } : null }); last = key; }
    if (rest.length) flat.push({ rest });
    const groups = flat.filter(r => r.o || r.rest).length, rh = Math.max(minRh, Math.min(maxRh, rhFor(flat.length, groups)));
    const more = r => { const th = Math.min(rh - 12, 48), w = W - (wide ? 82 : 146) - (wide ? 150 : 250); let x = 0, k = 0;
        for (const e of r) { if (x + covW(e, th) > w) break; x += covW(e, th) + 6; k++; }
        return `<div class="e more grp" style="height:${rh}px"><i class="ring"></i><div class="strip" style="flex-wrap:nowrap;flex:0 1 auto">${r.slice(0, k).map(e => cov(e, th)).join('')}</div><span class="plus" style="padding:0">+${r.length} earlier${P.year && !wide ? ` in ${P.year}` : ''}</span></div>`; };
    box.innerHTML = `<div class="col">${flat.map(r => r.rest ? more(r.rest) : rowHtml(r.e, rh, wide, r.o)).join('')}</div>`;
}
function timelineCard(P, k) {
    return `<div class="card ${k} va" style="--c:${accent(P)}">${bgs(newest(P))}<div class="safe">${lab(P)}${head(P)}<div class="tl" data-lay="a"></div>@@ID@@</div></div>`;
}

// ── B · Months ──
// One unit per month (a year) or per year (all years, the empty years too), oldest first like a calendar. Tiles overlap by the
// same step everywhere, so a longer row is always more games; nothing is hidden behind "+N"
function unitsOf(P) {
    if (P.year) return MON.map((l, m) => ({ label: l, long: MONL[m], items: P.items.filter(e => e.mo === m), future: P.running && m > P.nowMonth }));
    const ys = P.years.map(y => y.y), a = Math.min(...ys), b = Math.max(P.nowYear, ...ys), out = [];
    for (let y = a; y <= b; y++) out.push({ label: String(y), long: String(y), items: P.items.filter(e => e.y === y) });
    return out;
}
function layoutB(box, P) {
    const U = unitsOf(P), H = box.clientHeight, W = box.clientWidth, maxN = Math.max(...U.map(u => u.items.length));
    if (!H) return;
    const cw = W / U.length, T = Math.max(48, Math.min(96, Math.floor(cw) - 8)), room = H - 60 - 46, step = maxN > 1 ? Math.min(T + 6, (room - T) / (maxN - 1)) : T + 6;
    box.className = 'ax h'; box.style.setProperty('--ov', (step - T) + 'px');
    box.innerHTML = U.map(u => `<div class="uc${u.items.length ? ' on' : ''}">${u.items.map(e => tile(e, T)).join('')}${u.items.length ? `<span class="n" style="order:99">${u.items.length}</span>` : ''}<i class="${u.items.length ? 'ring' : 'dot'}"></i><span class="lb">${U.length > 12 ? "'" + u.label.slice(2) : u.label}</span></div>`).join('');
}
function facts(P) {
    const U = unitsOf(P), busy = U.reduce((m, u) => (u.items.length > m.items.length ? u : m)), long = P.minutes == null ? null : P.items.reduce((m, e) => ((e.ym || 0) >= 60 && (e.ym || 0) > (m?.ym ?? 0) ? e : m), null), rare = P.items.filter(e => e.fact?.r != null).sort((a, b) => a.fact.r - b.fact.r)[0];
    const f = []; if (n(P) > 1 && busy.items.length > 1) f.push([P.year ? 'Busiest month' : 'Busiest year', `${busy.long} · ${busy.items.length} games`]);
    // The number goes in the label, so a long name is the only thing an ellipsis can cut ("Most played · 12h", then the name)
    if (long) f.push(n(P) > 1 ? [`Most played · ${hm(long.ym).replace(/ \d+m$/, '')}`, parseT(long.name).base] : ['Played', hm(long.ym)]); else if (rare) f.push([`Rarest finish · ${rr(rare.fact.r)}%`, parseT(rare.name).base]);
    return f.length ? `<div class="f2">${f.map(([l, v]) => `<div><span>${l}</span><b>${esc(v)}</b></div>`).join('')}</div>` : '';
}
const monthsCard = P => `<div class="card wide vb" style="--c:${accent(P)}">${bgs(newest(P))}<div class="l">${lab(P)}${head(P)}${facts(P)}<div class="sp"></div>@@ID@@</div><div class="rc"><div class="ax" data-lay="b"></div></div></div>`;

const LAY = { a: layoutA, b: layoutB };
export function doneDesigns(P, ctx) {
    if (!P.items.length) return [];
    const after = k => root => { root.querySelectorAll('[data-lay]').forEach(b => LAY[b.dataset.lay](b, P, k)); fitIcons(root); };
    const card = (id, name, kind, html) => ({ id, name, kind, css: 'share-done.css', html: html.replace('@@ID@@', ident(ctx)), after: after(kind) });
    return [
        card('s26', 'Timeline', 'story', timelineCard(P, 'story')),
        card('p26', 'Timeline', 'post', timelineCard(P, 'post')),
        card('w27', 'Months', 'wide', monthsCard(P)),
    ];
}
