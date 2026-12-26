// Share card designs (Fable 5.2, backlog/share-card/fable-5.2/cards.html) on real data. ES module, plain strings.
// designsFor(subject, ctx) → [{ id, name, kind: 'story' | 'post' | 'wide' | 'sticker', w, h, html }]
//   subject: { type: 'game', g } · { type: 'unlock', g, u } · { type: 'recap', r } · { type: 'series', m }   (models built by assets/share.js)
//   ctx: { user, avatar, mark }   (the identity row on every card)
// Styles: assets/share-cards.css, applied inside a shadow root. Markup and class names follow cards.html: keep in step.

import { seriesDesigns } from './share-series.js';
import { periodDesigns } from './share-period.js';
import { doneDesigns } from './share-done.js';
import { titleHtml, plainT, baseHtml, subLine } from './share-title.js';

export const SIZES = { story: [1080, 1920], post: [1080, 1350], wide: [1200, 630] };

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hm = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
const hmBig = m => { m = Math.round(m); return `${Math.floor(m / 60)}<small>h</small>${m % 60}<small>m</small>`; };
const hrs = m => m >= 60 ? `${Math.round(m / 60)}<small>h</small>` : `${Math.round(m)}<small>m</small>`;
const dm = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const dmy = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const dk = k => dm(k + 'T12:00');
const pc = (a, b) => { const p = b ? 100 * a / b : 0; return p > 0 && p < 1 ? '<1' : String(Math.floor(p)); };
const pw = (a, b) => b ? Math.min(100, 100 * a / b) : 0;
const rr = r => r == null ? null : r < 1 ? r.toFixed(1) : String(Math.round(r * 10) / 10);
const segs = (n, on, cls = '') => `<div class="segs ${cls}">${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('')}</div>`;
// An <img> with fallbacks: share.js swaps to the next address in data-alt when one fails
const im = (srcs, cls = '', style = '') => { const l = [].concat(srcs).filter(Boolean); return l.length ? `<img class="${cls}" src="${esc(l[0])}"${l.length > 1 ? ` data-alt="${esc(l.slice(1).join('|'))}"` : ''}${style ? ` style="${style}"` : ''} alt="">` : ''; };
const ident = (ctx, cls = '') => `<div class="id ${cls}"><img class="av" src="${ctx.avatar}" alt=""><b>${esc(ctx.user)}</b><i></i><img class="mk" src="${ctx.mark}" alt=""><span>Savepoint</span></div>`;

const TOP = new Set(['mastered', 'perfect', 'completed']);
// The one accent per card: platform colour in progress, silver beaten, gold for the top tier
// Beaten's mark: the medal of the site's status pills (Lucide medal, assets/sheet.js PILL_ICON), sized by its text
const MEDAL = '<svg class="md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/></svg>';
const mark = g => TOP.has(g.state) ? '★' : MEDAL;
// The card's accent; designs drawn in gold take it as --gold too (never on the gold tier: --gold: var(--gold) is a cycle and drops both)
const tint = g => TOP.has(g.state) ? `--c:${col(g)}` : `--c:${col(g)};--gold:${col(g)}`;
const ST = {
    progress:  { word: 'Started',   lab: 'In progress' },
    beaten:    { c: 'var(--silver)', word: 'Beaten',    lab: `${MEDAL} Beaten` },
    mastered:  { c: 'var(--gold)',   word: 'Mastered',  lab: '★ Mastered' },
    perfect:   { c: 'var(--gold)',   word: 'Perfect',   lab: '★ Perfect game' },
    completed: { c: 'var(--gold)',   word: 'Completed', lab: '★ Completed' },
};
// In progress is the site's blue on every platform: RA's own gold would read as Mastered
const col = g => ST[g.state].c ?? 'var(--steam)';
const lab = (g, short) => `${ST[g.state].lab} · ${esc(short ? SHORT[g.plat] ?? g.plat : g.plat)}${g.hc ? ' · <span class="hc">Hardcore</span>' : ''}`;
// Second fact under the count: play time (RA, Steam), else gamerscore (Xbox has no play time)
const fact2 = g => g.minutes ? `<b>${hm(g.minutes)}</b> played` : g.gsTotal ? `<b>${g.gs.toLocaleString('en')}</b> of ${g.gsTotal.toLocaleString('en')} G` : '';
const px = g => g.art.px ? 'px' : '';
const bgBlur = g => im(g.art.hero, `bg blur ${px(g)}`);
// The icon is square: .sq keeps it uncropped where the slot is a poster's shape
// In a circle a cover loses its title at both ends: the library art has none
const ringArt = g => g.p === 'steam' && g.art.hero && !g.art.flat ? im(g.art.hero) : g.art.flat ? `<div class="rf">${im(g.art.banner)}${im(g.art.banner)}</div>` : coverOrIcon(g);
const coverOrIcon = g => g.art.cover ? im(g.art.cover) : g.art.flat ? im(g.art.header, 'wd') : im(g.art.icon, g.p === 'ra' ? 'px sq' : 'sq');
const badge = a => im(a.img, a.px ? 'px' : '');
// Long console names in short, for the places with little room (wide cards, the Meter)
const SHORT = { 'SNES/Super Famicom': 'SNES', 'NES/Famicom': 'NES', 'PlayStation Portable': 'PSP', PlayStation: 'PS1', 'PlayStation 2': 'PS2', 'Game Boy Advance': 'GBA', 'Game Boy Color': 'GBC', 'Nintendo DS': 'DS', 'Nintendo 64': 'N64', 'Genesis/Mega Drive': 'Genesis' };
// The game's name: its own logo in a W × H box where it has one (share.js loadLogo), else written out
const nameOf = (g, W, H, fit) => { const l = g.art.logo; if (!l) return `<h1 data-fit="${fit}">${titleHtml(g.title, true)}</h1>`;
    const k = Math.min(W / l.w, H / l.h, 1.25); return `<img class="lg" src="${l.src}" style="width:${Math.round(l.w * k)}px;height:${Math.round(l.h * k)}px" alt="${esc(plainT(g.title))}">`; };
// On sharp art the state is a solid chip: coloured text can't be read on a picture
const chip = g => `<div class="chip2">${lab(g, true)}</div>`;
// The game's art sharp across the top, fading into its own blurred copy behind the card. Steam: the library art. Xbox: the
// poster's upper part (its wide art often has the title at one side). A Steam game without library art: its whole banner, a
// little lower. RA has only a low-resolution screenshot: it stays blurred, the icon is the picture
const band = (g, h) => g.p === 'ra' ? '' : g.art.flat ? `<div class="band flat" style="top:${Math.max(0, Math.round((h - 619) * .45))}px;height:619px">${im(g.art.banner)}</div>`
    : `<div class="band" style="height:${h}px">${g.p === 'xbox' && g.art.cover ? im(g.art.cover, '', 'object-position:50% 0') : im(g.art.hero, '', 'object-position:50% 30%')}</div>`;
const took = d => d < 60 ? [d, d === 1 ? 'day' : 'days'] : d < 730 ? [Math.round(d / 30.4), 'months'] : [Math.round(d / 365), 'years'];

