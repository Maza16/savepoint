// Period share cards (Fable, backlog/share-card/analytics): A Clock and B Week (when you play), C Lead and D Bands (most played),
// E Rarest (rarest finds). ES module, plain strings, for every Analytics period, All time too.
//   periodDesigns(R, ctx) → [{ id, name, kind, css, html }] for designsFor in assets/share-cards.js
//   R = analytics/app.js shareRecap: { kind, from, to, since, minutes, sessions, active, rhythm, played: { count, top }, rare: { list, tiers, rated } },
//   art and badges added by assets/share.js periodArt (Steam headerUrl, RA icon + shot, Xbox hero; rare img + d)
// Styles: assets/share-period.css, adopted on its own (design.css), so the class names here are short like the mockup's.
// RA icons in a flexible box get their whole multiple of 96px after layout: fit() in share-cards.js (.pic[data-ra])

import { titleHtml, parseT, baseHtml, subLine } from './share-title.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EDS = [64, 128, 150, 200, 208, 300, 424];
const xboxImg = (u, w) => !u ? u : u.includes('store-images.s-microsoft.com') ? `${u}${u.includes('?') ? '&' : '?'}w=${w}` : u.includes('images-eds') ? `${u}&w=${EDS.find(x => x >= w) ?? 424}` : u;
const hm = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
const hmBig = m => { m = Math.round(m); const h = Math.floor(m / 60); return h ? `${h}<small>h</small>${m % 60}<small>m</small>` : `${m}<small>m</small>`; };
const pctL = p => p > 0 && p < 1 ? '<1' : String(Math.round(p));
const rr = r => r < 1 ? r.toFixed(1) : String(Math.round(r * 10) / 10);
const hh = h => String(((h % 24) + 24) % 24).padStart(2, '0');
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const CON = { 'SNES/Super Famicom': 'SNES', 'NES/Famicom': 'NES', 'PlayStation Portable': 'PSP', 'PlayStation': 'PS1', 'PlayStation 2': 'PS2', 'Game Boy Advance': 'GBA', 'Game Boy Color': 'GBC', 'Nintendo DS': 'DS', 'Genesis/Mega Drive': 'Genesis' };
const plat = g => g.p === 'steam' ? 'Steam' : g.p === 'xbox' ? 'Xbox' : CON[g.console] || g.console || 'RetroAchievements';
// An <img> with fallbacks (share.js swaps to the next address in data-alt when one fails)
const im = (srcs, cls = '', style = '', extra = '') => { const l = [].concat(srcs).filter(Boolean); return l.length ? `<img class="${cls}" src="${esc(l[0])}"${l.length > 1 ? ` data-alt="${esc(l.slice(1).join('|'))}"` : ''}${style ? ` style="${style}"` : ''}${extra} alt="">` : ''; };
// A subset's name goes on its own line under the game's name (.sl), not beside it where a row's ellipsis cut it
const noSub = s => baseHtml(s), subL = s => subLine(s, 'sl one');
const ident = ctx => `<div class="id"><img class="av" src="${ctx.avatar}" alt=""><b>${esc(ctx.user)}</b><i></i><img class="mk" src="${ctx.mark}" alt=""><span>Savepoint</span></div>`;
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';
const S = id => ({ hero: `${CDN}/${id}/library_hero.jpg`, cap: `${CDN}/${id}/capsule_616x353.jpg`, head: `${CDN}/${id}/header.jpg` });
// Library art and the larger banner where Steam moved them
const moved = g => { const a = S(g.id); return { ...a, hero: g.heroUrl || a.hero, cap: g.capsuleUrl || a.cap }; };
const bgUrl = g => g.p === 'steam' ? (g.headerUrl || S(g.id).head) : g.p === 'xbox' ? xboxImg(g.hero || g.icon, 640) : g.shot || g.icon;
const bgs = g => g ? `${im(bgUrl(g), 'bg')}<div class="scrim"></div>` : '';

