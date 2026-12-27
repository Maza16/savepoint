// Share cards that show how a game was played: Badge art (the game's art painted with the badges earned), Save files (a day of
// unlocks per slot) and Mosaic (a period's play time as one wall of game art). ES module, plain strings.
// artGame(g, ctx) and artPeriod(r, ctx) → designs like the others in share-cards.js; their CSS is share-art.css, adopted alone.
// Badge art has `lazy(root)`: it is painted only once its card is shown or exported (assets/share.js), before that the plain art
import { titleHtml, parseT } from './share-title.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hm = m => { m = Math.round(m); const h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`; };
// Hours or minutes for a piece of the wall
const hs = m => m >= 60 ? `${Math.round(m / 60)}<small>h</small>` : `${Math.round(m)}<small>m</small>`;
const dmy = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dayK = t => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
const pc = (a, b) => { const p = b ? 100 * a / b : 0; return p > 0 && p < 1 ? '<1' : String(Math.floor(p)); };
const im = (srcs, cls = '', style = '') => { const l = [].concat(srcs).filter(Boolean); return l.length ? `<img class="${cls}" src="${esc(l[0])}"${l.length > 1 ? ` data-alt="${esc(l.slice(1).join('|'))}"` : ''}${style ? ` style="${style}"` : ''} alt="">` : ''; };
const ident = ctx => `<div class="id"><img class="av" src="${ctx.avatar}" alt=""><b>${esc(ctx.user)}</b><i></i><img class="mk" src="${ctx.mark}" alt=""><span>Savepoint</span></div>`;
const TOP = new Set(['mastered', 'perfect', 'completed']);
const WORD = { progress: 'In progress', beaten: 'Beaten', mastered: 'Mastered', perfect: 'Perfect', completed: 'Completed' };
const MEDAL = '<svg class="md" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15M11 12 5.12 2.2M13 12l5.88-9.8M8 7h8"/><circle cx="12" cy="17" r="5"/></svg>';
const col = g => TOP.has(g.state) ? 'var(--gold)' : g.state === 'beaten' ? 'var(--silver)' : 'var(--steam)';
const chip = g => `<span class="chip">${TOP.has(g.state) ? '★ ' : g.state === 'beaten' ? MEDAL : ''}${WORD[g.state]}</span>`;
const nameOf = (g, W, H, fit, k1 = 1.25) => { const l = g.art.logo; if (!l) return `<h1 data-fit="${fit}">${titleHtml(g.title, true)}</h1>`;
    const k = Math.min(W / l.w, H / l.h, k1); return `<img class="lg" src="${l.src}" style="width:${Math.round(l.w * k)}px;height:${Math.round(l.h * k)}px" alt="">`; };
const realIcon = g => g.p === 'ra' && g.art.icon && !/\/00000[12]\.png$/.test(g.art.icon);

// ── Save files: a Load game screen, one slot per day with an unlock, the newest on top, the first save last
const saves = g => { const by = new Map(); let n = 0;
    for (const a of g.unl) { n++; const k = dayK(a.t), d = by.get(k) ?? { n0: n - 1, list: [] }; d.list.push(a); d.n = n; d.last = a; by.set(k, d); }
    return [...by.values()].map((d, i) => ({ ...d, slot: i + 1, add: d.list.length })); };
