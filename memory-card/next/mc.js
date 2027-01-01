// The Memory Card page (behind the app's Preview switch): boot screen, the card in its slot, its year read block by block, the saves,
// and the picker with every year's card. boot.js loads the data (memory-card/next.json) into window.MC first
(() => {
const { Y, G, user, site, base } = window.MC, WHO = new URLSearchParams(location.search).get('who') ?? user.name, $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const Q = new URLSearchParams(location.search), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches || Q.has('still');
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n = v => Math.round(v).toLocaleString('en-US'), pl = (v, a, b = a + 's') => `${n(v)} ${v === 1 ? a : b}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const time = m => m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m}m`;
// Pictures are linked, never copied. file(game, kind): w small wide art, s the same for square tiles, i RA icon, b key art, g logo, c cover.
// vb() shows only a part of a picture (object-view-box; a browser without it gets the whole picture and G's sizes to match).
// Key art starts as its light copy and turns sharp once the original is here (sharp()); a film or a share picture takes originals only
const FULL = Q.has('full'), BOXES = CSS.supports('object-view-box', 'inset(1%)'), okBig = new Set();
if (!BOXES) for (const g of Object.values(G)) { if (g.b && g.x) g.b = [g.full[0], g.full[1], g.x[0] + g.b[2] * (g.x[2] - g.x[0]), g.b[3]]; }
// A picture that doesn't load is asked for twice more. One that isn't there (Steam art that moved and isn't measured yet) becomes the
// game's banner, else nothing, never a broken-image mark. data-hole: a measured picture that should have been there (render-next.js)
addEventListener('error', e => {
    const i = e.target; if (i?.tagName !== 'IMG') return;
    const t = +(i.dataset.tries ?? 0), was = i.dataset.src ??= i.src; if (!i.dataset.alt && t < 2) { i.dataset.tries = t + 1; setTimeout(() => { if (i.dataset.src === was) i.src = `${was}${was.includes('?') ? '&' : '?'}r=${t + 1}`; }, 300 + t * 500); return; }
    if (!Object.values(G).some(g => g.q && Object.values(g.u).includes(was))) i.dataset.hole = 1;
    const b = was.replace(/\/library_(hero|600x900)(_2x)?\.jpg.*$/, '/header.jpg'); i.style.objectViewBox = 'none';
    if (b !== was && !i.dataset.alt) { i.dataset.alt = 1; i.src = b; } else i.style.visibility = 'hidden';
}, true);
const ins = x => `object-view-box:inset(${[x[1], 1 - x[2], 1 - x[3], x[0]].map(v => `${(v * 100).toFixed(2)}%`).join(' ')});`;
const vb = (k, t) => { const g = G[k]; if (t === 'w' && g.w === 2) return 'filter:blur(9px) brightness(.8);scale:1.12;'; const x = t === 'b' ? g.x : t === 'g' ? g.gx : null; return x && BOXES ? ins(x) : ''; };
const file = (k, t) => { const u = G[k].u; return esc(t === 's' ? u.w : t === 'b' ? (FULL || !u.l || okBig.has(k) ? u.b : u.l) : u[t] ?? ''); };
const LIGHT = navigator.connection?.saveData || /2g|3g/.test(navigator.connection?.effectiveType ?? '');
const sharp = k => { const u = G[k]?.u; if (!u?.l || FULL || LIGHT || okBig.has(k)) return Promise.resolve(); const im = new Image(); im.src = u.b; return im.decode().then(() => { okBig.add(k); const small = u.l; document.querySelectorAll('img').forEach(e => { if (e.src === small) e.src = u.b; }); }).catch(() => {}); };
const SPK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M4 9v6h4l5 4V5L8 9z"/><path class="w" d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/><path class="x" d="M16.500 9.500l5 5M21.500 9.500l-5 5"/></svg>';
const P = f => f, AVATAR = !user.avatar ? `${base}assets/avatar.png` : /^(https?:)?\/\//.test(user.avatar) ? user.avatar : base + user.avatar.replace(/^\.?\//, ''), LOGO = p => `${base}assets/icon-${p}.png`;
const ICON = k => G[k].i ? `<img class="pxl" src="${file(k, 'i')}" alt="">` : G[k].w === 1 ? `<img src="${file(k, 's')}" style="object-position:${G[k].f ?? '50%'}" loading="lazy" decoding="async" alt="">` : '';
const STAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.200 6.800L12 17.800 5.800 21 7 14.200 2 9.300l6.900-1z"/></svg>';
const MEDAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.200 15 2.700 7.100a2 2 0 0 1 .1-2.200L4.400 2.800A2 2 0 0 1 6 2h12a2 2 0 0 1 1.600.800l1.600 2.100a2 2 0 0 1 .1 2.200L16.800 15"/><circle cx="12" cy="17" r="5"/></svg>';
const MARK = { completed: STAR, beaten: MEDAL }, X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"><path d="M5 5l14 14M19 5 5 19"/></svg>';
const MCARD = window.MCLogo.svg;
// The phone's status bar takes the colour of what stands right under it (any CSS colour); without one, the page's ground
const statusBar = (() => { const m = document.querySelector('meta[name=theme-color]'), x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); return (c = '#12151b') => { if (!m) return; x.fillStyle = c; x.fillRect(0, 0, 1, 1); m.content = `#${[...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v.toString(16).padStart(2, '0')).join('')}`; }; })();
const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>';
// The colour of the year, also set on the pieces that get animated: Chrome keeps their old inherited value otherwise
const tint = c => [document.documentElement, ...$$('.map, .cap, .under, .ins')].forEach(e => e.style.setProperty('--a', c));
const wait = ms => new Promise(r => setTimeout(r, ms));

let cur = Y.length - 1, R = Y[cur], picked = null, busy = false, skip = false, mode = 'in', list = 'rank', sel = 0;
const iso = d => new Date(Date.UTC(R.year, 0, 1 + d)).toISOString().slice(0, 10), idx = s => Math.round((Date.parse(s) - Date.UTC(R.year, 0, 1)) / 864e5);
const day = d => { const t = new Date(Date.UTC(R.year, 0, 1 + d)); return `${t.getUTCDate()} ${MON[t.getUTCMonth()]}`; };
const span = ds => ds.length === 1 ? day(ds[0]) : `${day(ds[0])} to ${day(ds.at(-1))}`;

// ── The card ────────────────────────────────────────────────────────────────
const cardHtml = (y, i) => { const g = G[y.top]; return `<div class="plast"></div><div class="grip"></div><div class="label">${g?.w ? `<img class="art" src="${file(y.top, 'w')}" style="${vb(y.top, 'w')}object-position:${g.f ?? '50%'}" alt="" loading="${Math.abs(i - cur) < 2 ? 'eager' : 'lazy'}">` : ''}<span class="no">Memory card ${String(i + 1).padStart(2, '0')}</span><div class="yr"><b>${y.year}</b><span>${esc(y.title.name)}</span></div></div><div class="foot"><i></i>${y.heat.length} blocks<i></i></div><div class="pins">${'<i></i>'.repeat(9)}</div>`; };

document.body.innerHTML = `
<header class="bar"><a class="home" href="${base}" aria-label="Back to the hub">${MCARD}<b>Memory Card <span>on Savepoint</span></b></a><button class="sbtn snd" data-snd aria-label="Sound" title="Sound">${SPK}</button><button class="sbtn go" data-do="play"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4v16l13-8z"/></svg>Play</button><button class="sbtn" data-do="share" aria-label="Share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M12 3v13M7 8l5-5 5 5"/></svg><span>Share</span></button></header>
<div class="bay"><div class="bay-art"></div><div class="rail">${Y.map((y, i) => `<button class="card" data-card="${i}" style="--c:${y.colour}" aria-label="${y.year}">${cardHtml(y, i)}</button>`).join('')}<div class="card ghost" data-card="${Y.length}"><b>${Y.at(-1).year + 1}</b><span>opens in<br>October ${Y.at(-1).year + 1}</span></div></div><div class="scr" tabindex="0" aria-label="Memory cards"><div>${'<i></i>'.repeat(Y.length + 1)}</div></div></div>
<div class="deck"><div class="slot"></div>
<main class="wrap"><div class="cols"><div class="R1"><div class="stat pixel"><i class="led"></i><span class="msg"></span><span class="rt"></span></div><div class="ins"><div><button data-step="-1" aria-label="Previous card">${CHEV}</button><button class="go" data-insert></button><button data-step="1" aria-label="Next card">${CHEV}</button></div></div><div class="map"></div><div class="cap"></div></div>
<div class="L late"><div class="who"></div><div class="nums"></div></div></div><div class="under"><div class="found"></div><div class="rest late"></div></div></main></div>
<div class="pin"><div class="wrap"><div class="pc"><b class="y"></b><span></span></div><div class="half pinmap"></div></div></div>`;
const bay = $('.bay'), slot = $('.slot'), led = $('.led'), msg = $('.stat .msg'), rt = $('.stat .rt'), map = $('.map'), cap = $('.cap');
const say = (m, r = '', l) => { msg.textContent = m; rt.textContent = r; if (l) led.className = 'led ' + l; };
if (innerWidth >= 1024) { const c = $('.cols'); c.prepend($('.L')); }

// ── Sound (audio.js keeps the switch, sound.js makes the sounds) ────────────
const A = window.MCAudio, snd = (...list) => A.cue(list); A.watch(v => $('[data-snd]').setAttribute('aria-pressed', v));
// An empty slot asks for a card: two pips on every third blink of the light, softer the longer nobody does anything
const PIPS = 2700; let pipT = 0, pips = 0, moved = 0;
const pip = () => { clearTimeout(pipT); if (mode !== 'pick') return; const at = led.getAnimations()[0]?.currentTime, left = CALM || at == null ? PIPS : PIPS - ((at + PIPS - 900) % PIPS);
    pipT = setTimeout(() => { if (mode === 'pick' && !busy && !document.hidden && !dropY && performance.now() - moved > 500) snd([0, 'wait', Math.max(.4, 1 - pips++ * .07)]); pip(); }, left < 60 ? left + PIPS : left); };
const flip = async () => { if (A.on()) return A.set(false); moved = performance.now(); pips = 0; if (await A.set(true) && !busy) snd(mode === 'pick' ? [0, 'wait'] : [0, 'dock']); };

// How far a card stands out of the slot: 0 = in, 1 = out above it, 2 = out of the picture
const place = (i, out = 0, ms = 0, ease = 'var(--spring)') => $$('.rail .card').forEach((el, j) => {
    const off = j - i, w = el.offsetWidth, k = off ? 0.8 : 1;
    const x = off ? Math.sign(off) * (w * .9 + 14) + (off - Math.sign(off)) * (w * .8 + 14) : 0, y = off ? -w * .13 : [0, -w * .3, -w * 1.75][out];
    el.style.transition = ms && !CALM ? `transform ${ms}ms ${ease}, filter ${ms}ms` : 'none';
    el.style.transform = `translate(${x}px, ${y}px) scale(${k})`; el.classList.toggle('off', !!off); el.style.zIndex = off ? 0 : 1; el.style.visibility = Math.abs(off) > 2 ? 'hidden' : '';
});

// ── Blocks ──────────────────────────────────────────────────────────────────
const lvl = d => { const u = R.heat[d]; return u >= 8 ? 'l4' : u >= 4 ? 'l3' : u >= 2 ? 'l2' : u ? 'l1' : R.played?.[d] ? 'p' : ''; };
const daysIn = m => new Date(Date.UTC(R.year, m + 1, 0)).getUTCDate(), start = m => Math.round((Date.UTC(R.year, m, 1) - Date.UTC(R.year, 0, 1)) / 864e5);
const last = () => R.asOf ? idx(R.asOf) : R.heat.length - 1;
const halfHtml = (a, b, full) => { const s = start(a), e = b === 11 ? R.heat.length : start(b + 1), pad = (new Date(Date.UTC(R.year, a, 1)).getUTCDay() + 6) % 7; let h = '';
    for (let m = a; m <= b; m++) h += `<span class="ml" style="grid-column:${Math.ceil((start(m) - s + pad) / 7) + 1}">${MON[m]}</span>`;
    for (let d = s; d < e; d++) { const c = d - s + pad; h += `<i class="d ${full ? d > last() ? 'f' : lvl(d) : ''}" data-d="${d}" style="grid-area:${c % 7 + (full === 'pin' ? 1 : 2)}/${Math.floor(c / 7) + 1}"></i>`; } return h; };
const drawMap = full => { map.innerHTML = `<div class="half">${halfHtml(0, 5, full)}</div><div class="half">${halfHtml(6, 11, full)}</div>`; };
const KEY = () => `<span class="key"><span>Fewer</span>${[.45, .65, .84, 1].map(a => `<i style="background:rgba(var(--a),${a})"></i>`).join('')}<span>more unlocks</span>${R.played ? '<em><i style="background:rgba(var(--a),.22)"></i>Played, no unlock</em>' : ''}</span>`;
// Everything on the page points at blocks: light(days, what)
const light = (ds, o) => { picked = ds; const set = ds && new Set(ds); $$('.map, .pinmap').forEach(el => { el.classList.toggle('dimmed', !!ds); $$('i.d', el).forEach(c => c.classList.toggle('hi', !!set?.has(+c.dataset.d))); });
    $('.pin .pc span').textContent = ds ? pl(ds.length, 'block') : pl(R.t.activeDays, 'block');
    cap.innerHTML = ds ? `${o.k && ICON(o.k) ? `<span class="ci">${ICON(o.k)}</span>` : ''}<div><b>${esc(o.t)}</b><small>${esc(o.s)}</small></div><button class="x" aria-label="Show all blocks">${X}</button>` : KEY(); };
const clear = () => { $$('.on:is(.mo, .co)').forEach(e => e.classList.remove('on')); light(null); };
map.addEventListener('click', e => { const d = e.target.dataset?.d; if (d == null || busy || +d > last()) return; const g = R.dayGames[d] ?? []; clear();
    if (!g.length) return light([+d], { t: day(+d), s: 'Nothing saved this day' });
    const k = R.names[g[0][0]][1]; light([+d], { k: G[k] ? k : null, t: g.slice(0, 3).map(x => R.names[x[0]][0]).join(', ') + (g.length > 3 ? ` +${g.length - 3}` : ''), s: [day(+d), R.played?.[d] ? `${time(R.played[d])} played` : '', R.heat[d] ? pl(R.heat[d], 'unlock') : ''].filter(Boolean).join(' · ') }); });
cap.addEventListener('click', e => e.target.closest('.x') && clear());

// ── Numbers, counted from the days as they are read ─────────────────────────
const cum = () => { const seen = new Set(); let m = 0, u = 0, dc = 0; const fin = R.saves.filter(s => s.fin != null).map(s => s.fin); return R.heat.map((h, d) => { u += h; m += R.played?.[d] ?? 0; (R.dayGames[d] ?? []).forEach(g => seen.add(g[0])); return [m, u, seen.size, fin.filter(f => f <= d).length, dc += lvl(d) ? 1 : 0]; }); };
const nums = v => { $('.nums').innerHTML = [...(R.byTime ? [[`${n(v[0] / 60)}<small>h</small>`, 'Played']] : []), [n(v[1]), 'Unlocks'], [n(v[2]), 'Games'], [n(v[3]), 'Finished'], ...(R.byTime ? [] : [[n(v[4]), 'Days played']])].map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join(''); };
const final = () => [R.t.minutes ?? 0, R.t.unlocks, R.t.games, R.t.completed + R.t.beaten, R.t.activeDays];

// ── Saves ───────────────────────────────────────────────────────────────────
const LISTS = { rank: () => R.byTime ? 'Most played' : 'Most unlocked', done: () => 'Finished', rare: () => 'Rarest' };
const save = k => R.saves.find(s => s.k === k), value = s => list === 'rank' ? R.byTime ? time(s.min) : n(s.un) : list === 'done' ? day(s.fin) : `${s.rar.pct}%`;
const pic = (k, extra = '') => { const g = G[k]; return `${g.w ? `<img class="bg" src="${file(k, 'w')}" style="${vb(k, 'w')}object-position:${g.f ?? '50%'}" alt="">` : ''}${g.w !== 1 && g.i ? `<img class="big" src="${file(k, 'i')}" alt="">` : ''}${extra}`; };
const logoHtml = (k, w, h) => { const g = G[k].g, m = Math.min(w / g[0], h / g[1], 1); return `<img src="${file(k, 'g')}" style="${vb(k, 'g')}width:${Math.round(g[0] * m)}px;height:${Math.round(g[1] * m)}px;object-fit:contain" alt="${esc(G[k].n)}">`; };
const paneHtml = s => { const g = G[s.k], logo = g.g && !g.s && g.g[2] >= 62;
    const f = [R.byTime && s.min ? [time(s.min), 'Played'] : R.byTime ? [day(s.fin ?? s.days[0]), s.fin != null ? 'Finished' : 'First save'] : [`${Math.max(1, Math.round(s.share))}%`, 'Of the year'], [n(s.un), 'Unlocked'], s.long ? [time(s.long), 'Longest sitting'] : s.total ? [`${n(s.have)} / ${n(s.total)}`, 'In the set'] : null,
        s.rar ? [`${s.rar.i ? `<img src="${esc(s.rar.i)}" alt="">` : ''}<i class="${s.rar.pct < 10 ? 'g' : ''}">${s.rar.pct}%</i>`, 'Rarest unlock'] : null].filter(Boolean);
    return `<div class="pic">${pic(s.k)}<span class="tl pixel">Save ${String(R.order[list].indexOf(s.k) + 1).padStart(2, '0')}</span><span class="tr pixel">${pl(s.days.length, 'block')}</span><div class="nm">${logo ? logoHtml(s.k, innerWidth >= 1024 ? 260 : 190, innerWidth >= 1024 ? 120 : 84) : `<b>${esc(g.n)}</b>${g.s ? `<small>${esc(g.s)}</small>` : ''}`}</div><i class="ld"></i></div>
    <div class="ttl"><b>${esc(g.n)}</b><span class="tag"><img src="${LOGO(g.p)}" alt="">${esc(g.c ?? { steam: 'Steam', xbox: 'Xbox', ra: 'RetroAchievements' }[g.p])}</span>${s.tier ? `<span class="tag ${s.tier}">${MARK[s.tier]}${s.label}</span>` : ''}</div>
    <div class="fx">${f.map(x => `<div><b>${x[0]}</b><span>${x[1]}</span></div>`).join('')}</div>`; };
const gridHtml = () => { const ks = R.order[list], cols = 4, fill = (cols - ks.length % cols) % cols;
    return ks.map((k, i) => { const s = save(k); return `<button class="sv${i === sel ? ' on' : ''}" style="--i:${i}" data-save="${i}" aria-label="${esc(G[k].n)}"><span class="t">${ICON(k)}</span>${s.tier ? `<span class="mk ${s.tier}">${MARK[s.tier]}</span>` : ''}<span class="v">${value(s)}</span></button>`; }).join('') + `<span class="sv none"><span class="t"></span></span>`.repeat(fill); };
const lightSave = k => { const s = save(k); light(s.days, { k, t: G[k].n, s: `${pl(s.days.length, 'day')} · ${span(s.days)}` }); };

// ── Autosaves ───────────────────────────────────────────────────────────────
const gap = (a, b) => { const m = Math.round((Date.parse(b) - Date.parse(a)) / 864e5 / 30.44), y = Math.floor(m / 12); return y ? `${pl(y, 'year')}${m % 12 && y < 10 ? ` ${m % 12}m` : ''}` : pl(m, 'month'); };
const moments = () => [
    R.brk && { l: 'Longest break', b: gap(R.brk.from, R.brk.day), k: R.brk.g, s: `${G[R.brk.g].n}, back on ${day(R.brk.d)}`, d: [R.brk.d] },
    R.sit ? { l: 'Longest sitting', b: time(R.sit.min), k: R.sit.g, s: `${G[R.sit.g].n}, ${day(R.sit.d)}`, d: [R.sit.d] } : R.loaded && { l: 'Loaded most often', b: pl(R.loaded.n, 'day'), k: R.loaded.g, s: G[R.loaded.g].n, d: [...R.loaded.days].sort((a, b) => a - b) },
    R.streak.days > 1 && (() => { const a = idx(R.streak.from), d = Array.from({ length: R.streak.days }, (_, i) => a + i), c = {}; d.forEach(x => (R.dayGames[x] ?? []).forEach(g => { const k = R.names[g[0]][1]; if (G[k]?.w) c[k] = (c[k] ?? 0) + 1; })); const k = Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; return { l: 'Longest streak', b: pl(R.streak.days, 'day'), k, s: span(d), d }; })(),
    R.best && { l: 'Biggest day', b: pl(R.best.u, 'unlock'), k: R.best.g, s: `${G[R.best.g].n}, ${day(idx(R.best.d))}`, d: [idx(R.best.d)] },
    R.first && { l: 'First save', b: day(idx(R.first.d)), k: R.first.g, s: G[R.first.g].n, d: [idx(R.first.d)] },
    R.last && { l: R.asOf ? 'Latest save' : 'Last save', b: day(idx(R.last.d)), k: R.last.g, s: G[R.last.g].n, d: [idx(R.last.d)] },
].filter(Boolean);
const momHtml = (m, i) => { const g = G[m.k]; return `<button class="mo" data-mo="${i}" style="--i:${i}">${g?.w ? `<img src="${file(m.k, 'w')}" style="${vb(m.k, 'w')}object-position:${g.f ?? '50%'}" alt="" loading="lazy">` : ''}${g && g.w !== 1 && g.i ? `<img class="ic" src="${file(m.k, 'i')}" alt="">` : ''}<div><i class="pixel">${m.l}</i><b>${m.b}</b><span>${esc(m.s)}</span></div></button>`; };

// ── Habits: columns of blocks ───────────────────────────────────────────────
const eq = (id, vals, labs) => { const mx = Math.max(...vals), pk = vals.indexOf(mx); return `<div class="eq ${id === 'h' ? 'h24' : ''}" data-eq="${id}">${vals.map((v, i) => `<div class="co${i === pk ? ' pk' : ''}" data-i="${i}"><u>${[1, 2, 3, 4, 5].map(b => `<i class="${v && Math.max(1, Math.round(5 * v / mx)) >= b ? 'o' : ''}"></i>`).join('')}</u><em>${labs[i] ?? ''}</em></div>`).join('')}</div>`; };
const PARTS = { morning: 'Mornings', afternoon: 'Afternoons', evening: 'Evenings', night: 'Nights' };
const news = () => { const a = R.t.newGames, b = R.t.games, k = Math.round(24 * a / b); return `<div class="hab"><div><b>${a >= b / 2 ? 'New games' : 'Old saves'}</b><small>${a >= b / 2 ? `${n(a)} of ${n(b)} games` : `${n(b - a)} of ${n(b)} games`}</small></div><div><div class="pl nw">${Array.from({ length: 24 }, (_, i) => `<i class="${i < k ? 'a' : 'b'}"></i>`).join('')}</div><div class="plk"><span><i class="sq a"></i>${pl(a, 'new game')}</span>${b > a ? `<span><i class="sq b"></i>${n(b - a)} from before</span>` : ''}</div></div></div>`; };
const habits = () => { const mt = R.months.map(m => m[0] + m[1] + m[2]), mp = mt.indexOf(Math.max(...mt)), wp = R.weekdays.indexOf(Math.max(...R.weekdays)), U = R.t.unlocks, bp = R.t.byPlatform;
    const ps = ['ra', 'steam', 'xbox'].filter(p => bp[p]).sort((a, b) => bp[b] - bp[a]), N = 24, share = ps.map(p => Math.max(1, Math.round(N * bp[p] / U))); share[0] = N - share.slice(1).reduce((a, b) => a + b, 0);
    return `<div class="hab"><div><b>${PARTS[R.dayPart.id]}</b><small>${R.dayPart.pct}% of unlocks</small></div>${eq('h', R.hours, { 0: '0', 6: '6', 12: '12', 18: '18' })}</div>
    <div class="hab"><div><b>${WD[wp]}s</b><small>${Math.round(100 * R.weekdays[wp] / U)}% of unlocks</small></div>${eq('w', R.weekdays, WD.map(w => w[0]))}</div>
    <div class="hab"><div><b>${MONL[mp]}</b><small>${pl(mt[mp], 'unlock')}</small></div>${eq('m', mt, MON.map(m => m[0]))}</div>
    ${ps.length > 1 ? `<div class="hab"><div><b>${{ ra: 'Retro', steam: 'Steam', xbox: 'Xbox' }[ps[0]]}</b><small>${Math.round(100 * bp[ps[0]] / U)}% of unlocks</small></div><div><div class="pl">${ps.map((p, i) => `<i class="${p}"></i>`.repeat(share[i])).join('')}</div><div class="plk">${ps.map(p => `<span><img src="${LOGO(p)}" alt="">${pl(bp[p], 'unlock')}</span>`).join('')}</div></div></div>` : news()}`; };

const drawRest = () => { tint(R.colour);
    $('.who').innerHTML = `<img src="${esc(AVATAR)}" alt=""><div><h1>${esc(user.name)}, ${esc(R.title.name)}</h1><p>${esc(R.title.why)}${R.asOf ? ' so far' : ''}</p></div>`;
    $('.rest').innerHTML = `<h2 class="h">Saves<span>${pl(R.t.games, 'game')}</span></h2><div class="sav"><div class="chips">${Object.keys(LISTS).filter(l => R.order[l].length).map(l => `<button class="chip${l === list ? ' on' : ''}" data-list="${l}">${LISTS[l]()}<i>${R.order[l].length}</i></button>`).join('')}</div><div class="pane">${paneHtml(save(R.order[list][sel]))}</div><div class="grid arrive">${gridHtml()}</div></div>
    <h2 class="h">Autosaves</h2><div class="mom">${moments().map(momHtml).join('')}</div><h2 class="h">When you play</h2><div class="habs">${habits()}</div>
    <h2 class="h">Card case<span>${Y.length} cards</span></h2><div class="case">${Y.map((y, i) => i === cur ? `<div style="container-type:inline-size"><div class="hole"><b>${y.year}</b><span class="pixel">in slot</span></div></div>` : `<button data-go="${i}" aria-label="Insert ${y.year}"><div class="card" style="--c:${y.colour}">${cardHtml(y, i)}</div></button>`).reverse().join('')}</div>`;
    $('.pin b.y').textContent = R.year; $('.pinmap').innerHTML = halfHtml(0, 11, 'pin'); };
const setArt = (y = R) => { const g = G[y.top], a = $('.bay-art'); const im = new Image(); if (!g?.w) return; im.src = G[y.top].u.w; im.onload = () => { a.append(im); requestAnimationFrame(() => { im.className = 'on'; $$('img', a).slice(0, -1).forEach(o => { o.className = ''; setTimeout(() => o.remove(), 520); }); }); }; };

// ── Reading: a sweep over the days, everything counted from them ────────────
const monthTop = m => { const c = {}; for (let d = start(m); d < start(m) + daysIn(m); d++) (R.dayGames[d] ?? []).forEach(g => { const k = R.names[g[0]][1]; if (G[k]) c[k] = (c[k] ?? 0) + (g[1] || g[2] * 8); }); return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0]; };
const check = ms => new Promise(done => {
    const cells = [...map.querySelectorAll('i.d')].sort((a, b) => a.dataset.d - b.dataset.d), C = cum(), end = last(), tops = MON.map((_, m) => monthTop(m)); const fos = $$('.fo'); let at = -1, t0 = null, mon = -1, used = 0;
    led.className = 'led busy'; msg.textContent = 'Checking memory card';
    // what the sweep will find, as sounds: at most one tick every 55 ms, and the saves as they land
    let hush = null; if (ms > 200 && !skip) { const cues = [[0, 'spin', ms / 1000]], T = d => d / end * ms; let w = -99; for (let d = 0; d <= end; d++) if (T(d) - w >= 55 && lvl(d)) { w = T(d); cues.push([w, 'read', +iso(d).slice(5, 7) - 1, R.heat[d] >= 8 ? 4 : R.heat[d] >= 4 ? 3 : R.heat[d] >= 2 ? 2 : 1]); }
        w = -99; fos.map(f => +f.dataset.f).filter(d => d <= end).sort((a, b) => a - b).forEach((d, i) => { w = Math.max(w + 60, T(d)); if (w < ms + 100) cues.push([w, 'save', i]); }); hush = snd(...cues); }
    const step = t => { t0 ??= t; if (skip) { hush?.(); hush = null; } const to = skip ? end : Math.min(end, Math.floor((t - t0) / ms * end));
        cells[at]?.classList.remove('now');
        while (at < to) { at++; const c = lvl(at); if (c) { cells[at].classList.add(c); used++; } }
        if (to < end) cells[at]?.classList.add('now');
        nums(C[Math.max(0, at)]); fos.forEach(f => +f.dataset.f <= at && f.classList.add('got')); rt.textContent = `${used} blocks`;
        const m = +iso(Math.max(0, at)).slice(5, 7) - 1; if (m !== mon) { mon = m; const k = tops[m]; cap.innerHTML = `${k ? `<span class="ci">${ICON(k)}</span>` : ''}<div><b>${k ? esc(G[k].n) : 'Nothing saved'}</b><small>${MONL[m]} ${R.year}</small></div>`; }
        if (at < end) return requestAnimationFrame(step);
        cells.forEach((c, d) => d > end && c.classList.add('f')); nums(final()); done(); };
    requestAnimationFrame(step); });