// The period as words: "Last 30 days", "December 2026 so far", "Oct to Dec 2026", "2026 so far", "All time". Playtime cards say where tracking began
// when the period starts before it ("2026 · since 26 Mar", "Since 26 Mar 2026")
const kd = k => new Date(k + 'T12:00:00');
const mon = k => kd(k).toLocaleDateString('en-GB', { month: 'short' });
function label(R) {
    const y = kd(R.to).getFullYear();
    return R.kind === '30d' ? 'Last 30 days' : R.kind === 'month' ? R.lab : R.kind === '3m' ? `${mon(R.from)} to ${mon(R.to)} ${y}` : R.kind === '12m' ? 'Last 12 months'
        : R.kind === 'year' ? `${y}${R.to.endsWith('-12-31') ? '' : ' so far'}` : 'All time';
}
const per = (R, play) => play && R.since ? (R.kind === 'all' ? `Since ${R.since}` : `${label(R).replace(' so far', '')} · since ${R.since}`) : label(R);

// A game's art in a w × h box: Steam hero above the banner's 460px, else the banner; Xbox hero; RA icon (sized by fit()) on its blurred screenshot
function pic(g, w, h) {
    const st = `width:${w}px;height:${h}px`;
    if (g.p === 'steam') { const a = moved(g), l = w > 470 ? [a.hero, a.cap, g.headerUrl || a.head] : [g.headerUrl || a.head, a.cap];
        return `<div class="pic" style="${st}">${im(l, 'fill')}</div>`; }
    if (g.p === 'xbox') return `<div class="pic" style="${st}">${im(xboxImg(g.hero || g.icon, w > 640 ? 1080 : 640), 'fill')}</div>`;
    return `<div class="pic" data-ra="1" style="${st}">${im(g.shot || g.icon, 'fill blur')}<div class="mid">${im(g.icon, 'px', 'width:96px;height:96px', ' data-icon="1"')}</div></div>`;
}
const covW = (g, h) => g.p === 'steam' ? Math.round(h * 460 / 215) : h;
const cov = (g, h) => g.p === 'steam' ? im([g.headerUrl || S(g.id).head, moved(g).cap], 'cv', `width:${covW(g, h)}px;height:${h}px`)
    : g.p === 'xbox' ? im(xboxImg(g.icon, h * 2), 'cv', `width:${h}px;height:${h}px`) : im(g.icon, 'cv px', `width:${h}px;height:${h}px`);

// ── A · Clock: 24 wedges, midnight at the top, length = minutes in that hour (all days). The part of the day with the most play
// (analytics/utils.js DAY_PARTS) is in the accent and named in the middle; the rest is white. fs = label size in px on the card
const PART_HOURS = { Morning: [5, 6, 7, 8, 9, 10, 11], Afternoon: [12, 13, 14, 15, 16], Evening: [17, 18, 19, 20, 21], Night: [22, 23, 0, 1, 2, 3, 4] };
const topPart = R => R.parts.reduce((m, x) => (x.share > m.share ? x : m));
function ringSvg(R, size, fs) {
    const C = 500, R0 = 236, R1 = 436, max = Math.max(1, ...R.hours), k = 1020 / size, on = PART_HOURS[topPart(R).name];
    const pt = (r, h) => { const a = h / 24 * 2 * Math.PI - Math.PI / 2; return [(C + r * Math.cos(a)).toFixed(1), (C + r * Math.sin(a)).toFixed(1)]; };
    const wedge = (h, r2) => { const [a, b, c, d] = [pt(r2, h + .06), pt(r2, h + .94), pt(R0, h + .94), pt(R0, h + .06)]; return `M${a} A${r2},${r2} 0 0 1 ${b} L${c} A${R0},${R0} 0 0 0 ${d} Z`; };
    // fill-opacity, not color-mix(): the picture export copies computed styles
    const bars = R.hours.map((v, h) => `<path d="${wedge(h, R1)}" ${on.includes(h) ? 'fill="#66c0f4" fill-opacity=".16"' : 'fill="#fff" fill-opacity=".055"'}/>` + (v ? `<path d="${wedge(h, R0 + Math.max(12, (R1 - R0) * v / max))}" ${on.includes(h) ? 'fill="#66c0f4"' : 'fill="#fff" fill-opacity=".34"'}/>` : '')).join('');
    const labs = [0, 6, 12, 18].map(h => { const [x, y] = pt(R1 + fs * k * 1.05, h); return `<text x="${x}" y="${y}" font-size="${fs * k}" font-family="Oxanium, sans-serif" font-weight="600" fill="#c6d4df" text-anchor="middle" dominant-baseline="central">${hh(h)}</text>`; }).join('');
    return `<svg viewBox="-10 -10 1020 1020">${bars}${labs}</svg>`;
}
const peakL = R => `${hh(R.peak.hour)}–${hh(R.peak.hour + 2)}`;
const ring = (R, size, fs) => { const t = topPart(R); return `<div class="ring">${ringSvg(R, size, fs)}<div class="mid"><div class="k">${t.name}<br>${t.range}</div><div class="num">${t.share}<small>%</small></div><p>of <b>${hm(R.total)}</b></p></div></div>`; };
const weekdays = R => { const mx = Math.max(1, ...R.weekdays); return `<div class="wd">${R.weekdays.map((v, i) => `<div class="${i === R.fav ? 'on' : ''}">${i === R.fav ? `<em>${R.favShare}%</em>` : ''}<s style="height:${(74 * v / mx).toFixed(1)}%"></s><span>${DAYS[i]}</span></div>`).join('')}</div>`; };
const startL = R => R.start == null ? '' : `${hh(Math.floor(R.start / 60))}:${String(R.start % 60).padStart(2, '0')}`;
// which = 'peak' (Clock: the peak is not its hero) or 'start' (Week: the peak is)
const facts = (R, which) => `<div class="f3">${which === 'peak' ? `<div><b class="num">${DAYS[R.peak.day]} ${peakL(R)}</b><span>Peak two hours</span></div>` : ''}<div><b class="num">${R.weekend}<small>%</small></b><span>Weekends</span></div><div><b class="num">${R.late}<small>%</small></b><span>After midnight</span></div>${which === 'start' && R.start != null ? `<div><b class="num">${startL(R)}</b><span>Usual start</span></div>` : ''}</div>`;
function clockCard(P, k, ctx) {
    const R = P.rhythm, lab = `<div class="lab c">Play rhythm <u>· ${esc(per(P, true))}</u></div>`, bg = bgs(P.played.top[0]);
    if (k === 'wide') return `<div class="card wide va">${bg}<div class="l">${lab}${weekdays(R)}${facts(R, 'peak')}<div class="sp"></div>${ident(ctx)}</div><div class="rc">${ring(R, 550, 22)}</div></div>`;
    return `<div class="card ${k} va">${bg}<div class="safe">${lab}${ring(R, k === 'post' ? 640 : 770, k === 'post' ? 24 : 26)}${weekdays(R)}${facts(R, 'peak')}<div class="sp"></div>${ident(ctx)}</div></div>`;
}