const files = (g, kind, ctx) => { const all = saves(g), wide = kind === 'wide', max = kind === 'story' ? 7 : wide ? 4 : 5 - (realIcon(g) ? 1 : 0);
    // A beaten game played on: the save that beat it is always there
    const rev = [...all].reverse(); let show = rev.slice(0, max), gap = 0;
    if (rev.length > max) { gap = rev.length - max; show = [...rev.slice(0, max - 1), rev.at(-1)]; }
    const endK = g.state === 'beaten' && g.end ? dayK(g.end.t) : null;
    const pct = d => Math.floor(100 * d.n / g.total);
    const row = (d, i) => { const end = endK ? dayK(d.last.t) === endK : i === 0 && TOP.has(g.state), a = end && g.state === 'beaten' ? g.end : d.last;
        return `${gap && i === show.length - 1 ? `<div class="gp"><i></i>${gap} more save${gap > 1 ? 's' : ''}<i></i></div>` : ''}<div class="sv ${i === 0 ? 'cur' : ''} ${end ? 'end' : ''}">
        <div class="no"><small>File</small>${String(d.slot).padStart(2, '0')}</div>${im(a.img, a.px ? 'ic px' : 'ic')}
        <div class="m"><b class="one">${esc(a.n)}</b><span>${dmy(d.last.t)} · ${clock(d.last.t)}</span></div>
        <div class="v"><b class="num">${pct(d)}<small>%</small></b><span>${end ? `${TOP.has(g.state) ? '★' : MEDAL} ${WORD[g.state]}` : d.slot === 1 && all.length > 1 ? 'First save' : `+${d.add}`}</span></div><div class="pb"><s style="width:${100 * d.n / g.total}%"></s></div></div>`; };
    const facts = `<div class="ft"><span><b>${all.length}</b> save${all.length > 1 ? 's' : ''}</span>${g.minutes ? `<span><b>${hm(g.minutes)}</b> played</span>` : ''}<span><b>${g.unlocked}</b> of ${g.total}</span></div>`;
    const top = `<div class="hd"><div class="k">Load game</div>${realIcon(g) && !wide ? `<div class="ti">${im(g.art.icon, 'px')}<h1 data-fit="64,36,2">${titleHtml(g.title, true)}</h1></div>` : nameOf(g, wide ? 360 : 560, wide ? 200 : kind === 'story' ? 200 : 150, wide ? '50,30,3' : '72,40,2')}</div>`;
    const list = `<div class="svs">${show.map(row).join('')}</div>`;
    const art = `${im(g.art.hero, `hb ${g.art.px || g.art.flat ? 'px' : ''}`)}<div class="scrim"></div>`;
    return wide ? `<div class="card wide xs" style="--c:${col(g)}">${art}<div class="l">${top}<div class="sp"></div>${facts}${ident(ctx)}</div><div class="rc"><div class="sp"></div>${list}<div class="sp"></div></div></div>`
        : `<div class="card ${kind} xs" style="--c:${col(g)}">${art}<div class="safe">${top}<div class="sp"></div>${list}<div class="sp"></div>${facts}${ident(ctx)}</div></div>`; };

// ── Badge art: the game's art painted with the badges you earned. Every tile is an unlock, picked by colour for its place and
// laid faintly over it (14%), so the game reads first; a set still in progress has only as many tiles as its share, the rest stays a dark ghost
const loadIm = u => new Promise(ok => { if (!u) return ok(null); const i = new Image(); i.crossOrigin = 'anonymous'; const t = setTimeout(() => ok(null), 9000);
    i.onload = () => { clearTimeout(t); ok(i); }; i.onerror = () => { clearTimeout(t); ok(null); }; i.src = u; });
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const mean = d => { let r = 0, g = 0, b = 0; const n = d.length / 4; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } return [r / n, g / n, b / n]; };
async function paint(img, badges, W, H, cell, share, vis = 1, top = 0) {
    const cols = Math.round(W / cell), rows = Math.round(H / cell), c = canvas(W, H), x = c.getContext('2d', { willReadFrequently: true });
    // The art covers the box, cut from the given height (0 = top)
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight), iw = img.naturalWidth * k, ih = img.naturalHeight * k; x.imageSmoothingQuality = 'high';
    x.drawImage(img, (W - iw) / 2, (H - ih) * top, iw, ih); const src = x.getImageData(0, 0, W, H), out = x.createImageData(W, H), S = src.data, O = out.data;
    const tc = canvas(cell, cell), tx = tc.getContext('2d', { willReadFrequently: true }); tx.imageSmoothingQuality = 'high';
    const B = badges.map(b => { tx.clearRect(0, 0, cell, cell); tx.drawImage(b, 0, 0, cell, cell); const d = tx.getImageData(0, 0, cell, cell).data; const m = mean(d); return { d, m, l: .3 * m[0] + .59 * m[1] + .11 * m[2], n: 0 }; });
    const rnd = i => { const v = Math.sin(i * 91.7 + 3.1) * 43758.5453; return v - Math.floor(v); }, at = [], N = cols * rows;
    // Tiles grow from the bottom up with a loose edge, as many as the share of the set
    const order = [...Array(N).keys()].sort((a, b) => (Math.floor(b / cols) + rnd(b) * 5) - (Math.floor(a / cols) + rnd(a) * 5)), under = N - Math.round(rows * vis) * cols, lit = new Set(share < 1 ? order.slice(0, under + Math.round((N - under) * share)) : order);   // `vis`: how much of the art shows above the text
    for (let q = 0; q < N; q++) { const cx = q % cols * cell, cy = Math.floor(q / cols) * cell; let r = 0, g = 0, b = 0;
        for (let y = 0; y < cell; y++) for (let X = 0; X < cell; X++) { const i = ((cy + y) * W + cx + X) * 4; r += S[i]; g += S[i + 1]; b += S[i + 2]; }
        const n = cell * cell, T = [r / n, g / n, b / n].map(v => 34 + v * .8), on = lit.has(q); let best = null, bs = 1e9;
        if (on) { B.forEach((t, j) => { const d = Math.hypot(t.m[0] - T[0], t.m[1] - T[1], t.m[2] - T[2]) + t.n * 260 / (N * share / B.length) * .5 + (at[q - 1] === j || at[q - cols] === j ? 120 : 0) + rnd(q * 7 + j) * 18; if (d < bs) { bs = d; best = j; } }); at[q] = best; B[best].n++; }
        const t = B[best];
        for (let y = 0; y < cell; y++) for (let X = 0; X < cell; X++) { const i = ((cy + y) * W + cx + X) * 4, j = (y * cell + X) * 4, edge = X === cell - 1 || y === cell - 1, L = on ? .3 * t.d[j] + .59 * t.d[j + 1] + .11 * t.d[j + 2] : 0;
            for (let p = 0; p < 3; p++) O[i + p] = on ? (.86 * S[i + p] + .14 * (T[p] + (L - t.l) * .75 + (t.d[j + p] - t.m[p] - L + t.l) * .15)) * (edge ? .94 : 1) : S[i + p] * (edge ? .2 : .28) + [8, 12, 20][p] * .6; O[i + 3] = 255; } }
    x.putImageData(out, 0, 0); return c.toDataURL('image/jpeg', .9); }