// The saves land in their slots as the reading reaches the first day of each
const drawFound = () => { $('.found').innerHTML = R.order.rank.concat(Array(12 - R.order.rank.length).fill(null)).map(k => `<span class="fo" data-f="${k ? save(k).days[0] : 999}"><span>${k ? ICON(k) : ''}</span></span>`).join(''); $('.under').classList.add('finding'); };
const ready = () => { $('.under').classList.remove('finding'); snd([0, 'done']); say(`${n(R.t.activeDays)} of ${last() + 1} blocks used`, `Slot 1`, 'ok'); light(null); document.body.classList.remove('boot'); warm(); };
const insert = async quick => { place(cur, 0, quick ? 380 : 460, 'cubic-bezier(.5, 0, .7, 1)'); say('Reading card', '', 'busy'); if (!skip) snd([0, 'slide', quick ? .36 : .44]); await wait(skip ? 0 : quick ? 370 : 450); snd([0, 'seat']); slot.classList.add('in'); slot.classList.add('thunk'); $('main').classList.add('thunk'); navigator.vibrate?.(12); await wait(skip ? 0 : 260); slot.classList.remove('thunk'); $('main').classList.remove('thunk'); };

// ── Switching on (start.js), then the page's own part: the card goes in and is read ──
const bios = () => { const go = window.MCStart({ bar: $('.bar .cr'), over: () => skip, gone: () => document.body.classList.add('lit') }); $('.bios.dark')?.remove(); go.then(() => statusBar()); return go; };
async function boot() { busy = true; document.body.classList.add('boot'); let seen = false; try { seen = sessionStorage.mc && !Q.has('full'); sessionStorage.mc = 1; } catch {}
    tint(R.colour); place(cur, 2); const fresh = !CALM && !seen; if (fresh) { statusBar('#05070a'); document.body.insertAdjacentHTML('beforeend', '<div class="bios dark"></div>'); } await Promise.race([Promise.allSettled(['700 20px Oxanium', '500 20px Oxanium', '10px Silkscreen'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]); // a slow line doesn't keep the screen black
    const on = fresh ? bios() : null; drawMap(false); drawRest(); nums([0, 0, 0, 0, 0]); cap.innerHTML = ''; setArt(); drawFound();
    if (CALM) { skip = true; place(cur, 0); drawMap(true); nums(final()); slot.classList.add('in'); ready(); skip = busy = false; if (Q.has('pick')) pick(); return; }
    say('Insert memory card', ''); $('.L').classList.remove('late'); await on; if (seen) document.body.classList.add('lit'); place(cur, 1, seen ? 0 : 560); if (!seen && !skip) snd([120, 'wait']);
    await wait(skip ? 0 : seen ? 180 : 640); await insert(seen); await check(seen ? 900 : 2400); await wait(skip ? 0 : 200); ready(); $('.L').classList.add('late'); busy = false; skip = false; }

async function swap(i) { if (busy || i < 0 || i >= Y.length) return; const again = i === cur; busy = true; $('.pin').classList.remove('on');
    if (scrollY > 60) { scrollTo({ top: 0, behavior: CALM ? 'auto' : 'smooth' }); await wait(CALM ? 0 : 450); }
    clear(); say('Ejecting', '', 'busy'); snd([0, 'eject'], ...(again || CALM ? [] : [[430, 'pass', i]])); slot.classList.remove('in'); place(cur, 1, 300); $('.rest').style.opacity = 0; cap.innerHTML = ''; $$('i.d', map).forEach(c => c.className = 'd'); nums([0, 0, 0, 0, 0]);
    await wait(CALM ? 0 : 320); cur = i; R = Y[i]; address(); list = 'rank'; sel = 0; place(cur, 1, 420); setArt(); tint(R.colour); drawMap(false); drawRest(); nums([0, 0, 0, 0, 0]); drawFound(); await wait(CALM ? 0 : again ? 200 : 440);
    await insert(true); await check(CALM ? 1 : again ? 2800 : 1500); $('.rest').style.opacity = ''; ready(); busy = false; skip = false; }

// ── Touch ───────────────────────────────────────────────────────────────────
document.addEventListener('click', e => { if (e.target.closest('[data-snd]')) return void flip(); if (document.body.classList.contains('boot')) { skip = true; return; } const q = s => e.target.closest(s); let el;
    if (q('.story')) return; if (q('[data-insert]')) return leavePick(Math.round(pos)); if ((el = q('[data-step]'))) return slide(Math.round(pos) + +el.dataset.step);
    if (mode === 'pick') return; if ((el = q('.rail [data-card]'))) { const i = +el.dataset.card; return i === cur || i >= Y.length ? pick() : swap(i); } if ((el = q('[data-go]'))) return swap(+el.dataset.go);
    if ((el = q('[data-list]'))) { list = el.dataset.list; sel = 0; $$('.chip').forEach(c => c.classList.toggle('on', c === el)); $('.grid').outerHTML = `<div class="grid arrive">${gridHtml()}</div>`; $('.pane').innerHTML = paneHtml(save(R.order[list][0])); return clear(); }
    if ((el = q('[data-save]'))) { sel = +el.dataset.save; clear(); $$('.sv').forEach(s => s.classList.toggle('on', s === el)); const k = R.order[list][sel]; $('.pane').innerHTML = paneHtml(save(k)); return lightSave(k); }
    if ((el = q('[data-mo]'))) { const m = moments()[+el.dataset.mo]; clear(); el.classList.add('on'); return light(m.d, { k: m.k, t: `${m.l}: ${m.b}`, s: m.s }); }
    if ((el = q('[data-do]'))) { if (busy) return; if (el.dataset.do === 'share') return share(); return play(); } });
const pickCol = (eqEl, x) => { const cs = $$('.co', eqEl), r = eqEl.getBoundingClientRect(), i = Math.max(0, Math.min(cs.length - 1, Math.floor((x - r.left) / r.width * cs.length))); if (cs[i].classList.contains('on')) return; clear(); cs[i].classList.add('on');
    const id = eqEl.dataset.eq, U = R.t.unlocks, mt = R.months.map(m => m[0] + m[1] + m[2]), v = { h: R.hours, w: R.weekdays, m: mt }[id][i], ds = id === 'h' ? R.hourDays[i] : R.heat.flatMap((_, d) => d <= last() && (id === 'w' ? (new Date(Date.UTC(R.year, 0, 1 + d)).getUTCDay() + 6) % 7 === i : +iso(d).slice(5, 7) - 1 === i) && lvl(d) ? [d] : []);
    light(ds, { t: id === 'h' ? `${String(i).padStart(2, '0')}:00 to ${String((i + 1) % 24).padStart(2, '0')}:00` : id === 'w' ? `${WD[i]}s` : MONL[i], s: `${pl(v, 'unlock')} · ${pl(ds.length, 'day')}` }); };
let eqOn = null; document.addEventListener('pointerdown', e => { eqOn = e.target.closest('[data-eq]'); if (eqOn && !busy) pickCol(eqOn, e.clientX); }); document.addEventListener('pointermove', e => { if (eqOn && e.buttons && !busy) pickCol(eqOn, e.clientX); }); addEventListener('pointerup', () => eqOn = null);
// ── No card in the slot: every card can be slid through freely, and nothing below has any data ──────────────
// A real scroller lies over the bay, so the phone's own momentum and snapping do the work; the cards follow its position
const scr = $('.scr'), stepW = () => $('.rail .card').offsetWidth * .9 + 14; let pos = cur, near = cur, dropY = 0, artT = 0, swiped = 0;
const layout = () => { const w = $('.rail .card').offsetWidth; $$('.rail .card').forEach((el, j) => { const o = j - pos, a = Math.abs(o), s = Math.sign(o), m = Math.min(1, a), k = 1 - .2 * m;
    el.style.transform = `translate(${s * (m * (w * .9 + 14) + Math.max(0, a - 1) * (w * .8 + 14))}px, ${(a < .5 ? dropY : 0) + m * w * .02}px) scale(${k})`; el.style.filter = m > .02 ? `brightness(${1 - .42 * m})` : ''; el.style.zIndex = a < .5 ? 1 : 0; el.style.visibility = a > 3 ? 'hidden' : ''; }); };
const face = () => { const y = Y[near]; $('.ins .go').textContent = y ? `Insert ${y.year}` : `Opens in October ${Y.at(-1).year + 1}`; $('.ins .go').disabled = !y; rt.textContent = y ? `${String(near + 1).padStart(2, '0')} / ${Y.length}` : 'Empty';
    $('[data-step="-1"]').disabled = near === 0; $('[data-step="1"]').disabled = near === Y.length; tint(y ? y.colour : '143, 152, 160');
    clearTimeout(artT); if (y) artT = setTimeout(() => { if (mode === 'pick' && Y[near] === y) setArt(y); }, 160); };
const onScroll = () => { if (mode !== 'pick') return; pos = scr.scrollLeft / stepW(); const i = Math.max(0, Math.min(Y.length, Math.round(pos))); if (i !== near) { near = i; moved = performance.now(); pips = 0; snd([0, 'pass', i]); navigator.vibrate?.(5); face(); } layout(); };
scr.addEventListener('scroll', onScroll, { passive: true });
const slide = i => { i = Math.max(0, Math.min(Y.length, i)); scr.scrollTo({ left: i * stepW(), behavior: CALM ? 'auto' : 'smooth' }); };
const DECK = () => [$('.deck'), $$('.map, .cap, .under')];
// The slot moves down to show whole cards; only transforms move, the page itself changes its height once
async function pick(by = 0) { if (busy || mode === 'pick') return; busy = true; $('.pin').classList.remove('on'); if (scrollY > 10) { scrollTo({ top: 0, behavior: CALM ? 'auto' : 'smooth' }); await wait(CALM ? 0 : 380); }
    clear(); cap.innerHTML = ''; $$('.rail img').forEach(i => i.loading = 'eager'); mode = 'pick'; near = cur; pos = cur; dropY = 0; const [deck, low] = DECK(), a = deck.getBoundingClientRect().top, a2 = map.getBoundingClientRect().top - a;
    slot.classList.remove('in'); navigator.vibrate?.(8); snd([0, 'eject']); document.body.classList.add('pick'); say('Select memory card', '', 'none');
    $$('i.d', map).forEach(c => c.className = 'd'); $('.nums').querySelectorAll('b').forEach(b => b.textContent = '–'); $('.who h1').textContent = 'No card inserted'; $('.who p').textContent = `${Y.length} cards on file, ${Y[0].year} to ${Y.at(-1).year}`;
    $('.found').innerHTML = '<span class="fo"></span>'.repeat(12); $('.under').classList.add('finding'); face();
    pips = 0; pip();
    const d = deck.getBoundingClientRect().top - a, d2 = map.getBoundingClientRect().top - deck.getBoundingClientRect().top - a2;
    if (!CALM) { const o = { duration: 420, easing: 'cubic-bezier(.2, .9, .25, 1)' }; deck.animate([{ transform: `translateY(${-d}px)` }, { transform: 'none' }], o); low.forEach(e => e.animate([{ transform: `translateY(${-d2}px)` }, { transform: 'none' }], o)); $('.ins > div').animate([{ opacity: 0 }, { opacity: 0, offset: .4 }, { opacity: 1 }], 420); }
    $$('.rail .card').forEach(el => { el.style.transition = CALM ? 'none' : 'transform 380ms var(--spring), filter 380ms'; el.classList.remove('off'); }); layout(); scr.scrollLeft = cur * stepW();
    await wait(CALM ? 0 : 390); $$('.rail .card').forEach(el => el.style.transition = 'none'); busy = false; onScroll(); if (by) slide(cur + by); }
async function leavePick(i) { if (busy || mode !== 'pick' || i >= Y.length) return; busy = true; if (Math.abs(pos - i) > .02) { slide(i); for (let t = 0; t < 700 && Math.abs(scr.scrollLeft / stepW() - i) > .02; t += 30) await wait(30); }
    pos = i; mode = 'in'; clearTimeout(pipT); cur = i; R = Y[i]; address(); list = 'rank'; sel = 0; if (!CALM) { const w = $('.rail .card').offsetWidth, el = $$('.rail .card')[i]; $$('.rail .card').forEach(c => { c.style.transition = 'transform 300ms var(--spring), filter 300ms'; }); el.style.transform = `translateY(${-w * .1}px)`; await wait(150); }
    say('Reading card', '', 'busy'); const [deck, low] = DECK(), a = deck.getBoundingClientRect().top, a2 = map.getBoundingClientRect().top - a; document.body.classList.remove('pick'); const d = deck.getBoundingClientRect().top - a, d2 = map.getBoundingClientRect().top - deck.getBoundingClientRect().top - a2; document.body.classList.add('pick');
    const o = { duration: CALM ? 1 : 340, easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'forwards' }, run = [deck.animate([{ transform: 'none' }, { transform: `translateY(${d}px)` }], o), ...low.map(e => e.animate([{ transform: 'none' }, { transform: `translateY(${d2}px)` }], o)), $('.ins > div').animate([{ opacity: 1 }, { opacity: 0 }], { ...o, duration: CALM ? 1 : 140 })];
    dropY = 0; place(i, 0, 340, 'cubic-bezier(.5, 0, .7, 1)'); if (!CALM) snd([0, 'slide', .33]); await wait(CALM ? 0 : 345); snd([0, 'seat']); document.body.classList.remove('pick'); run.forEach(r => r.cancel()); tint(R.colour);
    drawMap(false); drawRest(); $('.rest').style.opacity = 0; nums([0, 0, 0, 0, 0]); drawFound(); setArt(); slot.classList.add('in', 'thunk'); $('main').classList.add('thunk'); navigator.vibrate?.(12); await wait(CALM ? 0 : 240); slot.classList.remove('thunk'); $('main').classList.remove('thunk');
    await check(CALM ? 1 : 1500); $('.rest').style.opacity = ''; ready(); busy = false; skip = false; }

// Fingers: sideways scrolls (the browser's own), down pushes the card into the slot; a mouse drags both ways
let g = null; const cardAt = x => { let best = 0, bd = 1e9; $$('.rail .card').forEach((c, j) => { const r = c.getBoundingClientRect(), dd = Math.abs(x - r.left - r.width / 2); if (dd < bd) { bd = dd; best = j; } }); return best; };
scr.addEventListener('pointerdown', e => { if (mode !== 'pick' || busy) return; g = { x: e.clientX, y: e.clientY, t: e.pointerType, s: scr.scrollLeft, ax: '', vx: 0, lx: e.clientX, lt: e.timeStamp }; });
scr.addEventListener('pointermove', e => { if (!g) return; const dx = e.clientX - g.x, dy = e.clientY - g.y; if (!g.ax && Math.hypot(dx, dy) > 7) { g.ax = Math.abs(dy) > Math.abs(dx) * 1.2 ? 'y' : 'x'; if (g.t === 'mouse' || g.ax === 'y') scr.setPointerCapture(e.pointerId); if (g.t === 'mouse' && g.ax === 'x') scr.style.scrollSnapType = 'none'; }
    if (g.ax === 'y' && near < Y.length) { dropY = Math.max(-24, Math.min(90, dy > 0 ? dy * .8 : dy * .3)); layout(); }
    if (g.ax === 'x' && g.t === 'mouse') { scr.scrollLeft = g.s - dx; const dt = e.timeStamp - g.lt; if (dt > 0) g.vx = .7 * g.vx + .3 * (e.clientX - g.lx) / dt; g.lx = e.clientX; g.lt = e.timeStamp; } });
const up = e => { if (!g) return; const o = g; g = null; if (o.ax === 'y') { swiped = Date.now(); if (dropY > 44) return leavePick(near); dropY = 0; const c = $$('.rail .card')[near]; c.style.transition = 'transform 260ms var(--spring)'; layout(); setTimeout(() => mode === 'pick' && (c.style.transition = 'none'), 270); }
    else if (o.ax === 'x' && o.t === 'mouse') { swiped = Date.now(); const to = Math.max(0, Math.min(Y.length, Math.round(pos - o.vx * 260 / stepW()))); slide(to); setTimeout(() => scr.style.scrollSnapType = '', 520); } };
scr.addEventListener('pointerup', up); scr.addEventListener('pointercancel', () => { if (g?.ax === 'y') { dropY = 0; layout(); } g = null; });
scr.addEventListener('click', e => { if (mode !== 'pick' || busy || Date.now() - swiped < 80) return; const i = cardAt(e.clientX); i === near ? leavePick(i) : slide(i); });
let sx = null; bay.addEventListener('pointerdown', e => sx = mode === 'in' ? e.clientX : null); bay.addEventListener('pointerup', e => { if (sx != null && Math.abs(e.clientX - sx) > 34 && !busy) { pick(e.clientX < sx ? 1 : -1); e.target.addEventListener('click', ev => ev.stopPropagation(), { once: true, capture: true }); } sx = null; });
addEventListener('keydown', e => { if ($('.story')) return; if (mode === 'pick') { if (e.key === 'ArrowLeft') { e.preventDefault(); slide(near - 1); } if (e.key === 'ArrowRight') { e.preventDefault(); slide(near + 1); } if (e.key === 'Enter' && !e.target.closest('button')) leavePick(near); if (e.key === 'Escape') leavePick(cur); return; } if (e.key === 'ArrowLeft') pick(-1); if (e.key === 'ArrowRight') pick(1); if (e.key === 'Escape') clear(); });

// ── The recap ───────────────────────────────────────────────────────────────────────────────────────────────
const ctx = () => ({ R, Y, G, i: cur, who: WHO, site, base, file, vb, sharp, cardHtml, MCARD, statusBar, MARK, X, SPK, ICON, esc, n, pl, time, day, idx, iso, span, start, daysIn, last, lvl, monthTop, gap, MON, MONL, WD, PARTS, final, save });
// The address follows the card in the slot, so a copied link opens that year
const address = () => { try { history.replaceState(null, '', `${base}memory-card/${R.year}/${location.search}`); } catch { /* a local file */ } };
const share = o => { if (!busy) window.MCSheet({ ...ctx(), play }, o); };
// With the sound on, the recap's first part is written before anybody presses Play
const warm = () => { if (A.on() && !Q.has('film')) setTimeout(() => { if (mode === 'in' && !busy) window.MCStory({ ...ctx(), dry: true }).warm(); }, 400); };
const play = (at, one) => { if (!busy) window.MCStory({ ...ctx(), film: Q.has('film'), one: Q.has('one') || one, share, at, done: next => next && pick() }); };

addEventListener('scroll', () => $('.pin').classList.toggle('on', !busy && mode === 'in' && map.getBoundingClientRect().bottom < 20), { passive: true });
addEventListener('resize', () => mode === 'pick' ? layout() : place(cur, 0));
window.__mc = { share, cards: () => window.MCCards(ctx()), swap, pick, slide, leavePick, play, state: () => ({ busy, mode, pos, year: R.year }) };
const y0 = Y.findIndex(y => y.year === +(Q.get('y') ?? window.MC.year)); if (y0 >= 0) { cur = y0; R = Y[cur]; }
boot().then(() => { if (!Q.has('play')) return; try { history.replaceState(null, '', location.pathname); } catch { /* a local file */ } play(); });
})();