// ── One game ─────────────────────────────────────────────────────────────────
// RA only (backlog/share-card/wall-v2, Fable): Showcase replaced the old Wall of every badge, locked ones grey.
// Showcase: one unlock big (rarest so far / the ending / rarest of the set), the rest of what you earned at whole
// multiples of the 64px badge, the set as a meter. Path: the progression achievements in order up to the win
// condition, only for sets that mark them. Classes live under .v / .va / .vb (share-cards.css, last block).
const bx = (a, x, on = true) => `<img class="px x${x}" src="${esc(on ? a.img : a.lock)}" alt="">`;
const TYPE = { progression: 'Progression', win_condition: 'Win condition', missable: 'Missable' };
const vchips = a => `<div class="chips">${a.r != null ? `<span class="c"><b style="color:inherit">${rr(a.r)}%</b> of players</span>` : ''}<span><b>${a.v}</b> ${a.v === 1 ? 'point' : 'points'}</span>${TYPE[a.type] ? `<span>${TYPE[a.type]}</span>` : ''}</div>`;
const vfacts = (g, days = true) => [`<b>${g.points}</b> of ${g.pointsTotal} points`, g.minutes ? `<b>${hm(g.minutes)}</b> played${days && g.state !== 'progress' && g.days != null ? ` · ${g.days} days` : ''}` : ''].filter(Boolean).join('<br>');
const vtot = (g, days) => `<div class="vtot"><div class="num">${g.unlocked}<small>/${g.total}</small></div><p>${vfacts(g, days)}</p></div>`;
const vhead = (g, fit) => `<div class="lab c">${lab(g, fit[0] < '5')}</div><h1 data-fit="${fit}">${titleHtml(g.title, true)}</h1>`;
const vbg = g => `${bgBlur(g)}<div class="scrim"></div>`;
// The set as cells, one per achievement in set order (lit = earned): as few rows as keep a cell at least `min` px
const cells = (g, W, gap, min, max) => {
    const n = g.achs.length; let per = n, size = 0;
    for (let r = 1; r <= 8; r++) { per = Math.ceil(n / r); size = Math.floor((W + gap) / per) - gap; if (size >= min) break; }
    size = Math.max(3, Math.min(max, size));
    return `<div class="cells" style="grid-template-columns:repeat(${per},${size}px)">${g.achs.map(a => `<i${a.on ? ' class="on"' : ''}></i>`).join('')}</div>`;
};
// Earned badges, newest first, all at one size: the biggest that holds them; past the last row a +N tile
const PACK = { story: [[3, 4, 2], [2, 7, 4], [1, 14, 7]], wide: [[2, 5, 2], [1, 10, 5]], wall: [[1, 10, 8]] };
const strip = (list, kind) => {
    if (!list.length) return '';
    const [x, per, rows] = PACK[kind].find(([, p, r]) => p * r >= list.length) ?? PACK[kind].at(-1), room = per * rows;
    const over = list.length > room ? list.length - (room - 1) : 0;
    return `<div class="strip vg z${x}">${list.slice(0, over ? room - 1 : room).map(a => bx(a, x)).join('')}${over ? `<div class="plus x${x}">+${over}</div>` : ''}</div>`;
};
const heroOf = g => g.state === 'beaten' ? [g.end, `The ending · ${dm(g.end.t)}`]
    : TOP.has(g.state) ? [g.rare ?? g.end, 'Rarest of the set'] : [g.rare ?? g.latest, g.rare ? 'Rarest so far' : 'Latest unlock'];
const showcase = (g, ctx, wide) => {
    const [h, word] = heroOf(g), rest = g.unl.filter(a => a !== h).reverse(), c = col(g);
    const hero = h ? `<div class="vhero">${bx(h, wide ? 3 : 4)}<div><div class="k">${word}</div><b class="hn" data-fit="${wide ? '32,22,2' : '52,36,2'}">${esc(h.n)}</b>${h.d ? `<p>${esc(h.d)}</p>` : ''}${vchips(h)}</div></div>` : '';
    if (!wide) return { id: 's6', name: 'Showcase', kind: 'story', html: `<div class="card story v va" style="--c:${c}">${vbg(g)}<div class="safe">${vhead(g, '76,44,3,236')}<div class="sp"></div>
        ${hero}${strip(rest, 'story')}<div class="sp"></div>${vtot(g)}${cells(g, 936, 4, 14, 28)}${ident(ctx)}</div></div>` };
    const big = rest.length > 50;      // a big set: every badge at 1×, the hero as a line on the left
    return { id: 'w3', name: 'Showcase', kind: 'wide', html: `<div class="card wide v va" style="--c:${c}">${vbg(g)}<div class="vl">${vhead(g, '44,28,3,140')}<div class="sp"></div>${vtot(g, false)}
        ${big && h ? `<p class="rare"><span class="k">${word}</span><br><b>${esc(h.n)}</b>${h.r != null ? ` · ${rr(h.r)}% of players` : ''}</p>` : ''}${cells(g, 412, 3, 8, 14)}${ident(ctx)}</div>
        <div class="vr">${big ? strip([...g.unl].reverse(), 'wall') : hero + strip(rest, 'wide')}</div></div>` };
};
const path = (g, ctx, wide) => {
    const steps = [...g.achs.filter(a => a.type === 'progression'), ...g.achs.filter(a => a.type === 'win_condition')];
    if (steps.length < 3) return null;
    const done = steps.filter(a => a.on).length, next = steps.find(a => !a.on), c = col(g);
    const L = wide ? (steps.length <= 20 ? [2, 5, 7, 7] : steps.length <= 32 ? [1, 8, 22, 32] : [1, 10, 3, 3]) : (steps.length <= 8 ? [3, 4, 56, 44] : steps.length <= 24 ? [2, 6, 32, 24] : steps.length <= 60 ? [1, 12, 15, 16] : [1, 14, 3, 3]);
    const [x, cols, gap, rgap] = L, room = cols * (wide ? (x === 2 ? 4 : steps.length <= 32 ? 4 : 5) : (x === 3 ? 2 : x === 2 ? 4 : steps.length <= 60 ? 5 : 8));
    // Too long: the stretch around where you are, and always the ending
    let show = steps; if (steps.length > room) { const at = Math.max(0, Math.min(steps.length - room, done - Math.floor(room / 2))); show = [...steps.slice(at, at + room - 1), steps.at(-1)]; }
    const track = `<div class="track z${x}" style="grid-template-columns:repeat(${cols},${x * 64}px);gap:${rgap}px ${gap}px;--g:${gap}px">${show.map((a, i) =>
        `<div class="tb x${x} ${a.on ? 'on' : a === next ? 'next' : 'off'}${a.type === 'win_condition' ? ' win' : ''}${i % cols === 0 ? ' f' : ''}"><img class="px" src="${esc(a.on ? a.img : a.lock)}" alt=""></div>`).join('')}</div>`;
    const e = g.state === 'progress' ? next : g.end, left = wide && x === 2 && show.length > 15;
    const nk = !e ? '' : g.state === 'progress' ? 'Next on the path' : `${kick(g)} · ${dmy(e.t)}`;
    const nx = !e ? '' : `<div class="nx">${e.on ? bx(e, 2) : `<img class="px x2 lk" src="${esc(e.lock)}" alt="">`}<div><div class="k">${nk}</div><b class="hn">${esc(e.n)}</b>${e.d ? `<p>${esc(e.d)}</p>` : ''}</div></div>`;
    const cnt = f => { const l = g.achs.filter(f); return [l.filter(a => a.on).length, l.length]; };
    const T = [['Story', [done, steps.length]], ['Missable', cnt(a => a.type === 'missable')], ['Other', cnt(a => !a.type)], ['Points', [g.points, g.pointsTotal]]].filter(t => t[1][1]);
    const tal = l => `<div class="vtal">${l.map(([n, [a, t]]) => `<div><span>${n}</span><b class="num${a >= t ? ' c' : ''}">${a}<small>/${t}</small></b><div class="bar"><b style="width:${100 * a / t}%"></b></div></div>`).join('')}</div>`;
    const sub = `<b>${g.unlocked}</b> of ${g.total} achievements${g.minutes ? ` · <b>${hm(g.minutes)}</b> played` : ''}`;
    if (!wide) return { id: 's17', name: 'Path', kind: 'story', html: `<div class="card story v vb" style="--c:${c}">${vbg(g)}<div class="safe">${vhead(g, '76,44,2,160')}<p class="vsub">${sub}</p>
        <div class="sec"><span class="lab">The story</span><span class="num">${done}<small>/${steps.length}</small></span></div>${track}${nx}<div class="sp"></div>${tal(T)}${ident(ctx)}</div></div>` };
    return { id: 'w16', name: 'Path', kind: 'wide', html: `<div class="card wide v vb" style="--c:${c}">${vbg(g)}<div class="vl">${vhead(g, '44,28,3,140')}<div class="sp"></div>${left && e ? `<p class="rare"><span class="k">${nk}</span><br><b>${esc(e.n)}</b></p>` : ''}
        <div class="vtot"><div class="num">${done}<small>/${steps.length}</small></div><p><b>story steps</b><br>${g.minutes ? `${hm(g.minutes)} played` : ''}</p></div>${tal(T.slice(1))}${ident(ctx)}</div>
        <div class="vr${x === 1 ? ' mid' : ''}">${track}${left ? '' : (x === 1 ? '' : '<div class="sp"></div>') + nx}</div></div>` };
};
const raStories = (g, ctx) => g.p === 'ra' ? [showcase(g, ctx, false), path(g, ctx, false)] : [];
const raWides = (g, ctx) => g.p === 'ra' ? [showcase(g, ctx, true), path(g, ctx, true)] : [];