const BOX = { story: g => g.p === 'ra' || !g.art.cover ? [1080, 1080, 45, .93] : [1080, 1620, 45, .74], post: g => g.p === 'ra' || !g.art.cover ? [1080, 990, 45, .8] : [1080, 1125, 45, .8], wide: g => wideArt(g) ? [1200, 630, 30, 1, .3] : [630, 630, 30, 1] };
const wideArt = g => g.p !== 'ra' && [].concat(g.art.hero ?? [])[0];
const artOf = (g, kind) => kind === 'wide' && wideArt(g) || (g.p === 'ra' ? g.art.icon : [].concat(g.art.cover ?? g.art.banner ?? g.art.hero)[0]);
// Painted once per game and shape; the newest 150 badges are plenty for ~900 tiles. Null when too few pictures load
const paintFor = (g, kind) => (g.paint ??= {})[kind] ??= (async () => { try {
    g.badges ??= Promise.all([...g.unl].reverse().slice(0, 150).map(a => loadIm(a.img))).then(l => l.filter(Boolean));
    const [badges, art] = await Promise.all([g.badges, loadIm(artOf(g, kind))]), [W, H, cell, vis, top] = BOX[kind](g);
    if (!art || badges.length < 5) return null;
    return (g.painted ??= {})[kind] = await paint(art, badges, W, H, cell, g.unlocked / g.total, vis, top); } catch (e) { console.error('[share] badge art', e); return null; } })();
const lazyPaint = (g, kind) => async root => { const el = root.querySelector('.pt:not([data-done])'); if (!el) return;
    const url = await paintFor(g, kind); if (el.dataset.done) return; el.dataset.done = 1;
    if (!url) { root.querySelector('.how')?.remove(); return; }
    // Fades in over the plain art, which goes once it's covered
    const n = el.cloneNode(); n.src = url; await n.decode().catch(() => {}); el.after(n);
    await Promise.race([n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, easing: 'ease-out' }).finished, new Promise(ok => setTimeout(ok, 300))]).catch(() => {}); el.remove(); };
