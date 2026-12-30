// The Memory Card's logo, made of Savepoint's three shards: the gold one is the card's contacts, the blue one the card, the green one
// the save arrow on its way in. At rest (svg) and in motion, where the crystal turns into it (start.js draws that)
(() => {
'use strict';
const G = [245, 210, 122], g = [229, 177, 67], B = [143, 208, 247], b = [102, 192, 244], N = [108, 200, 94], n = [82, 176, 67], W = [255, 255, 255];
const clamp = x => Math.max(0, Math.min(1, x)), mix = (a, z, f) => a + (z - a) * f, col = (a, z, f) => a.map((v, i) => mix(v, z[i], clamp(f))), rgb = c => `rgb(${c.map(Math.round).join()})`, mirror = p => p.map(([x, y]) => [100 - x, y]);
// A spring from 0 to 1 that has settled after d ms (z under 1 overshoots), a smooth step, a single bump, a dying swing
const spr = (x, d, z = .72) => { if (x <= 0) return 0; const w = 4.6 / (z * d); if (z >= 1) return 1 - Math.exp(-w * x) * (1 + w * x); const q = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * x) * (Math.cos(q * x) + z * w / q * Math.sin(q * x)); };
const io = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10); }, bump = x => x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x) ** 2, ring = (x, d) => x <= 0 ? 0 : Math.exp(-4 * x / d) * Math.sin(2 * Math.PI * x / (d * .62));

// ── The logo at rest, in a box of 100 × 100: left halves, the right ones are their mirror (the card's right top corner is cut) ──
const ARROW = { hw: 18, h: 30, y: 5.5 }, CARD = { x: 16, y0: 22, y1: 79, k: 13 }, GAP = 13.2, FOOT = [0, 1].map(i => { const x = CARD.x + i * 18.333; return [[x + 13, 84], [x + 13, 95], [x, 95], [x, 84]]; });
const DIP = ARROW.y + ARROW.h + GAP - CARD.y0; // how deep the arrow's notch goes into the card
const svg = () => { const pt = p => p.map(q => q.map(v => +v.toFixed(2)).join()).join(' '), pair = (l, r, c, d) => `<g><polygon points="${pt(l)}" fill="${c}"/><polygon points="${pt(r)}" fill="${d}"/></g>`, { x, y0, y1, k } = CARD, a = [[50 - ARROW.hw, ARROW.y], [50, ARROW.y], [50, ARROW.y + ARROW.h]], l = [[x, y0], [50 - .6 * DIP, y0], [50, y0 + DIP], [50, y1], [x, y1]], r = [[50 + .6 * DIP, y0], [100 - x - k, y0], [100 - x, y0 + k], [100 - x, y1], [50, y1], [50, y0 + DIP]];
    return `<svg class="cr" viewBox="14 4 72 92.5" aria-hidden="true">${pair(a, mirror(a), rgb(N), rgb(n))}${pair(l, r, rgb(B), rgb(b))}${FOOT.map(f => pair(f, mirror(f), rgb(G), rgb(g))).join('')}</svg>`; };