// The set as squares filling a W × H box, earned ones solid (Bento's big tile)
const setCells = (g, W, H) => { const n = Math.max(1, g.total), gap = n > 120 ? 3 : n > 60 ? 5 : 8; let z = 0, per = 1;
    for (let p = 1; p <= n; p++) { const s = Math.min(Math.floor((W + gap) / p) - gap, Math.floor((H + gap) / Math.ceil(n / p)) - gap); if (s > z) { z = s; per = p; } }
    return `<div class="sq" style="grid-template-columns:repeat(${per},${z}px);grid-auto-rows:${z}px;gap:${gap}px">${Array.from({ length: n }, (_, i) => `<i${i < g.unlocked ? ' class="on"' : ''}></i>`).join('')}</div>`; };

// Finished only: Ending (the unlock that ended it) and Results (the run tallied)
const kick = g => g.state === 'beaten' ? 'The ending' : 'The last one';
// The finish in three numbers: when, how long, how many players got there
const tri = g => `<div class="tri">${[[dm(g.t), new Date(g.t).getFullYear()], g.minutes ? [hm(g.minutes), 'played'] : [`${g.unlocked}/${g.total}`, 'achievements'], g.end.r != null ? [`${rr(g.end.r)}%`, 'of players', 1] : null]
    .filter(Boolean).map(([v, l, c]) => `<div><b class="num${c ? ' c' : ''}">${v}</b><span>${l}</span></div>`).join('')}</div>`;
const ending = (g, kind, cls, ctx) => { const ic = im(g.end.img, `ic ${g.end.px ? 'px' : ''}`), ra = g.p === 'ra', wide = kind === 'wide';
    const nm = g.art.logo ? nameOf(g, ...(kind === 'story' ? [660, 230] : kind === 'post' ? [520, 170] : [330, 120])) : `<div class="gt1">${baseHtml(g.title)}${subLine(g.title)}</div>`;
    const tx = `<div class="kick">${kick(g)}</div><h1 data-fit="${kind === 'story' ? '104,60,2' : kind === 'post' ? '92,54,2' : '66,40,2'}">${esc(g.end.n)}</h1>${g.end.d ? `<div class="desc">${esc(g.end.d)}</div>` : ''}`;
    return wide ? `<div class="card wide en ${cls}" style="--c:${col(g)}">${ra || g.art.flat ? bgBlur(g) : im(g.art.hero, 'bg', 'left:0;top:0;width:100%;height:100%;object-position:60% 30%')}<div class="scrim"></div>
      <div class="safe">${ra ? `<div class="lab c">${lab(g)}</div>` : chip(g)}<div class="sp"></div><div class="rw">${ic}<div>${tx}</div></div><div class="sp"></div>${tri(g)}<div class="ftr">${ident(ctx)}${nm}</div></div></div>`
    : `<div class="card ${kind} en ${cls}${ra ? ' ra' : ''}${g.art.logo ? '' : ' nl'}" style="--c:${col(g)}">${bgBlur(g)}${band(g, kind === 'story' ? 960 : 640)}<div class="scrim"></div>
      <div class="safe">${ra ? `<div class="lab c">${lab(g)}</div>` : ''}<div class="sp"></div>${g.art.logo ? nm : ''}<div class="sp"></div>${ic}${ra ? '' : chip(g)}${tx}${g.art.logo ? '' : nm}${tri(g)}<div class="sp"></div>${ident(ctx)}</div></div>`; };
const rows = g => { const [n, u] = took(g.days ?? 0); const rare = g.state === 'beaten' ? g.end : g.rare; return [
    ['Achievements', `${g.unlocked}<small>of ${g.total}</small>`],
    g.points ? ['Points', `${g.points.toLocaleString('en')}`] : g.gsTotal ? ['Gamerscore', `${g.gs.toLocaleString('en')}`] : null,
    g.minutes ? ['Time played', hm(g.minutes)] : null,
    g.days != null ? ['First unlock to the finish', `${n}<small>${u}</small>`] : null,
    ['Finished', dmy(g.t)],
    rare?.r != null ? [g.state === 'beaten' ? 'Players who got this far' : 'Rarest unlock', `${rr(rare.r)}%`] : null,
].filter(Boolean); };
const word = (g, w, max) => `<div class="word" style="font-size:${Math.min(max, Math.floor(w / (ST[g.state].word.length * .66)))}px">${ST[g.state].word}</div>`;
const tally = (g, max) => `<div class="tally">${rows(g).slice(0, max).map(([l, v]) => `<div><span>${l}</span><i></i><b>${v}</b></div>`).join('')}</div>`;
const thumb = g => g.p === 'ra' ? im(g.art.icon, 'px', 'aspect-ratio:1;width:auto') : im(g.art.header);
const results = (g, kind, cls, max, ctx) => { const ra = g.p === 'ra';
    const nm = g.art.logo ? nameOf(g, ...(kind === 'story' ? [600, 220] : kind === 'post' ? [480, 160] : [380, 170])) : `<div class="gm">${thumb(g)}<b>${baseHtml(g.title)}${subLine(g.title)}</b></div>`;
    const on = `<div class="lab on">${esc(kind === 'wide' ? SHORT[g.plat] ?? g.plat : g.plat)}${g.hc ? ' · <span class="hc">Hardcore</span>' : ''}</div>`;
    return kind === 'wide'
    ? `<div class="card wide rs ${cls}${ra ? ' ra' : ''}" style="--c:${col(g)}">${bgBlur(g)}${ra || g.art.flat ? '' : `<div class="side">${im(g.art.hero)}</div>`}<div class="scrim"></div>
      <div class="l"><div class="sp"></div>${g.art.logo || ra ? nm + word(g, 540, 132) + on : word(g, 540, 132) + on + nm}<div class="sp"></div>${ident(ctx)}</div>${tally(g, max)}</div>`
    : `<div class="card ${kind} rs ${cls}${g.art.logo ? '' : ' nl'}${ra ? ' ra' : ''}" style="--c:${col(g)}">${bgBlur(g)}${band(g, kind === 'story' ? (g.art.logo ? 860 : 680) : g.art.logo ? 540 : 440)}<div class="scrim"></div>
      <div class="safe"><div class="sp"></div>${g.art.logo || ra ? nm : ''}${word(g, kind === 'story' ? 936 : 952, 210)}${on}${g.art.logo || ra ? '' : nm}${tally(g, ra ? 5 : max)}<div class="sp"></div>${ident(ctx)}</div></div>`; };
// Library: the game's page in a platform's library. Its art and logo, a status bar, the set as a bar, the newest unlocks
const library = (g, ctx, kind, ri, rai) => { const st = kind === 'story', ra = g.p === 'ra', n = st ? 2 : 1, per = ra ? 6 : 8, fin = g.state !== 'progress', P = pc(g.unlocked, g.total);
    const list = [...g.unl].reverse(), room = per * n, over = list.length > room ? list.length - room + 1 : 0;
    const cell = [[fin ? 'Finished' : 'Last unlock', fin ? dmy(g.t) : g.latest ? dmy(g.latest.t) : 'None yet'], g.minutes ? ['Play time', hm(g.minutes)] : g.gsTotal ? ['Gamerscore', g.gs.toLocaleString('en')] : null, ra && g.points ? ['Points', g.points.toLocaleString('en')] : null].filter(Boolean);
    return { id: st ? 's18' : 'p18', name: 'Library', kind, html: `
      <div class="card ${kind} lb" style="--c:${col(g)}">${bgBlur(g)}${band(g, st ? 1100 : 800)}<div class="scrim"></div><div class="safe"><div class="sp"></div>
        ${ri ? rai(st ? 480 : 288) : ''}${g.art.flat ? '' : nameOf(g, st ? 700 : 620, st ? 300 : 230, st ? '100,60,2' : '84,52,2')}
        <div class="pbar"><div class="stt">${ST[g.state].lab}</div>${cell.map(([l, v]) => `<div><span>${l}</span><b>${v}</b></div>`).join('')}</div>
        <div class="acl"><b>${g.unlocked}<small>/${g.total}</small></b><span>achievements</span><u>${P}%</u></div><div class="bar"><b style="width:${pw(g.unlocked, g.total)}%"></b></div>
        ${list.length ? `<div class="ics n${per}">${list.slice(0, over ? room - 1 : room).map(a => im(a.img, a.px ? 'px' : '')).join('')}${over ? `<i>+${over}</i>` : ''}</div>` : ''}
        ${ident(ctx, 'e')}</div></div>` }; };