// ── B · Week: every hour of the week as a cell, shaded like the page's punchcard (√(value ÷ highest) cut at .25 / .5 / .75,
// one hue); the busiest two hours outlined
const shade = (v, max) => { if (!v) return ''; const r = Math.sqrt(v / max), o = r >= .75 ? 1 : r >= .5 ? .62 : r >= .25 ? .36 : .18; return `background:rgba(102,192,244,${o})`; };
const HOURS = Array.from({ length: 24 }, (_, i) => (i + 5) % 24);   // the day runs 05:00 → 05:00, as the page's parts of the day do
function weekCard(P, k, ctx) {
    const R = P.rhythm, max = Math.max(1, ...R.grid.flat()), tot = R.weekdays.reduce((a, v) => a + v, 0) || 1;
    const pk = new Set([R.peak.day * 24 + R.peak.hour, (R.peak.day * 24 + R.peak.hour + 1) % 168]);
    const cell = (d, h) => `<i class="${pk.has(d * 24 + h) ? 'pk' : ''}" style="${shade(R.grid[d][h], max)}"></i>`, sh = d => Math.round(100 * R.weekdays[d] / tot);
    const hero = `<div class="num hero">${DAYS[R.peak.day]} ${peakL(R)}</div>`, sub = `busiest two hours · <b>${R.peak.share}%</b> of ${hm(R.total)}`;
    const lab = `<div class="lab c">My week <u>· ${esc(per(P, true))}</u></div>`, bg = bgs(P.played.top[0]);
    if (k === 'story') { const grid = `<div class="grid"><span></span>${DAYS.map((d, i) => `<span class="${i === R.fav ? 'on' : ''}">${d}<b>${sh(i)}%</b></span>`).join('')}${HOURS.map(h => `<span class="h">${h % 6 === 0 ? hh(h) + ':00' : ''}</span>${DAYS.map((_, d) => cell(d, h)).join('')}`).join('')}</div>`;
        return `<div class="card story vb">${bg}<div class="safe">${lab}${hero}<div class="sub">${sub}</div>${grid}${facts(R, 'start')}<div class="sp"></div>${ident(ctx)}</div></div>`; }
    const grid = `<div class="grid">${DAYS.map((dn, d) => `<span class="${d === R.fav ? 'on' : ''}">${dn}</span>${HOURS.map(h => cell(d, h)).join('')}<span class="r ${d === R.fav ? 'on' : ''}">${sh(d)}%</span>`).join('')}<span></span><span></span>${[6, 12, 18, 0].map((h, i) => `<span class="h" style="grid-column:span ${i === 3 ? 5 : 6}">${hh(h)}:00</span>`).join('')}<span></span></div>`;
    if (k === 'post') return `<div class="card post vb">${bg}<div class="safe">${lab}${hero}<div class="sub">${sub}</div>${grid}${facts(R, 'start')}<div class="sp"></div>${ident(ctx)}</div></div>`;
    return `<div class="card wide vb">${bg}<div class="pad">${lab}<div class="top">${hero}<div class="sub">busiest two hours<br><b>${R.peak.share}%</b> of ${hm(R.total)}</div></div>${grid}<div class="sp"></div><div class="foot">${ident(ctx)}${facts(R, 'start')}</div></div></div>`;
}