// ── The same in motion, on a canvas ──
let C;
const path = p => { C.beginPath(); p.forEach((q, i) => i ? C.lineTo(q[0], q[1]) : C.moveTo(q[0], q[1])); C.closePath(); };
const poly = (p, c, a = 1) => { if (a <= 0) return; C.globalAlpha = a; C.fillStyle = C.strokeStyle = rgb(c); path(p); C.fill(); C.lineWidth = .3; C.stroke(); C.globalAlpha = 1; };
const both = (p, l, r, a) => { poly(p, l, a); poly(mirror(p), r, a); };
const scaled = (sx, sy, ox, oy, fn) => { C.save(); C.translate(ox, oy); C.scale(sx, sy); C.translate(-ox, -oy); fn(); C.restore(); };
// a light running over whatever has been drawn so far
const shine = x => { if (x <= 0 || x >= 1) return; C.save(); C.globalCompositeOperation = 'source-atop'; const m = mix(-50, 170, io(x) * .6 + x * .4), s = C.createLinearGradient(m - 24, 0, m + 24, 16); [[0, 0], [.5, .75], [1, 0]].forEach(([o, a]) => s.addColorStop(o, `rgba(255,255,255,${a})`)); C.fillStyle = s; C.fillRect(-40, -60, 180, 220); C.restore(); };
const cG = [[50, 10.9], [50, 31.6], [35.74, 31.6]], cB = [[31.83, 37.35], [50, 37.35], [50, 60.35], [32.4, 60.35], [24.7, 47.7]], cN = [[35.97, 66.1], [50, 66.1], [50, 89.1]];
// The crystal comes together, t ms after the screen lights up
const gather = t => { [[cG, G, g, 0, -58, 120], [cB, B, b, -64, 0, 240], [cN, N, n, 0, 58, 360]].forEach(([p, l, r, x, y, d]) => { const f = 1 - spr(t - d, 640, .66), o = clamp((t - d) / 160), to = q => q.map(v => [v[0] + x * f, v[1] + y * f]); poly(to(p), l, o); poly(to(mirror(p)), r, o); }); shine((t - 760) / 560); };
// The blue shard becomes the card, its top edge giving way to the arrow by dip
const card = (u, dip) => { const f = i => spr(u - (i === 6 ? 110 : i === 0 || i === 5 ? 190 : 140), 640, .76), { x, y0, y1, k } = CARD, A = [cB[0], [40, 37.35], cB[1], cB[2], [40, 60.35], cB[3], cB[4]], Z = [[x, y0], [33, y0], [50, y0], [50, y1], [33, y1], [x, y1], [x, (y0 + y1) / 2]], p = A.map((q, i) => q.map((v, j) => mix(v, Z[i][j], f(i)))), r = mirror(p), q = k * clamp(spr(u - 470, 460, 1));
    const L = p.slice(), R = [[r[0][0] - q, r[0][1]], [r[0][0], r[0][1] + q], r[6], r[5], r[4], r[3], r[2]]; if (dip > 0) { const hw = .6 * dip, y = y0 + dip; L.splice(1, 2, [50 - hw, p[2][1]], [50, y]); R.splice(6, 1, [50, y], [50 + hw, p[2][1]]); } else R.push(r[1]); poly(L, B); poly(R, b); };
// The gold one comes apart and swings down to be the contacts, which light up when the arrow lands
const HIT = 860;
const contacts = (u, on) => [[[42.87, 21.25], [42.87, 31.6], [35.74, 31.6], [39.3, 26.4]], [[50, 10.9], [50, 31.6], [42.87, 31.6], [42.87, 21.25]]].forEach((q, i) => { const F = FOOT[i], w = u - 110 - i * 90, k = io(w / 540), e = 1 - (1 - clamp(w / 540)) ** 2, mid = p => [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2], a = mid(q), z = mid(F), j = 1 - k, lit = Math.max(on[i], bump((u - HIT - 20 - (1 - i) * 80) / 460));
    const X = j * j * a[0] + 2 * j * k * (a[0] - 52 + i * 8) + k * k * z[0], Y = j * j * a[1] + 2 * j * k * (a[1] - 6) + k * k * z[1] - Math.abs(ring(w - 540, 300)) * 5; both(q.map((v, m) => [X + mix(v[0] - a[0], F[m][0] - z[0], e), Y + mix(v[1] - a[1], F[m][1] - z[1], e)]), col(G, W, lit), col(g, W, lit)); });
// The green one dips, climbs behind the card, hangs a moment and drops in
const arrow = u => { const f = HIT - 190, up = io((u - 120) / 460), k = io((u - 200) / 380), t = clamp((u - f) / 190), top = u < f ? mix(66.1 + 3 * bump((u - 50) / 260), -28, up) - 2.5 * bump((u - HIT + 340) / 300) : u < HIT ? mix(-30.5, ARROW.y, t * t * t) : ARROW.y + ring(u - HIT, 440) * 5, w = mix(14.03, ARROW.hw, k); return { top, p: [[50 - w, top], [50, top], [50, top + mix(23, ARROW.h, k)]] }; };
const LAND = 1000;
// took: how long ago each save went into the card. It gives a little under every one, and its contacts light up
const turn = (u, took = []) => { const s = bump(u / 300) * .07; scaled(1 + s * .7, 1 - s, 50, 50, () => { const a = arrow(u), front = u >= 560, gulp = took.reduce((x, w) => x + bump(w / 210), 0), on = [0, 1].map(i => Math.min(1, took.reduce((x, w, j) => x + (j % 2 === i ? bump(w / 300) * .8 : 0), 0))), press = ring(u - HIT, 520) * .07 + gulp * .035; if (!front) both(a.p, N, n); scaled(1 + press * .5, 1 - press, 50, 95, () => card(u, front ? Math.max(0, a.top + ARROW.h + GAP - CARD.y0) : 0)); contacts(u, on); if (front) both(a.p, N, n); shine((u - 1080) / 620); }); };

window.MCLogo = { svg: svg(), clamp, mix, spr, io, bump, ring, rgb, G, g, B, b, N, n, W, HIT, gather: (c, t) => { C = c; gather(t); }, turn: (c, u, took) => { C = c; turn(u, took); } };
})();