// Road: five unlocks from the first to the finish (a quarter of the way each); beaten games stop at the win condition
const road = (g, ctx, wide) => {
    if (g.state === 'progress') return null;
    const u = g.state === 'beaten' && g.end?.t ? g.unl.filter(a => a.t <= g.end.t) : g.unl;
    if (u.length < 5) return null;
    const m = [0, .25, .5, .75, 1].map(f => u[Math.max(0, Math.ceil(u.length * f) - 1)]);
    if (g.state === 'beaten') m[4] = g.end;
    const days = g.days ?? 0, last = `${mark(g)} ${ST[g.state].word}`, c = col(g);
    const head = g.state === 'beaten' ? 'The road to the ending' : `The road to ${ST[g.state].word.toLowerCase()}`;
    const words = wide ? ['First', '25%', '50%', '75%', last] : ['First unlock', 'A quarter', 'Halfway', 'Three quarters', last];
    const foot = `<b>${days}</b> days${g.minutes ? ` · <b>${hm(g.minutes)}</b> played` : ''}${g.points ? ` · <b>${g.points}</b> points` : ''}`;
    return wide
        ? { id: 'w5', name: 'Road', kind: 'wide', html: `
        <div class="card wide w5" style="${tint(g)}">${bgBlur(g)}
          <div class="hroad">${m.map((a, i) => `<div><span class="dt">${dm(a.t)}</span><i class="dot"></i>${badge(a)}<b>${words[i]}</b><span>${esc(a.n)}</span></div>`).join('')}</div>
          <div class="safe"><div class="lab c">${head}</div><h1 data-fit="56,36,1">${titleHtml(g.title, true)}</h1><div class="sp"></div>
            <div class="foot2">${ident(ctx)}<p>${foot}</p></div></div></div>` }
        : { id: 's7', name: 'Road', kind: 'story', html: `
        <div class="card story s7" style="${tint(g)}">${bgBlur(g)}
          <div class="safe"><div class="lab c">${head}</div><h1 data-fit="88,52,2">${titleHtml(g.title, true)}</h1>
            <div class="road">${m.map((a, i) => `<div class="st"><div class="dt">${dm(a.t)}</div><div class="dot"></div>${badge(a)}<div class="tx"><b>${words[i]}</b><span>${esc(a.n)}</span></div></div>`).join('')}</div>
            <div class="foot">${foot}</div><div class="sp"></div>${ident(ctx)}</div></div>` };
};