// ── C · Lead: the most played game is the card, the next ones a short list ──
const gameFacts = g => [`<b>${pctL(g.share)}%</b> of play`, `<b>${g.days}</b> day${g.days === 1 ? '' : 's'}`, g.unlocks ? `<b>${g.unlocks}</b> unlock${g.unlocks === 1 ? '' : 's'}` : ''].filter(Boolean);
function leadCard(P, k, ctx) {
    const T = P.played.top, g = T[0], n = k === 'wide' ? 3 : 4, others = T.slice(1, 1 + n), big = k !== 'wide' && others.length <= 2, ch = big && others.every(o => o.p === 'ra') ? 192 : big ? 146 : 96;
    const lab = `<div class="lab c">Most played <u>· ${esc(per(P, true))}</u></div>`;
    const rows = others.length ? `<div class="rows">${others.map((o, i) => `<div class="ln"><span class="rk">${i + 2}</span>${cov(o, o.p === 'ra' ? (ch >= 192 ? 192 : 96) : ch)}<div class="tx"><b class="one">${noSub(o.name)}</b>${subL(o.name)}<div class="bar"><b style="width:${100 * o.m / g.m}%"></b></div></div><div class="v"><b>${hm(o.m)}</b><span>${pctL(o.share)}%</span></div></div>`).join('')}</div>` : '';
    const tot = `<b>${hm(P.minutes)}</b> across <b>${P.played.count}</b> game${P.played.count === 1 ? '' : 's'}`;
    const no1 = `No. 1 · ${esc(plat(g))}${g.done ? ' · ★ completed' : ''}`;
    if (k === 'wide') return `<div class="card wide vc">${bgs(g)}<div class="l">${lab}<div class="k" style="margin-top:22px">${no1}</div><b class="hn" data-fit="44,26,2">${titleHtml(g.name, true)}</b><div class="num big">${hmBig(g.m)}</div><p>${gameFacts(g).join(' · ')}<br>${tot}</p><div class="sp"></div>${ident(ctx)}</div>
        <div class="rc">${pic(g, 668, 216)}${rows}</div></div>`;
    const cap = `<div class="cap"><div class="tx"><div class="k">${no1}</div><b class="hn" data-fit="${k === 'post' ? '50,34,2' : '56,36,2'}">${titleHtml(g.name, true)}</b><p>${gameFacts(g).join(' · ')}</p></div><div class="num">${hmBig(g.m)}</div></div>`;
    return `<div class="card ${k} vc">${bgs(g)}<div class="safe">${lab}<div class="sub tot">${tot}</div><div class="lead">${pic(g, k === 'post' ? 952 : 936, 400)}${cap}</div>${rows ? `<div class="k dim">Then</div>${rows}` : ''}${ident(ctx)}</div></div>`;
}

// ── D · Bands: the period's play as bands, each as tall as the game's share of it. Every band keeps room for its text (and an
// RA icon at 96px), the rest is shared out by minutes
// (a band with a subset line needs `extra` more)
function bandHeights(list, H, gap, min, extra) { const mins = list.map(g => min + (parseT(g.name).sub ? extra : 0)), free = H - gap * (list.length - 1) - mins.reduce((a, v) => a + v, 0), tot = list.reduce((a, g) => a + g.m, 0) || 1;
    return list.map((g, i) => Math.round(mins[i] + Math.max(0, free) * g.m / tot)); }