const badgeArt = (g, kind, ctx) => { const wide = kind === 'wide', full = wide && wideArt(g), [W, H] = BOX[kind](g), done = g.painted?.[kind];
    const line = `<div class="ln">${g.state === 'progress' ? '' : chip(g)}<b class="num">${g.unlocked}<small>/${g.total}</small></b>${g.minutes ? `<b class="num">${hm(g.minutes)}</b>` : g.gsTotal ? `<b class="num">${g.gs.toLocaleString('en')}<small>G</small></b>` : ''}</div>`;
    // The name only where the art doesn't carry it: RA's icon, a cropped banner, the wide key art
    const name = full && !g.art.flat ? nameOf(g, 420, 170, '56,30,2') : wide || g.p === 'ra' || !g.art.cover ? `<h2 data-fit="${wide ? '50,28,3' : '64,38,2'}">${titleHtml(g.title, true)}</h2>` : '';
    const how = `<p class="how">Painted with ${g.unlocked >= g.total ? 'every badge' : `the ${g.unlocked} badges`} I earned</p>`;
    const pic = `<img class="pt" ${done ? 'data-done="1" ' : ''}src="${esc(done || artOf(g, kind))}" style="width:${W}px;height:${H}px" alt="">`;
    return wide ? `<div class="card wide xp ${full ? 'fb' : ''}" style="--c:${col(g)}">${pic}<div class="scrim"></div><div class="tx">${name}<div class="sp"></div>${line}${how}${ident(ctx)}</div></div>`
        : `<div class="card ${kind} xp ${W === H || H === 990 ? 'sq' : ''}" style="--c:${col(g)}">${pic}<div class="scrim"></div><div class="tx">${name}${line}${how}${ident(ctx)}</div></div>`; };