// Every design for every state where it has what it needs: a cover (Poster, Plate, Cover story, Split), a finish
// (Ending, Results, Road, Card, Crest), RA story achievements (Path). One accent: col(g); designs drawn in gold take
// --gold from it too. In progress the "date" is today's and the second fact is play time or gamerscore.
const game = (g, ctx) => {
    const fin = g.state !== 'progress', top = TOP.has(g.state), c = col(g), P = pc(g.unlocked, g.total), W = pw(g.unlocked, g.total);
    const L = g.latest, recent = g.unl.slice(-5).reverse().slice(1);
    // RA games have no cover: their own icon stands in for it (Poster, Plate, Cover story, Split) and sits beside the title
    // on Banner and Bento, crisp at a whole multiple of 96px over the blurred screenshot. Not RA's placeholder icon
    const ri = g.p === 'ra' && g.art.icon && !/\/00000[12]\.png$/.test(g.art.icon) ? g.art.icon : null;
    const rai = s => im(ri, 'px rai', `width:${s}px;height:${s}px`);
    const head = (fit, i) => { const t = `<div class="lab c">${lab(g, true)}</div><h1 data-fit="${fit}">${titleHtml(g.title, true)}</h1>`; return ri ? `<div class="ti">${rai(i)}<div>${t}</div></div>` : t; };
    const when = fin ? g.t : Date.now();
    const done = fin ? `${ST[g.state].word.toLowerCase()} on ${dmy(g.t)}${g.minutes ? ` · ${hm(g.minutes)}` : ''}` : fact2(g);
    // The unlock under the Ring: the latest while playing, the one that ended it after
    const U = fin ? g.end : L, Uk = fin ? kick(g) : 'Latest unlock';
    const sty = tint(g);
    return [
        library(g, ctx, 'story', ri, rai),
        fin && { id: 's14', name: 'Ending', kind: 'story', html: ending(g, 'story', 's14', ctx) },
        // Poster and Plate without a portrait cover (Steam games that have none): built around the banner
        (g.art.cover || g.art.banner || ri) && { id: 's1', name: 'Poster', kind: 'story', html: `
        ${g.art.cover ? `<div class="card story s1" style="--c:${c}">${im(g.art.cover, 'bg', 'left:0;top:0;width:100%;height:100%')}<div class="scrim"></div>`
            : g.art.banner ? `<div class="card story s1 bn" style="--c:${c}">${im(g.art.banner, 'bg blur')}<div class="bnr">${im(g.art.banner)}</div>`
            : `<div class="card story s1 ri" style="--c:${c}">${bgBlur(g)}<div class="scrim"></div>`}
          <div class="safe end">${!g.art.cover && !g.art.banner ? `<div class="sp ric">${rai(576)}</div>` : ''}<div class="lab c">${lab(g)}</div>${g.art.cover || g.art.banner ? '' : `<h1 data-fit="112,64,3">${titleHtml(g.title, true)}</h1>`}
            <div class="row"><div class="num">${P}<small>%</small></div><p><b>${g.unlocked} of ${g.total}</b> achievements<br>${done}</p></div>
            <div class="bar"><b style="width:${W}%"></b></div>${ident(ctx)}</div></div>` },
        { id: 's10', name: 'Ring', kind: 'story', html: `
        <div class="card story s10" style="--c:${c}">${bgBlur(g)}
          <div class="safe ctr"><div class="lab c">${lab(g)}</div><div class="ring" style="--p:${W};--t:22px">${ringArt(g)}</div>
            <div class="num chip">${P}%</div><h1 data-fit="86,52,2">${titleHtml(g.title, true)}</h1><p>${g.unlocked} of ${g.total} achievements${g.minutes ? ` · ${hm(g.minutes)} played` : ''}</p>
            ${U ? `<div class="unl">${badge(U)}<div><span>${Uk} · ${dm(U.t)}</span><b>${esc(U.n)}</b></div></div>` : ''}<div class="sp"></div>${ident(ctx)}</div></div>` },
        fin && { id: 's15', name: 'Results', kind: 'story', html: results(g, 'story', 's15', 6, ctx) },
        (g.art.cover || g.art.banner || ri) && { id: 's3', name: 'Plate', kind: 'story', html: `
        <div class="card story s3${g.art.cover ? '' : g.art.banner ? ' bn' : ' ri'} ${top ? '' : g.state === 'beaten' ? 'fr-beaten' : 'fr-steam'}" style="${sty}">${!g.art.cover && g.art.banner ? im(g.art.banner, 'bg blur') : bgBlur(g)}
          <div class="safe ctr mid"><div class="lab c">${lab(g)}</div><div class="frame">${g.art.cover || g.art.banner ? im(g.art.cover ?? g.art.banner) : rai(480)}</div>
            ${g.art.cover || g.art.banner ? '' : `<h1 data-fit="64,44,2">${titleHtml(g.title, true)}</h1>`}
            <div class="tri"><div><b class="num c">${g.unlocked}/${g.total}</b><span>achievements</span></div>${g.minutes ? `<div><b class="num">${hm(g.minutes)}</b><span>played</span></div>` : ''}${fin
                ? `<div><b class="num">${dm(g.t)}</b><span>${new Date(g.t).getFullYear()}</span></div>` : `<div><b class="num">${P}%</b><span>complete</span></div>`}</div>
            ${ident(ctx)}</div></div>` },
        road(g, ctx, false),
        ...raStories(g, ctx),
        fin && { id: 'p13', name: 'Ending', kind: 'post', html: ending(g, 'post', 'p13', ctx) },
        { id: 'p2', name: 'Bento', kind: 'post', html: `
        <div class="card post p2" style="--c:${c}"><div class="bento${g.p === 'ra' ? ' rab' : ''}">
          <div class="a">${im(g.art.hero, px(g))}${g.art.flat ? chip(g) : g.art.logo ? `${nameOf(g, 460, 190)}${chip(g)}` : g.p !== 'ra' ? `${chip(g)}<h1 class="nh" data-fit="64,40,2">${titleHtml(g.title, true)}</h1>` : head('64,40,2', 192)}</div>
          <div class="b"><div class="num${String(P).length > 2 ? ' w3' : ''}">${P}<small>%</small></div>${setCells(g, 430, 250)}<p>${g.unlocked} of ${g.total} achievements</p></div>
          <div class="t"><div class="lab">${g.minutes ? 'Played' : 'Gamerscore'}</div><div class="num">${g.minutes ? hm(g.minutes) : (g.gs ?? 0).toLocaleString('en')}</div></div>
          <div class="t">${U ? `<div class="lab">${Uk} · ${dm(U.t)}</div><div class="u">${badge(U)}${esc(U.n)}</div><div class="ic">${recent.map(a => badge(a)).join('')}</div>` : '<div class="lab">No unlocks yet</div>'}</div>
          <div class="f">${ident(ctx)}<div class="lab">${dmy(when)}</div></div></div></div>` },
        fin && { id: 'p14', name: 'Results', kind: 'post', html: results(g, 'post', 'p14', 5, ctx) },
        library(g, ctx, 'post', ri, rai),
        ri && { id: 'p1', name: 'Cover story', kind: 'post', html: `
        <div class="card post p1${g.art.cover ? '' : ' ri'}" style="${sty}">${g.art.cover ? im(g.art.cover, 'bg', 'left:0;top:0;width:100%;height:100%;object-position:50% 20%') : bgBlur(g)}<div class="scrim"></div>
          <div class="safe"><div class="mast">SAVEPOINT</div><div class="strap"><span>${esc(ctx.user)}'s library</span><span>${dmy(when)}</span></div>${g.art.cover ? '<div class="sp"></div>' : `<div class="sp ric">${rai(384)}</div>`}
            <div class="lab c">${lab(g)}</div><h1 data-fit="92,56,2">${titleHtml(g.title, true)}</h1>
            <div class="lines"><div><b class="num">${g.unlocked}/${g.total}</b><span>${top ? 'every achievement' : 'achievements'}</span></div>${g.minutes ? `<div><b class="num">${hm(g.minutes)}</b><span>played</span></div>` : ''}${g.rare?.r != null ? `<div><b class="num c">${rr(g.rare.r)}%</b><span>rarest: ${esc(g.rare.n)}</span></div>` : ''}</div>
            ${ident(ctx)}</div></div>` },
        fin && { id: 'w13', name: 'Ending', kind: 'wide', html: ending(g, 'wide', 'w13', ctx) },
        (g.art.cover || ri) && { id: 'w1', name: 'Split', kind: 'wide', html: `
        <div class="card wide w1" style="--c:${c}">${bgBlur(g)}${g.art.cover ? im(g.art.cover, 'cv') : `<div class="cv cvi">${rai(288)}</div>`}
          <div class="safe"><div class="lab c">${lab(g, true)}</div><h1 data-fit="68,40,2">${titleHtml(g.title, true)}</h1><div class="sp"></div>
            <div class="row"><div class="num">${P}<small>%</small></div><p><b>${g.unlocked} of ${g.total}</b> achievements<br>${done}</p></div>
            <div class="bar"><b style="width:${W}%"></b></div>${ident(ctx)}</div></div>` },
        fin && { id: 'w14', name: 'Results', kind: 'wide', html: results(g, 'wide', 'w14', 5, ctx) },
        { id: 'w2', name: 'Banner', kind: 'wide', html: `
        <div class="card wide w2${ri ? ' ri' : g.art.flat ? ' fl' : ''}" style="${sty}">${im(g.art.hero, `bg ${px(g)}`, 'left:0;top:0;width:100%;height:100%;object-position:60% 30%')}<div class="scrim"></div>
          <div class="safe end">${g.art.flat ? chip(g) : g.art.logo ? `${chip(g)}<div class="sp"></div>${nameOf(g, 460, 210)}<div class="sp"></div>` : g.p !== 'ra' ? `${chip(g)}<h1 class="nh" data-fit="64,40,2">${titleHtml(g.title, true)}</h1>` : head('64,40,2', 192)}
            <div class="lines"><div><b class="num">${g.unlocked}/${g.total}</b><span>achievements</span></div>${g.minutes ? `<div><b class="num">${hm(g.minutes)}</b><span>played</span></div>` : ''}${g.rare?.r != null ? `<div><b class="num c">${rr(g.rare.r)}%</b><span>${fin ? 'rarest unlock' : 'rarest so far'}</span></div>` : ''}</div>${ident(ctx)}</div></div>` },
        road(g, ctx, true),
        ...raWides(g, ctx),
        { id: 'o1', name: 'Ring', kind: 'sticker', w: 200, h: 200, html: `
        <div class="ov o1" style="--c:${c}"><div class="ring" style="--p:${W}">${ringArt(g)}</div><div class="t">${baseHtml(g.title)}</div>${subLine(g.title)}<p>${P}%<span>${g.unlocked} of ${g.total}</span></p></div>` },
        { id: 'o6', name: 'Meter', kind: 'sticker', w: 320, h: 160, html: `
        <div class="ov o6" style="--c:${c}"><div class="hd">${coverOrIcon(g)}<div><div class="lab c">${ST[g.state].lab} · ${esc(SHORT[g.plat] ?? g.plat)}</div><div class="t" style="font-size:16px;margin-top:3px">${baseHtml(g.title)}</div>${subLine(g.title)}</div></div>
          ${segs(24, Math.round(24 * g.unlocked / Math.max(1, g.total)))}<div class="ft"><b>${P}%</b><span>${g.unlocked} of ${g.total}${g.minutes ? ` · ${hm(g.minutes)}` : g.gsTotal ? ` · ${g.gs} G` : ''}</span></div></div>` },
        fin && stickCase(g), fin && stickCrest(g),
        { id: 'o3', name: 'Counter', kind: 'sticker', w: 210, h: 150, html: `
        <div class="ov o3" style="--c:${c}"><div class="lab">${ST[g.state].lab}</div><div class="num">${g.unlocked}<small>/${g.total}</small></div><div class="t" style="font-size:11px;-webkit-line-clamp:1">${baseHtml(g.title)}</div>${subLine(g.title)}</div>` },
    ].filter(Boolean);
};

const frm = g => g.state === 'beaten' ? 'sv' : 'gd';
// The cover (RA: the icon and the name; no cover: the banner) as a collector's card in a gold or silver frame
const stickCase = g => { const ra = g.p === 'ra', wd = !ra && !g.art.cover, w = ra ? 170 : wd ? 256 : 168, h = ra ? 254 : wd ? 176 : 276;
    return { id: 'o10', name: 'Card', kind: 'sticker', w, h, html: `<div class="ov kc ${frm(g)}" style="width:${w}px;height:${h}px"><div class="in">${ra ? `${im(g.art.icon, 'px')}<div class="nm"><span data-fit="13,9,2,30">${esc(plainT(g.title))}</span></div>` : wd ? im(g.art.banner ?? g.art.hero) : im(g.art.cover)}<div class="ft"><div><b>${ST[g.state].lab.replace(/ game$/i, '')}</b><span>${dmy(g.t)}</span></div><em>${pc(g.unlocked, g.total)}<i>%</i></em></div></div></div>` }; };