function band(g, h, first, wide) {
    const tall = h >= (wide ? 190 : 300), n = Math.max(1, Math.min(tall ? 2 : 3, Math.floor((h - 16) / 96)));
    const art = g.p === 'steam' ? im([moved(g).hero, moved(g).cap, g.headerUrl || S(g.id).head], 'fill') : g.p === 'xbox' ? im(xboxImg(g.hero || g.icon, 1080), 'fill') : im(g.shot || g.icon, 'fill blur');
    const icon = g.p === 'ra' ? im(g.icon, 'ic px', `width:${n * 96}px;height:${n * 96}px`) : '';
    return `<div class="band${tall ? ' tall' : ''}${first ? ' first' : ''}" style="height:${h}px">${art}<div class="sc"></div><div class="in">${icon}<div class="tx"><b class="${tall ? '' : 'one'}">${noSub(g.name)}</b>${subL(g.name)}<span class="one"><u>${hm(g.m)}</u> · ${g.days} day${g.days === 1 ? '' : 's'} · ${esc(plat(g))}</span></div><div class="num pc">${pctL(g.share)}<small>%</small></div></div></div>`;
}
function bandsCard(P, k, ctx) {
    const wide = k === 'wide', T = P.played.top.slice(0, wide ? 4 : 5), more = P.played.count > T.length, H = wide ? 550 - (more ? 44 : 0) : (k === 'post' ? 838 : 990) - (more ? 50 : 0), hs = bandHeights(T, H, wide ? 6 : 8, wide ? 108 : 116, wide ? 26 : 34);
    const restN = P.played.count - T.length, restM = P.minutes - T.reduce((a, g) => a + g.m, 0);
    const bands = `<div class="bands">${T.map((g, i) => band(g, hs[i], i === 0, wide)).join('')}</div>${restN > 0 ? `<p class="more"><b>+${restN}</b> more game${restN === 1 ? '' : 's'} · <b>${hm(Math.max(0, restM))}</b></p>` : ''}`;
    const hero = `<div class="num hero">${hmBig(P.minutes)}</div>`, sub = `<div class="sub"><b>${P.played.count} games</b> · ${P.sessions} sessions</div>`;
    if (wide) return `<div class="card wide vd">${bgs(T[0])}<div class="l"><div class="lab c">Where the time went</div><div class="k dim" style="margin-top:8px">${esc(per(P, true))}</div>${hero}${sub}<div class="sp"></div>${ident(ctx)}</div><div class="rc">${bands}</div></div>`;
    return `<div class="card ${k} vd">${bgs(T[0])}<div class="safe"><div class="lab c">Where the time went <u>· ${esc(per(P, true))}</u></div>${hero}${sub}${bands}<div class="sp"></div>${ident(ctx)}</div></div>`;
}

// ── E · Rarest: the rarest unlock big, the next ones under it (one per game), the period's tiers as a strip. The site's rarity
// tiers (analytics/utils.js RARITY_TIERS); the card's accent is the tier of its rarest unlock
const TIERS = [{ label: 'Ultra rare', max: 5, color: '#e5b143' }, { label: 'Very rare', max: 10, color: '#c8901a' }, { label: 'Rare', max: 25, color: '#66c0f4' }, { label: 'Uncommon', max: 50, color: '#8f98a0' }, { label: 'Common', max: Infinity, color: '#546270' }];
const tier = r => TIERS.find(t => r < t.max) ?? TIERS[4];
// A badge in a box: RA 64px badges at a whole multiple (pixelated), Steam icons up to their 256px, Xbox pictures 16:9 through &w=
function badgeImg(u, s, cls = '') { if (u.p === 'xbox') return im(xboxImg(u.img || u.icon, Math.round(s * 16 / 9)), cls, `width:${Math.round(s * 16 / 9)}px;height:${s}px`);
    if (u.p === 'ra') { const n = Math.max(1, Math.floor(s / 64)) * 64; return im(u.img || u.icon, `${cls} px`, `width:${n}px;height:${n}px`); }
    return im(u.img || u.icon, cls, `width:${s}px;height:${s}px`); }