// ── Mosaic: a period's play time as one wall of game art; a piece's area is its share of the time
function treemap(items, x, y, w, h) {   // squarified
    const out = [], tot = items.reduce((a, i) => a + i.m, 0), sc = w * h / tot; let L = items.map(i => ({ ...i, a: i.m * sc }));
    const worst = (row, s) => { const S = row.reduce((a, i) => a + i.a, 0), mx = Math.max(...row.map(i => i.a)), mn = Math.min(...row.map(i => i.a)); return Math.max(s * s * mx / (S * S), S * S / (s * s * mn)); };
    while (L.length) { const s = Math.min(w, h), row = [L.shift()]; while (L.length && worst([...row, L[0]], s) <= worst(row, s)) row.push(L.shift());
        const S = row.reduce((a, i) => a + i.a, 0), t = S / s; let o = 0;
        for (const i of row) { const l = i.a / t; out.push(w >= h ? { ...i, x, y: y + o, w: t, h: l } : { ...i, x: x + o, y, w: l, h: t }); o += l; }
        if (w >= h) { x += t; w -= t; } else { y += t; h -= t; } }
    return out; }
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';
const mosaic = (r, kind, ctx) => { const [W, H] = { story: [936, 1040], post: [952, 880], wide: [708, 550] }[kind], G = kind === 'wide' ? 5 : 7;
    const tot = r.wall.reduce((a, g) => a + g.m, 0), minA = kind === 'wide' ? 1500 : 2300; let show = r.wall.slice(0, 60).filter(g => W * H * g.m / tot >= minA);
    // Too small to show: they share the last piece, still at its true size
    const rest = r.wall.slice(show.length), rm = rest.reduce((a, g) => a + g.m, 0); if (rm) show = [...show, { rest: rest.length, m: rm }];
    const T = treemap(show, 0, 0, W, H).map(t => { const w = t.w - G, h = t.h - G, big = Math.min(w, h);
        const S = `${CDN}/${t.id}/`, head = t.headerUrl || `${S}header.jpg`, crop = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`;
        // The cover in a tall or square piece, the banner in a wide one; without a cover the whole banner over itself blurred
        const art = t.rest ? '' : t.p === 'steam' ? (w > h * 1.95 ? im(head, 'f') : t.cv === undefined ? im([`${S}library_600x900.jpg`, head], 'f top') : w > h * 1.4 ? `${im(head, 'f bl')}${im(head, 'wh')}` : t.cv ? im(t.cv, 'f top') : big < 90 ? im([t.headerUrl ? head : `${S}library_600x900.jpg`, head], 'f') : `${im(head, 'f bl')}${im(head, 'wh')}`)
            : t.p === 'ra' && big < 104 ? im(t.icon, 'f px') : t.p === 'ra' ? `${im(t.shot || t.icon, 'f bl')}${im(t.icon, 'px mi', (s => `width:${s}px;height:${s}px;margin:${-s / 2}px 0 0 ${-s / 2}px`)(Math.max(1, Math.floor((big - 8) / 96)) * 96))}` : im([t.hero, t.icon], 'f');
        return `<div class="pc ${t.rest ? 'rs' : ''}" style="left:${(t.x + G / 2).toFixed(1)}px;top:${(t.y + G / 2).toFixed(1)}px;${crop}">${t.rest ? '' : `<u style="font-size:${Math.max(13, Math.min(34, w * .15)).toFixed(0)}px">${esc(parseT(t.name).base.split(' | ')[0])}</u>`}${art}${t.rest ? `<em style="font-size:${Math.min(40, big * .34).toFixed(0)}px">+${t.rest}</em>` : ''}${big >= (kind === 'wide' ? 74 : 104) ? `<b style="font-size:${Math.max(kind === 'wide' ? 17 : 24, Math.min(kind === 'wide' ? 50 : 84, big * .19)).toFixed(0)}px">${hs(t.m)}</b>` : ''}</div>`; }).join('');
    const wall = `<div class="wl" style="width:${W}px;height:${H}px">${T}</div>`;
    const lab = { month: r.lab, '30d': 'Last 30 days', '3m': 'Last 3 months', year: `My ${String(r.to).slice(0, 4)} so far`, '12m': 'Last 12 months', all: 'All time' }[r.kind] ?? r.label;
    const min = Math.round(r.minutes), long = min >= 6000, big = `<b class="num big">${long ? Math.round(min / 60) : Math.floor(min / 60)}<small>h</small>${min % 60 && !long ? `${min % 60}<small>m</small>` : ''}</b>`;
    const sub = `<p class="sub"><b>${r.wall.length}</b> game${r.wall.length === 1 ? '' : 's'} · <b>${r.active}</b> days${r.unlocks ? ` · <b>${r.unlocks.toLocaleString('en')}</b> unlocks` : ''}</p>`, how = '<p class="how">The bigger the piece, the longer I played.</p>';
    return kind === 'wide' ? `<div class="card wide xm">${im(`${CDN}/${r.wall[0].id}/header.jpg`, 'bg')}<div class="scrim"></div><div class="l"><div class="k">${esc(lab)}</div>${big}${sub}<div class="sp"></div>${how}${ident(ctx)}</div><div class="rc">${wall}</div></div>`
        : `<div class="card ${kind} xm">${r.wall[0].p === 'steam' ? im(`${CDN}/${r.wall[0].id}/header.jpg`, 'bg') : im(r.wall[0].shot || r.wall[0].icon, 'bg')}<div class="scrim"></div><div class="safe"><div class="k">${esc(lab)}</div><div class="rw2">${big}${sub}</div><div class="sp"></div>${wall}<div class="sp"></div>${how}${ident(ctx)}</div></div>`; };

const make = (id, name, fn, a, ctx, lazy) => [['s', 'story'], ['p', 'post'], ['w', 'wide']].map(([x, kind]) => ({ id: x + id, name, kind, css: 'share-art.css', html: fn(a, kind, ctx), lazy: lazy?.(a, kind) }));
export const artGame = (g, ctx) => [...(g.unl.length >= 5 && (g.p !== 'ra' || realIcon(g)) && artOf(g, 'story') ? make('31', 'Badge art', badgeArt, g, ctx, lazyPaint) : []),
    ...(g.total && saves(g).length >= 3 ? make('32', 'Save files', files, g, ctx) : [])];
// Drawn before the wall's art is known (wallArt in share.js), Mosaic is drawn again once it is
const lazyWall = ctx => (r, kind) => r.wallDone ? null : async root => { await r.wallReady; const card = root.firstElementChild; if (card.dataset.done) return; card.dataset.done = 1;
    const t = document.createElement('template'); t.innerHTML = mosaic(r, kind, ctx); card.innerHTML = t.content.firstElementChild.innerHTML; };
export const artPeriod = (r, ctx) => r.wall?.length >= 3 ? make('33', 'Mosaic', mosaic, r, ctx, lazyWall(ctx)).map(d => ({ ...d, quick: true })) : [];