// The key art on a shield, the state on its ribbon
const stickCrest = g => { const ra = g.p === 'ra';
    return { id: 'o11', name: 'Crest', kind: 'sticker', w: 250, h: 256, html: `<div class="ov kr ${frm(g)}"><div class="cw"><div class="sh"></div><div class="sh i">${ra ? im(g.art.hero, 'px') : g.p === 'xbox' && g.art.cover ? im(g.art.cover, '', 'object-position:50% 0') : im(g.art.hero)}<u></u></div>${ra ? `${im(g.art.icon, 'px ic')}<div class="rn"><span data-fit="14,9.5,2,30">${esc(plainT(g.title))}</span></div>` : g.art.logo ? nameOf(g, 158, 66) : g.art.flat ? '' : `<div class="nm">${esc(plainT(g.title))}</div>`}<div class="rb"><b>${ST[g.state].lab}</b></div><div class="dt">${g.unlocked}/${g.total} · ${dmy(g.t)}</div></div></div>` }; };
// ── One unlock ───────────────────────────────────────────────────────────────
const unlock = (g, u, ctx) => {
    const r = u.r, R = rr(r), rare = r != null && r < 10;
    const word = rare ? 'Rare unlock' : 'Achievement unlocked';
    const val = u.v ? (g.p === 'ra' ? ` · ${u.v} points` : ` · ${u.v} G`) : '';
    const list = [
        { id: 's4', name: 'Spotlight', kind: 'story', html: `
        <div class="card story s4" style="--c:var(--gold)">${bgBlur(g)}<div class="rays"></div>
          <div class="safe ctr">${im(u.img, `ach ${u.px ? 'px' : ''}`)}<div class="lab gold">${word} · ${dm(u.t)}</div><h1 data-fit="108,60,2">${esc(u.n)}</h1>
            ${r != null ? `<div class="of"><b>${R}%</b>of players have this</div><div class="scale"><i style="left:${Math.min(100, r)}%"></i></div><div><span>Rare</span><span>Common</span></div>` : u.d ? `<div class="of">${esc(u.d)}</div>` : ''}
            <div class="sp"></div><div class="game">${g.art.cover ? im(g.art.cover) : im(g.art.icon, g.p === 'ra' ? 'px' : '', 'width:108px;height:108px')}<span class="rtl">${baseHtml(g.title)}${subLine(g.title)}</span></div>${ident(ctx)}</div></div>` },
    ];
    if (r != null) list.push({ id: 'p4', name: 'One in a hundred', kind: 'post', html: `
        <div class="card post p4" style="--c:var(--gold)">${im(g.art.hero, `bg blur ${px(g)}`, 'opacity:.6')}
          <div class="safe"><div class="lab gold">${word} · ${esc(g.plat)}</div><div class="num hero">${R}<small>%</small></div><div class="of">of players have this one</div>
            <div class="dots">${Array.from({ length: 100 }, (_, i) => `<i class="${i < Math.max(1, Math.round(r)) ? 'on' : ''}"></i>`).join('')}</div>
            <div class="key"><i></i>Each dot is 1% of players</div><div class="sp"></div>
            <div class="what">${im(u.img, u.px ? 'px' : '', g.p === 'xbox' ? '' : 'width:180px')}<div><b>${esc(u.n)}</b><span>${baseHtml(g.title)}${val}${subLine(g.title)}</span></div></div>${ident(ctx)}</div></div>` });
    list.push({ id: 'w4', name: 'Ticket', kind: 'wide', html: `
        <div class="card wide w4" style="--c:var(--gold)"><div class="tk"><div class="l">${im(g.art.hero, `sh ${px(g)}`)}
          <div class="tx"><div class="hd">${im(u.img, `bd ${u.px ? 'px' : ''}`)}<div><div class="lab gold">${rare ? 'Rare unlock' : 'Unlocked'} · ${esc(g.plat)}</div><div class="n">${esc(u.n)}</div><div class="g">${baseHtml(g.title)}${val}${subLine(g.title)}</div></div></div><div class="sp"></div>${ident(ctx)}</div></div>
          <div class="r">${r != null ? `<div class="num">${R}<small>%</small></div><p>of players have this</p>
            <div class="dots">${Array.from({ length: 100 }, (_, i) => `<i class="${i < Math.max(1, Math.round(r)) ? 'on' : ''}"></i>`).join('')}</div>` : `<div class="num">${dm(u.t)}</div><p>${new Date(u.t).getFullYear()}</p>`}</div></div></div>` });
    list.push({ id: 'o2', name: 'Toast', kind: 'sticker', w: 320, h: 160, html: `
        <div class="ov o2"><div class="top"><img class="mk" src="${ctx.mark}" alt=""><span class="lab">${word}</span></div>
          <div class="mid">${im(u.img, u.px ? 'px' : '', 'object-fit:cover')}<div><b>${esc(u.n)}</b><span>${r != null ? `${R}% of players` : dm(u.t)}${val}</span></div></div><div class="btm">${baseHtml(g.title)} · ${esc(g.plat)}${subLine(g.title)}</div></div>` });
    // Pop: the notification as it came up, over the game
    const pop = kind => { const w = kind === 'wide', ra = g.p === 'ra'; const ri = ra && g.art.icon && !/\/00000[12]\.png$/.test(g.art.icon);
        return { id: w ? 'w19' : 'p19', name: 'Pop', kind, html: `
        <div class="card ${kind} pop" style="--c:var(--gold)">${ra ? bgBlur(g) : w ? im(g.art.hero, 'bg', 'left:0;top:0;width:100%;height:100%;object-position:50% 30%') : bgBlur(g) + band(g, 900)}<div class="scrim"></div>
          <div class="safe"><div class="sp"></div>${g.art.logo ? nameOf(g, w ? 460 : 600, w ? 200 : 260) : ra ? `<div class="gi">${ri ? im(g.art.icon, 'px rai', `width:${w ? 192 : 384}px;height:${w ? 192 : 384}px`) : ''}<div class="gt1">${baseHtml(g.title)}${subLine(g.title)}</div></div>` : ''}<div class="sp"></div>
            <div class="nt">${im(u.img, u.px ? 'px' : '')}<div><span class="lab gold">${word}</span>${g.art.logo || ra ? '' : `<i class="gn">${baseHtml(g.title)}</i>`}<b data-fit="${w ? '40,26,1' : '50,32,2'}">${esc(u.n)}</b>${u.d ? `<p>${esc(u.d)}</p>` : ''}</div>${r != null ? `<div class="pc"><b class="num">${R}<small>%</small></b><span>of players</span></div>` : ''}</div>
            <div class="ftr">${ident(ctx)}<span class="dt">${dmy(u.t)}</span></div></div></div>` }; };
    list.push(pop('post'), pop('wide'));
    if (rare) list.push({ id: 'o8', name: 'Gem', kind: 'sticker', w: 190, h: 210, html: `
        <div class="ov o8"><div class="hx"></div><div class="hx"><div class="num">${R}<small>%</small></div><div class="lab">Rare unlock</div><div class="t">${esc(u.n)}</div></div></div>` });
    return list;
};

const recapBg = t => t?.art ? im(t.art.hero, `bg blur ${t.art.px ? 'px' : ''}`) : '';