const gameLine = u => `<div class="gm">${im(u.p === 'xbox' ? xboxImg(u.icon, 128) : u.icon, u.p === 'ra' ? 'px' : '')}<span class="t one">${noSub(u.game)}</span><span style="flex-shrink:0;margin-left:-6px">· ${esc(plat(u))}</span></div>${subL(u.game)}`;
const OP = [1, .7, .45, .26, .14];
function tiersStrip(P, n = 3) { const t = P.rare.tiers, tot = P.rare.rated || 1, shown = t.map((v, i) => [v, i]).filter(([v]) => v).slice(0, n);
    const restN = tot - shown.reduce((a, [v]) => a + v, 0);
    return `<div class="tiers"><div class="tb">${t.map((v, i) => v ? `<i style="flex:${v};opacity:${OP[i]}"></i>` : '').join('')}</div><div class="tk">${shown.map(([v, i]) => `<span><i style="opacity:${OP[i]}"></i><b>${v.toLocaleString('en')}</b> ${TIERS[i].label.toLowerCase()}</span>`).join('')}${restN > 0 ? `<span><b>${restN.toLocaleString('en')}</b> more common</span>` : ''}</div></div>`; }
function rarestCard(P, k, ctx) {
    const L = P.rare.list, u = L[0], T = tier(u.r), wide = k === 'wide', n = (wide ? 4 : k === 'post' ? 3 : 4) - (!wide && u.n.length > 22 ? 1 : 0), others = L.slice(1, 1 + n);
    const xb = u.p === 'xbox', hs = wide ? (xb ? 100 : 128) : xb ? 238 : 256;
    const lab = `<div class="lab c">Rarest finds <u>· ${esc(per(P, false))}</u></div>`;
    const top = `<div class="top">${badgeImg(u, hs, 'bd')}<div><div class="num">${rr(u.r)}<small>%</small></div><p>of players have this<br><b>${T.label}</b></p></div></div>`;
    const rs = wide ? 96 : 128, rowBadge = o => o.p === 'xbox' ? badgeImg(o, wide ? 72 : 112) : `<div class="bx" style="width:${rs}px;height:${rs}px">${badgeImg(o, o.p === 'ra' ? (wide ? 64 : 128) : rs)}</div>`;
    const rows = `<div class="rows">${others.map(o => `<div class="ln">${rowBadge(o)}<div class="tx"><b class="one">${esc(o.n)}</b><span class="one">${noSub(o.game)} · ${esc(plat(o))}</span>${subL(o.game)}</div><div class="num"><i style="opacity:${OP[TIERS.indexOf(tier(o.r))]}"></i>${rr(o.r)}<small>%</small></div></div>`).join('')}</div>`;
    const h1 = f => `<h1 data-fit="${f}">${esc(u.n)}</h1>`;
    if (wide) return `<div class="card wide ve" style="--c:${T.color}">${bgs(u)}<div class="l">${lab}${top}${h1('44,28,2')}${gameLine(u)}${u.d ? `<p class="desc">${esc(u.d)}</p>` : ''}<div class="sp"></div>${ident(ctx)}</div><div class="rc">${rows}<div class="sp"></div>${tiersStrip(P)}</div></div>`;
    return `<div class="card ${k} ve" style="--c:${T.color}">${bgs(u)}<div class="safe">${lab}${top}${h1(k === 'post' ? '72,44,2' : '80,48,2')}${gameLine(u)}${others.length ? `<div class="k dim">Then</div>${rows}` : ''}${tiersStrip(P)}<div class="sp"></div>${ident(ctx)}</div></div>`;
}

// When each is offered: the rhythm cards need playtime; Bands needs two games; Rarest needs an unlock under 25% (a rarest find that's merely uncommon makes a grey card)
const DESIGNS = [
    ['21', 'Clock', clockCard, P => P.rhythm],
    ['22', 'Week', weekCard, P => P.rhythm],
    ['23', 'Lead', leadCard, P => P.played?.top.length],
    ['24', 'Bands', bandsCard, P => P.played?.top.length >= 2],
    ['25', 'Rarest', rarestCard, P => P.rare?.list.length && P.rare.list[0].r < 25],
];
export function periodDesigns(P, ctx) {
    return DESIGNS.filter(([, , , ok]) => ok(P)).flatMap(([n, name, fn]) =>
        [['s', 'story'], ['p', 'post'], ['w', 'wide']].map(([x, kind]) => ({ id: x + n, name, kind, css: 'share-period.css', html: fn(P, kind, ctx) })));
}