// ── A period (Analytics) ─────────────────────────────────────────────────────
const topRows = (list, n) => `<div class="tops">${list.slice(0, n).map(g => `<div>${im(g.icon, g.p === 'ra' ? 'px' : '')}<span>${baseHtml(g.name)}${subLine(g.name)}</span><b>${hm(g.m)}</b></div>`).join('')}</div>`;
const thirty = (R, ctx) => {
    const T = R, mxT = Math.max(1, ...T.bars.map(d => d.m)), mxU = Math.max(1, ...T.bars.map(d => d.u)), n = T.bars.length;
    const d30 = `<div class="d30" style="grid-template-columns:repeat(${n},1fr)">${T.bars.map(d => `<s><b class="${d.m ? '' : 'none'}" style="height:${d.m ? Math.max(3, 100 * d.m / mxT) : 0}%"></b></s>`).join('')}</div>
      <div class="u30" style="grid-template-columns:repeat(${n},1fr)">${T.bars.map(d => `<i style="${d.u ? `background:rgba(229,177,67,${(.3 + .7 * d.u / mxU).toFixed(2)})` : ''}"></i>`).join('')}</div>`;
    const turn = T.bars.findIndex((d, i) => i && d.k.endsWith('-01'));
    const ax = `<div class="ax"><span>${dk(T.from)}</span>${turn > 3 && turn < n - 7 ? `<span class="m" style="left:${100 * turn / n}%">${new Date(T.bars[turn].k + 'T12:00').toLocaleDateString('en-GB', { month: 'short' })}</span>` : ''}<span class="e">${dk(T.to)}</span></div>`;
    const key = `<div class="key"><i style="background:var(--c)"></i>time played<i style="background:var(--gold)"></i>unlocks that day</div>`;
    const facts = `played on <b>${T.active} days</b> · <u>${T.unlocks} unlocks</u>`;
    // This month passes its own words (lab, vs); 30 days uses these
    const lab = T.lab ?? 'Last 30 days', vs = T.vs ?? 'the 30 days before';
    const chg = T.dMin == null ? '' : T.dMin >= 0 ? `<b>▲ ${T.dMin}%</b> on ${vs}` : `<b>▼ ${-T.dMin}%</b> on ${vs}`;
    const hero = T.top[0]?.art, bt = recapBg(T.top[0]);
    return [
        { id: 's11', name: 'Thirty', kind: 'story', html: `
        <div class="card story s11">${bt}
          <div class="safe"><div class="lab c">${lab}</div><div class="num hero">${hmBig(T.minutes)}</div>
            <div class="sub">${facts}${chg ? `<br>${chg}` : ''}</div>${d30}${ax}${key}${topRows(T.top, 3)}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'p11', name: 'Thirty', kind: 'post', html: `
        <div class="card post p11">${bt}<div class="safe"><div class="lab c">${lab} · ${dk(T.from)} to ${dk(T.to)}</div><div class="num hero">${hmBig(T.minutes)}</div>
            <div class="sub">${facts}${chg ? ` · ${chg}` : ''}</div>${d30}${ax}${key}${topRows(T.top, 3)}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'w11', name: 'Thirty', kind: 'wide', html: `
        <div class="card wide w11">${hero ? im(hero.hero, `bg blur ${hero.px ? 'px' : ''}`, 'filter:blur(36px) brightness(.3) saturate(1.2)') : ''}
          <div class="l"><div class="lab c">${lab}</div><div class="num hero">${hmBig(T.minutes)}</div>
            <div class="sub">${facts}${chg ? `<br>${chg}` : ''}</div>${topRows(T.top, 2)}<div class="sp"></div>${ident(ctx)}</div>
          <div class="r">${d30}${ax}</div></div>` },
    ];
};
const season = (Q, ctx) => {
    const tile = m => { const g = m.top[0], a = g?.art || {};
        const img = !g ? '' : a.cover ? im(a.cover, 'a') : im(a.icon ?? g.icon, 'a px');
        return `<div>${img}<div class="sc"></div>
          <div class="b"><div class="lab">${m.name.slice(0, 3)}${m.partial ? '<small>so far</small>' : ''}</div><b class="num">${hrs(m.minutes)}</b><p><u>${m.unlocks} unlocks</u><span class="dy"> · ${m.active} days</span></p>${g ? `<div class="g${subLine(g.name) ? ' sub' : ''}"><span class="gb">${baseHtml(g.name)}</span>${subLine(g.name)}</div>` : ''}</div></div>`; };
    const best = [...Q.months].sort((a, b) => b.minutes - a.minutes)[0]?.top?.[0]?.art, bg = best ? im(best.hero, `bg blur ${best.px ? 'px' : ''}`) : '';
    const mxW = Math.max(1, ...Q.weeks.map(w => w.m));
    const weeks = `<div class="wk">${Q.weeks.map(w => `<s><b style="height:${Math.max(4, 100 * w.m / mxW)}%"></b></s>`).join('')}</div><div class="ax"><span>Hours per week</span><span class="e">${Q.weeks.length} weeks</span></div>`;
    const span = `${Q.months[0].name} to ${Q.months[2].name} ${Q.year}`;
    const facts = `played on <b>${Q.active} days</b> · <u>${Q.unlocks} unlocks</u> · ${Q.games} games`;
    return [
        { id: 's12', name: 'Season', kind: 'story', html: `
        <div class="card story s12">${bg}<div class="safe"><div class="lab c">${span}</div><div class="num hero">${hmBig(Q.minutes)}</div>
            <div class="sub">${facts}</div><div class="mo3">${Q.months.map(tile).join('')}</div>${weeks}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'p12', name: 'Season', kind: 'post', html: `
        <div class="card post p12">${bg}<div class="safe"><div class="lab c">${span}</div><div class="num hero">${hmBig(Q.minutes)}</div>
            <div class="sub">${facts}</div><div class="mo3">${Q.months.map(tile).join('')}</div>${weeks}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'w12', name: 'Season', kind: 'wide', html: `
        <div class="card wide w12">${bg}<div class="l"><div class="lab c">${Q.months[0].name.slice(0, 3)} to ${Q.months[2].name.slice(0, 3)} ${Q.year}</div><div class="num hero">${hmBig(Q.minutes)}</div>
            <div class="sub">played on <b>${Q.active} days</b><br><u>${Q.unlocks} unlocks</u> · ${Q.games} games</div><div class="sp"></div>${ident(ctx)}</div>
          <div class="mo3">${Q.months.map(tile).join('')}</div></div>` },
    ];
};
// This year / 12 months (S13, P10, W8): who, three numbers, unlocks per month, the games most played
const year = (Y, ctx) => {
    const mx = Math.max(1, ...Y.months.map(m => m.u)), top = Y.played?.top ?? [], N = Y.months.length;
    const big3 = `<div class="big3">${Y.minutes ? `<div><b class="num">${Math.round(Y.minutes / 60)}<small>h</small></b><span>played</span></div>` : ''}<div><b class="num c">${Y.unlocks.toLocaleString('en')}</b><span>unlocks</span></div><div><b class="num gold">${Y.finished}</b><span>completed</span></div></div>`;
    const who = `<div class="who"><img src="${ctx.avatar}" alt=""><div><b>${esc(ctx.user)}</b><div class="lab c">${esc(Y.title)}</div></div></div>`;
    const mos = `<img class="mos" src="${ctx.mosaic}" alt=""><div class="scrim"></div>`;
    const mon = `<div class="sec">Unlocks per month</div><div class="mon" style="--n:${N}">${Y.months.map(m => `<s><b class="${m.future ? 'n' : m.u === mx ? 'mx' : ''}" style="height:${100 * m.u / mx}%"></b></s>`).join('')}</div><div class="ml" style="--n:${N}">${Y.months.map(m => `<span>${m.l}</span>`).join('')}</div>`;
    // A cover each: Steam's portrait, else the banner; Xbox and RA the picture over its blurred copy (RA crisp at 96px steps)
    const cov = (g, x) => { const S = `https://cdn.akamai.steamstatic.com/steam/apps/${g.id}/`;
        return `<div class="cvt">${g.p === 'steam' ? im([g.coverUrl, `${S}library_600x900.jpg`, g.headerUrl, `${S}header.jpg`], 'f') : g.p === 'xbox' ? im(g.icon, 'f') : `${im(g.shot || g.icon, 'f bl')}${im(g.icon, 'px mi', `width:${96 * x}px;height:${96 * x}px`)}`}<b>${hrs(g.m ?? g.minutes)}</b></div>`; };
    const most = (n, x) => top.length ? `<div class="sec">Most played</div><div class="cvs">${top.slice(0, n).map(g => cov(g, x)).join('')}</div>` : '';
    return [
        { id: 's13', name: 'Year', kind: 'story', html: `<div class="card story yr s13">${mos}<div class="safe">${who}${big3}<div class="sp"></div>${mon}<div class="sp"></div>${most(5, 1)}<div class="sp"></div>${ident(ctx, 'solo')}</div></div>` },
        { id: 'p10', name: 'Year', kind: 'post', html: `<div class="card post yr p10">${mos}<div class="safe">${who}${big3}<div class="sp"></div>${mon}<div class="sp"></div>${most(5, 1)}<div class="sp"></div>${ident(ctx, 'solo')}</div></div>` },
        { id: 'w8', name: 'Year', kind: 'wide', html: `<div class="card wide yr w8">${mos}<div class="safe"><div class="l">${who}${big3}<div class="sp"></div>${mon}<div class="sp"></div>${ident(ctx, 'solo')}</div>
            ${top.length ? `<div class="cvs c3">${top.slice(0, 3).map((g, i) => cov(g, i ? 1 : 2)).join('')}</div>` : ''}</div></div>` },
    ];
};

// ── Finished games (Completions): the shelf, gold for the top tier, silver for beaten (P9, W10; the story is new) ──
const TOPWORD = { all: 'completed', ra: 'mastered', steam: 'perfect', xbox: 'completed' };
const shelf = (S, ctx) => {
    const top = S.items.filter(c => c.top).length, beaten = S.items.length - top;
    // The largest square that puts every game in a W × H box, never under `min` (then the last tile counts the rest)
    const grid = (W, H, gap, min, maxC, room) => { const n = Math.min(S.items.length, room); let z = min, c = maxC;
        for (let k = 2; k <= maxC; k++) { const s = Math.floor((W - gap * (k - 1)) / k); if (Math.ceil(n / k) * (s + gap) - gap <= H) { z = s; c = k; break; } }
        return `style="--z:${z}px;grid-template-columns:repeat(${c},${z}px);gap:${gap}px;justify-content:${z === min ? 'space-between' : 'start'}"`; };
    const tiles = n => { const over = S.items.length > n, list = S.items.slice(0, over ? n - 1 : n);
        return list.map(c => im(c.tile, `${c.p === 'ra' ? 'px ' : ''}${c.top ? '' : 'bt'}`)).join('') + (over ? `<div class="more">+${S.items.length - n + 1}</div>` : ''); };
    const split = br => `<b>★ ${top} ${TOPWORD[S.plat]}</b>${beaten ? `${br}<u>${beaten} beaten</u>` : ''}`;
    const kick = `Finished · ${[S.year ?? (S.plat === 'all' ? 'all time' : null), S.plat === 'all' ? null : esc(S.platName)].filter(Boolean).join(' · ')}`;
    return [
        { id: 's16', name: 'Shelf', kind: 'story', html: `
        <div class="card story p9 s16" style="--c:var(--gold)"><div class="safe"><div class="sp"></div><div class="lab gold">${kick}</div>
          <div class="hd"><div class="num">${S.items.length}</div><p>games finished<br>${split(' · ')}</p></div>
          <div class="shelf" ${grid(936, 1056, 18, 161, 5, 30)}>${tiles(30)}</div><div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'p9', name: 'Shelf', kind: 'post', html: `
        <div class="card post p9" style="--c:var(--gold)"><div class="safe">${S.items.length > 20 ? '' : '<div class="sp"></div>'}<div class="lab gold">${kick}</div>
          <div class="hd"><div class="num">${S.items.length}</div><p>games finished<br>${split(' · ')}</p></div>
          <div class="shelf" ${grid(952, 930, 18, 172, 5, 25)}>${tiles(25)}</div><div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'w10', name: 'Shelf', kind: 'wide', html: `
        <div class="card wide w10" style="--c:var(--gold)"><div class="safe"><div class="l"><div class="lab gold">${kick}</div><div class="num">${S.items.length}</div>
          <p>games finished<br>${split('<br>')}</p><div class="sp"></div>${ident(ctx)}</div></div>
          <div class="shelf" ${grid(716, 534, 10, 94, 7, 35)}>${tiles(35)}</div></div>` },
    ];
};

// ── The last 7 days (Activity): hours as bars, unlocks above them, the top games (S9, W6; the post is S9 at 4 : 5) ──
const week = (W, ctx) => {
    const mx = Math.max(1, ...W.days.map(d => d.m));
    const wd = k => new Date(k + 'T12:00').toLocaleDateString('en-GB', { weekday: 'narrow' });
    const bars = pct => `<div class="bars">${W.days.map(d => `<div>${d.u ? `<u>+${d.u}</u>` : ''}<b class="${d.m ? '' : 'z'}" style="height:${d.m ? Math.max(3, pct * d.m / mx) : 0}%"></b></div>`).join('')}</div>
      <div class="days">${W.days.map(d => `<span>${wd(d.k)}</span>`).join('')}</div>`;
    const kick = `My week · ${dk(W.from)} to ${dk(W.to)}`;
    const sub = `played across ${W.games} game${W.games === 1 ? '' : 's'} · <b>${W.unlocks} unlock${W.unlocks === 1 ? '' : 's'}</b>`;
    const hero = W.top[0]?.art;
    const bg = hero ? im(hero.hero, `bg blur ${hero.px ? 'px' : ''}`) : '';
    return [
        { id: 's9', name: 'Week', kind: 'story', html: `
        <div class="card story s9" style="--c:var(--steam)">${bg}
          <div class="safe"><div class="lab c">${kick}</div><div class="num hero">${hmBig(W.minutes)}</div><div class="sub">${sub}</div>
            ${bars(82)}${topRows(W.top, 3)}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'p16', name: 'Week', kind: 'post', html: `
        <div class="card post s9 p16" style="--c:var(--steam)">${bg}
          <div class="safe"><div class="lab c">${kick}</div><div class="num hero">${hmBig(W.minutes)}</div><div class="sub">${sub}</div>
            ${bars(82)}${topRows(W.top, 2)}<div class="sp"></div>${ident(ctx)}</div></div>` },
        { id: 'w6', name: 'Week', kind: 'wide', html: `
        <div class="card wide w6" style="--c:var(--steam)">${bg}
          <div class="safe"><div class="l"><div class="lab c">${kick}</div><div class="num hero">${hmBig(W.minutes)}</div>
            <div class="sub">across ${W.games} game${W.games === 1 ? '' : 's'} · <b>${W.unlocks} unlock${W.unlocks === 1 ? '' : 's'}</b></div>${topRows(W.top, 2)}<div class="sp"></div>${ident(ctx)}</div></div>
          <div class="r">${bars(80)}</div></div>` },
    ];
};

export function designsFor(s, ctx) {
    const list = s.type === 'series' ? seriesDesigns(s.m, ctx)
        : s.type === 'unlock' ? unlock(s.g, s.u, ctx)
        : s.type === 'game' ? game(s.g, ctx)
        // Finished games: the timeline cards (share-done.js: Timeline, Months), then the Shelf from 4 games
        : s.r.kind === 'shelf' ? [...doneDesigns(s.r.P, ctx), ...(s.r.items.length >= 4 ? shelf(s.r, ctx) : [])] : s.r.kind === 'week' ? week(s.r, ctx)
        // A period: its own card (none for All time), then the period cards (share-period.js: Clock, Week, Lead, Bands, Rarest)
        : [...(s.r.kind === '30d' || s.r.kind === 'month' ? thirty(s.r, ctx) : s.r.kind === '3m' ? season(s.r, ctx) : s.r.kind === 'all' ? [] : year(s.r, ctx)), ...periodDesigns(s.r, ctx)];
    return list.map(d => ({ ...d, w: d.w ?? SIZES[d.kind][0], h: d.h ?? SIZES[d.kind][1] }));
}

// Shrinks a title until it fits its lines: data-fit="max,min,lines" (from cards.html)
export function fit(root) {
    // data-fit="max,min,lines[,maxHeight]": shrink from max until it fits in that many lines (and that height, in px)
    root.querySelectorAll('[data-fit]').forEach(el => { const [max, min, lines, maxH = Infinity] = el.dataset.fit.split(',').map(Number); let s = max; el.style.fontSize = s + 'px';
        const z = el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1;
        // a subset's own line under the title (share-title.js) isn't one of the title's lines
        const over = () => { const h = (el.getBoundingClientRect().height - [...el.querySelectorAll('.rsub.blk')].reduce((a, x) => a + x.getBoundingClientRect().height, 0)) / z; return h > parseFloat(getComputedStyle(el).lineHeight) * lines + 2 || h > maxH || el.scrollWidth > el.clientWidth + 1; };
        while (over() && s > min) { s -= 2; el.style.fontSize = s + 'px'; } });
    // An RA icon in a box that flexes (period cards, .pic[data-ra]): the largest whole multiple of 96px it has room for, up to 4×
    root.querySelectorAll('.pic[data-ra]').forEach(p => { const z = p.offsetWidth ? p.getBoundingClientRect().width / p.offsetWidth : 1, h = p.getBoundingClientRect().height / z, i = p.querySelector('[data-icon]');
        if (i && h) i.style.width = i.style.height = Math.max(1, Math.min(4, Math.floor((h - 24) / 96))) * 96 + 'px'; });
}
