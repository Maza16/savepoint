// The next design ("game first"): what its pages share (ES module, no JSX; styles .cp-* in preview.css). Used by the consoles
// (console-preview.js), the hub (hub-preview.js), activity/preview.js, series/preview.js and changelog/preview.js. One switch
// for all of them, remembered on the device (gh:profPreview); off, every page is the current design.
//   const pv = useProfPreview();
//   pv ? <SeriesPreview … /> : …current header and main…
// A page opens on a stage: one game's art behind the header, its logo or name and numbers, then the page's lists.
import { createElement as h, Fragment, useState, useEffect, useRef } from 'react';
import { Roll } from './roll.js';
import { shortAgo } from './game-view.js';
import { fmtMin } from './sheet-extras.js';
import { toMs, dayKey, fmtDate } from './time.js';
import { firstLoad, loadLogo, artFocus } from './art-tools.js';
import { raIcon } from './ra-icon.js';
import { steamPick, steamArtReady } from './steam-art.js';

export const ROOT = new URL('../', import.meta.url).href;
export const COLOR = { ra: '#e5b143', steam: '#66c0f4', xbox: '#52b043' };
export const BLUE = '#66c0f4', GOLD = '#e5b143', SILVER = '#b8c4ce';
export const LOG_FIRST_YEAR = 2026;   // play sessions are logged from here (scripts/lib/playtime.js)
export const NEARLY = 75, STALE_MS = 30 * 864e5;   // the Progress tab's rules

// ── The switch ──────────────────────────────────────────────────────────────
const KEY = 'gh:profPreview';
const readOn = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
if (readOn()) document.documentElement.classList.add('pv');   // what preview.css hangs the shared controls' look on (the hub sets it itself)
export const useProfPreview = () => useState(readOn)[0];   // set on the hub only; a page keeps what it opened with
export const PreviewButton = ({ on, onClick }) => h('button', { className: 'share-btn bld anim-fade', role: 'switch', 'aria-checked': on, onClick,
  title: on ? 'Preview build is on, for the whole app: back to the current design' : 'Preview build: try the next design of the whole app' }, h(Icon, { n: 'flask', s: 14 }), 'Preview');

// ── Small pieces ────────────────────────────────────────────────────────────
const P = {
  flask: ['M10 2v7.31', 'M14 9.3V1.99', 'M8.5 2h7', 'M14 9.3a6.5 6.5 0 1 1-4 0', 'M5.52 16h12.96'],
  chev: ['m9 18 6-6-6-6'], down: ['m6 9 6 6 6-6'], x: ['M18 6 6 18', 'm6 6 12 12'], find: ['m21 21-4.3-4.3', 'M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z'],
  up: ['m18 15-6-6-6 6'], share: ['M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'm8.59 13.51 6.83 3.98', 'm15.41 6.51-6.82 3.98'],
  refresh: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16', 'M8 16H3v5'],
  check: ['M20 6 9 17l-5-5'], plus: ['M5 12h14', 'M12 5v14'], grid: ['M3 3h7v7H3z', 'M14 3h7v7h-7z', 'M14 14h7v7h-7z', 'M3 14h7v7H3z'], list: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
};
export const Icon = ({ n, s = 14, className }) => h('svg', { width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, className },
  ...P[n].map((d, i) => h('path', { key: i, d })));
export const num = n => Math.round(n).toLocaleString('en-US');
export const fold = s => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const hours = m => m >= 6000 ? `${num(m / 60)}h` : fmtMin(m);
export const ago = ms => !ms ? '' : Date.now() - ms > 365 * 864e5 ? fmtDate(ms) : `${shortAgo(ms)} ago`;
export const pctOf = g => g.n > 0 ? g.e / g.n * 100 : 0;
export const pctText = p => p > 0 && p < 1 ? '<1%' : `${Math.floor(p)}%`;
export const nameKey = n => (/^[a-z]/i.test(n) ? '2' : /^\d/.test(n) ? '1' : '0') + n.toLowerCase();
export const byName = (a, b) => nameKey(a.name).localeCompare(nameKey(b.name));
export const gone = e => { e.currentTarget.style.visibility = 'hidden'; };
// Every picture of the preview: hidden until it's in, then it fades (.pvi in preview.css); one the browser already has shows at
// once, or fades too with `go` (a stage's art). The mark is an attribute React doesn't know, so it never rewrites it
const shown = el => { if (el?.complete && el.naturalWidth) el.dataset.ok = ''; };
export const Pic = ({ go, onLoad, className, ...p }) => h('img', { alt: '', ...p, ref: shown, onLoad: e => { e.currentTarget.dataset.ok = ''; onLoad?.(e); }, className: `${className ? `${className} ` : ''}pvi${go ? ' go' : ''}` });
// True for a part whose data came after it was first drawn: its pieces may arrive one after another (.stagger), never after a tab
// switch or a filter, where the data was there already
export const useFresh = ready => useRef(!ready).current;
export const useWide = (q = '(min-width: 1024px)') => { const [w, set] = useState(() => matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []); return w; };

const files = {};
export const getJson = path => files[path] ??= fetch(ROOT + path).then(r => r.ok ? r.json() : null).catch(() => null);

const TILDE = { Hack: '255,107,107', Homebrew: '102,192,244', Demo: '87,203,222' };
export const Tags = ({ tags }) => (tags ?? []).map(t => { const c = TILDE[t] ?? '143,152,160'; return h('span', { key: t, className: 'cp-tag', style: { color: `rgb(${c})`, borderColor: `rgba(${c},.35)`, background: `rgba(${c},.1)` } }, t); });
export const Bar = ({ g, min = 1.5 }) => h('span', { className: 'cp-bar' }, h('i', { style: { width: `${g.e ? Math.max(min, pctOf(g)) : 0}%`, background: g.done ? GOLD : g.beaten ? SILVER : BLUE } }));

// Section heading: `to` = a link on the right (`on` a tap, or `href`), `pill` = a fact there, `n` = a count after the title
export const Head = ({ t, gold, to, on, href, pill, n }) => h('h2', { className: `cp-h${gold ? ' g' : ''}` }, t, n != null && h('i', null, num(n)),
  to && h(href ? 'a' : 'button', { className: 'cp-to anim-fade', onClick: on, href }, to, h(Icon, { n: 'chev', s: 13 })), pill && h('span', { className: 'cp-pill anim-fade' }, pill));
export const More = ({ open, total, on }) => h('button', { className: 'cmp-more', onClick: on, 'aria-expanded': open }, open ? 'Show less' : `Show all ${num(total)}`, h(Icon, { n: 'down', className: open ? 'rot' : '' }));
export const Chips = ({ items, on, pick, label, children }) => h('div', { className: 'frow', role: 'group', 'aria-label': label ?? 'Show' }, items.map(([id, l, n, icon]) =>
  h('button', { key: id, className: `fchip${on === id ? ' on' : ''}`, 'aria-pressed': on === id, onClick: () => pick(id) }, icon && h('img', { src: icon, alt: '', className: 'cp-sys-i', onError: gone }), l, n != null && h('span', { className: 'n' }, num(n)))), children);
export const Find = ({ q, set, ph, sort, setSort, sorts, children }) => h('div', { className: 'fbar' },
  h('div', { className: 'fsearch' }, h(Icon, { n: 'find' }),
    h('input', { type: 'text', inputMode: 'search', value: q, onChange: e => set(e.target.value), placeholder: ph, 'aria-label': ph }),
    q && h('button', { onClick: () => set(''), 'aria-label': 'Clear search' }, h(Icon, { n: 'x', s: 13 }))),
  sorts && h('select', { className: 'fselect', value: sort, onChange: e => setSort(e.target.value), 'aria-label': 'Sort' }, sorts.map(([v, l]) => h('option', { key: v, value: v }, l))),
  children);
export const Empty = ({ children }) => h('div', { className: 'cp-empty' }, children);

// ".hack//Outbreak" may break after its slashes, not inside the word
export const breakable = n => n.split('//').flatMap((x, i) => i ? ['//', h('wbr', { key: i }), x] : [x]);
// A game's picture in its platform's shape: Steam's and Xbox's portrait cover, RA's square icon (pixel art, scaled sharp).
// A Steam game without a cover: its banner whole, on a blurred copy of itself. Xbox 360 posters are padded black at the
// bottom: .ext (ui.css) fades that part into a blurred copy
export function Cover({ g, bar = true }) {
  const [bad, setBad] = useState(false);
  const box = (cls, ...kids) => h('span', { className: `cp-pic ${cls}` }, ...kids, bar && h(Bar, { g, min: 3 }));
  if (g.p === 'ra') return box('sq', h(Pic, { src: g.icon, loading: 'lazy', className: 'px', onError: gone }));
  if (g.p === 'xbox' && g.ext) return box('', h('span', { className: 'ext cp-ext' }, h(Pic, { className: 'ext-bg', src: g.cover }), h(Pic, { className: 'ext-fg', src: g.cover, loading: 'lazy' })));
  if (bad) return box('bn', h(Pic, { src: g.banner, className: 'b' }), h(Pic, { src: g.banner, className: 'f', onError: gone }));
  return box('', h(Pic, { src: g.cover, loading: 'lazy', onError: e => { if (g.banner) setBad(true); else gone(e); } }));
}
export const Tile = ({ g, line, cls = '' }) => h('button', { className: `cp-tile press ${cls}`, onClick: g.open, title: g.full ?? g.name },
  h(Cover, { g }), h('b', null, breakable(g.name), g.tags?.length ? h(Tags, { tags: g.tags }) : null), g.sub && h('small', { className: 'sub' }, g.sub), h('small', null, line));
export const shelfLine = g => g.p === 'xbox' ? (g.tg ? `${num(g.gs)} / ${num(g.tg)} G` : ago(g.last))
  : g.p === 'ra' ? (ago(g.last) || `${g.e} / ${g.n}`)
  : [ago(g.last), g.n ? `${g.e} / ${g.n}` : hours(g.min)].filter(Boolean).join(' · ');

// ── The stage ───────────────────────────────────────────────────────────────
// The art behind it: the game's hero, cropped round its subject (artFocus), else (`flat`) its screenshot or banner blurred with
// the icon or banner on top. Until the picture and its crop are known a small one lies there blurred; the logo gets 2.5 s, then
// the name is written and stays (useLogo): a title never changes in front of you
const loads = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = src; });
const arts = new Map();
export const artOf = g => { const k = `${g.p}:${g.id}`;
  if (!arts.has(k)) arts.set(k, (async () => {
    if (!g.hero) return { flat: true };
    // Picked on SteamGridDB, which sends no CORS: the crop comes with the pick
    if (g.p === 'ra') return { src: g.hero, pos: g.focus };
    if (g.focus) return await loads(g.hero) ? { src: g.hero, pos: g.focus } : { flat: true };
    const src = await firstLoad(g.hero);
    return src ? { src, cors: true, focus: await artFocus(src) } : { flat: true };
  })());
  return arts.get(k); };
const logos = new Map();
export const logoOf = g => { const k = `${g.p}:${g.id}`, own = () => g.logos?.length ? loadLogo(g.logos) : null; if (!logos.has(k)) logos.set(k, g.logo ? loads(g.logo.src).then(ok => ok ? g.logo : own()) : Promise.resolve(own())); return logos.get(k); };
// A game's title: undefined while its logo loads, then the logo, or null for its written name (it has none, or it took longer than
// `ms`). Decided once per game (`key`)
export function useLogo(key, want, ready, g, ms = 2500) {
  const logo = useAsync(want && ready ? key : null, () => logoOf(g)), [late, setLate] = useState(null), is = useRef({});
  useEffect(() => { if (!want || key == null) return; const t = setTimeout(() => setLate(key), ms); return () => clearTimeout(t); }, [key, want]);
  if (is.current.key !== key) is.current = { key };
  if (is.current.v === undefined) is.current.v = !want || late === key ? null : logo;
  return is.current.v;
}
export function useAsync(key, run) {
  const [s, set] = useState({ key: null, v: undefined });
  useEffect(() => { let live = true; if (key == null) return; run().then(v => live && set({ key, v })); return () => { live = false; }; }, [key]);
  return s.key === key ? s.v : undefined;
}

// size: [phone, desktop] height; part: how much of it the art fills on a phone (the rest is the page's ground, for a stage with
// a lot written on it); foot: more under the numbers that isn't part of the tap (a rail of games); children: in place of all of it
export function Stage({ g, kicker, title, extra, facts = [], pct = null, big = false, open, swipe, size, part = 1, cls = '', foot, children }) {
  const wide = useWide();
  const art = useAsync(g ? `${g.p}:${g.id}` : null, () => artOf(g));
  const wantLogo = (g?.logo || g?.logos?.length) && title == null && !children;
  const id = g ? `${g.p}:${g.id}` : null, logo = useLogo(id, !!wantLogo, true, g);
  const [ph, dh] = size ?? (big ? [500, 540] : [392, 430]), H = wide ? dh : ph * part;
  const pos = art?.focus ? art.focus((document.documentElement.clientWidth || 450) / H) : art?.pos ?? '50%';
  const back = g && (art?.flat || !g.hero ? g.shot || g.banner || g.icon : g.strip || g.banner);
  // The line above the name waits with it: the name's height is known only then, and the line would jump
  const main = !children && h(Fragment, null,
    title == null && logo === undefined ? h('span', { key: `w${id}`, className: 'cp-hd wait', 'aria-label': g.name }, h('span', { className: 'shimmer', style: { width: 96, height: 12, marginBottom: 10 } }), h('span', { className: 'shimmer', style: { width: '56%', height: 44 } }))
      : h('span', { key: id, className: `cp-hd${swipe ? '' : ' anim-fade'}` }, h('span', { className: 'cp-k' }, kicker),
        title ?? h(Fragment, null, logo ? h('img', { src: logo.src, alt: g.name, className: 'cp-logo' }) : h('span', { className: 'cp-t' }, g.name, h(Tags, { tags: g.tags })), g.sub && h('span', { className: 'cp-sub' }, g.sub))),
    extra,
    h('span', { key: `f${id}`, className: `cp-f${swipe ? '' : ' anim-fade'}` }, facts.filter(Boolean).map(([v, l, col], i) => h('span', { key: i }, h('b', { style: col ? { color: col } : undefined }, v), h('small', null, l)))),
    pct != null && h('span', { key: 'bar', className: 'cp-bar st' }, h('i', { className: 'pv-x', style: { width: `${Math.max(1.5, pct)}%`, background: pct >= 100 ? GOLD : BLUE } })));
  const tap = open ?? g?.open;
  return h('section', { className: `cp-stage${big ? ' big' : ''}${art?.flat ? ' flat' : ''}${cls ? ` ${cls}` : ''}${swipe ? '' : ' anim-fade'}`, style: { '--sh': `${ph}px`, '--dh': `${dh}px`, '--part': part } },
    back && h(Pic, { key: back, go: true, src: back, className: `cp-blur${g.p === 'ra' ? ' px' : ''}`, onError: gone }),
    art && !art.flat && h(Pic, { key: art.src, go: true, crossOrigin: art.cors ? 'anonymous' : undefined, src: art.src, className: 'cp-hero', style: { objectPosition: `${pos} 20%` }, onError: gone }),
    h('div', { className: 'cp-shade' }),
    h('div', { className: 'cp-in' },
      art?.flat && (g.p === 'ra' ? h(Pic, { key: g.icon, go: true, src: g.icon, className: 'cp-ic px' }) : h(Pic, { key: g.id, go: true, src: g.banner ?? g.icon, className: 'cp-ic wd' })),
      children || foot ? h('div', { className: 'cp-now' }, children ?? h('button', { className: 'cp-nb', onClick: tap }, main), foot)
        : h('button', { className: 'cp-now', onClick: tap }, main)));
}
// While the tab's game isn't known yet (or there's none): the same height, so nothing jumps
export const NoStage = ({ big, text, size, cls = '' }) => h('section', { className: `cp-stage wait${big ? ' big' : ''} ${cls}`, style: { '--sh': `${size?.[0] ?? (big ? 500 : 392)}px`, '--dh': `${size?.[1] ?? (big ? 540 : 430)}px` } }, h('div', { className: 'cp-shade' }),
  h('div', { className: 'cp-in' }, h('div', { className: 'cp-now' }, text ? h('span', { className: 'cp-t' }, text)
    : h(Fragment, null, h('span', { className: 'shimmer', style: { width: 96, height: 12 } }), h('span', { className: 'shimmer', style: { width: '62%', height: 30, margin: '10px 0 16px' } }), h('span', { className: 'shimmer', style: { width: '80%', height: 38 } })))));
export const SkGrid = ({ c, n = 6 }) => h('div', { className: `cp-grid ${c.p === 'ra' ? 'sq' : ''}` }, Array.from({ length: n }, (_, i) => h('div', { key: i, className: 'shimmer', style: { aspectRatio: c.p === 'ra' ? 1 : 2 / 3 } })));

// ── Unlocks and play time ───────────────────────────────────────────────────
// One unlock: { t (ms), g (game id), name, icon?, desc?, r? (player %), pts?, a (achievement id) }
export const fromChunk = (p, a) => p === 'ra'
  ? { t: toMs(a.date), g: String(a.gameId), a: String(a.achievementId), name: a.title, desc: a.description, pts: a.points, icon: `https://media.retroachievements.org/Badge/${a.badgeName}.png` }
  : { t: toMs(a.unlockedAt), g: String(a.appId ?? a.titleId), a: String(a.apiName), name: a.displayName, desc: a.description, r: a.globalPct, pts: a.gamerscore, icon: a.iconUrl };
export const chunk = (p, i) => getJson(`data/${p}/achievements/${i}.json`).then(d => (d?.recentAchievements ?? []).map(a => fromChunk(p, a)));
export const history = async p => {
  const idx = await getJson(`data/${p}/history/index.json`);
  const all = await Promise.all(Object.keys(idx?.years ?? {}).map(y => getJson(`data/${p}/history/${y}.json`)));
  return all.flatMap(f => f?.unlocks ?? []).map(u => ({ t: toMs(u.t), g: String(u.g), a: String(u.a), name: u.n, r: u.r, pts: u.p }));
};
export const newest = l => l.sort((a, b) => b.t - a.t);
// Badge and description of an unlock known only from the history (no icon there): from the game's own file
export const achIn = (p, f, a) => { const l = Object.values(f?.achievements ?? {}), x = l.find(x => String(x.apiName ?? x.id) === a); if (!x) return null;
  return { desc: x.description, icon: p === 'ra' ? `https://media.retroachievements.org/Badge/${x.badgeName}.png` : x.iconUrl?.startsWith('http') ? x.iconUrl : x.iconUrl ? `https://shared.akamai.steamstatic.com/community_assets/images/apps/${f.appId}/${x.iconUrl}` : null }; };
export const withBadges = async (c, list) => { const fs = {}; await Promise.all([...new Set(list.filter(u => !u.icon).map(u => u.g))].map(async id => { fs[id] = await getJson(`data/${c.p}/games/${id}.json`); }));
  return list.map(u => { if (u.icon || !fs[u.g]) return u; const x = achIn(c.p, fs[u.g], u.a); return x ? { ...u, ...x, icon: c.img ? c.img(x.icon, 128) : x.icon } : u; }); };
// The rarest unlocks ever, one per game first
export const rarest = async (c, n) => { const l = (await history(c.p)).filter(u => u.r != null && u.r > 0).sort((a, b) => a.r - b.r), seen = new Set();
  const one = l.filter(u => !seen.has(u.g) && seen.add(u.g)); return withBadges(c, [...one, ...l.filter(u => !one.includes(u))].slice(0, n)); };
// Rarity (`r`) of RA unlocks: the achievement chunks don't have it, the history does
export const withRarity = async list => { const ys = [...new Set(list.filter(u => u.r == null).map(u => new Date(u.t).getUTCFullYear()))], r = new Map();
  for (const f of await Promise.all(ys.map(y => getJson(`data/ra/history/${y}.json`)))) for (const u of f?.unlocks ?? []) r.set(String(u.a), u.r);
  return list.map(u => u.r == null && r.has(u.a) ? { ...u, r: r.get(u.a) } : u); };
// What the activity log (activity-log.js) is built from, for one platform. RA and Steam: the past year, from the achievement
// chunks and the play sessions; Xbox (no sessions): every unlock since the first
export const loadLog = async p => {
  if (p === 'xbox') return { un: newest(await history('xbox')).map(u => ({ ...u, p })), sess: [], names: {} };
  const years = []; for (let y = LOG_FIRST_YEAR; y <= new Date().getUTCFullYear(); y++) years.push(y);
  const [ch, play] = await Promise.all([Promise.all([1, 2, 3, 4].map(i => chunk(p, i))), Promise.all(years.map(y => getJson(`data/${p}/playtime/${y}.json`)))]);
  const names = Object.assign({}, ...play.map(f => f?.games)), from = Date.now() - 365 * 864e5, un = newest(ch.flat());
  return { un: (p === 'ra' ? await withRarity(un) : un).map(u => ({ ...u, p })), names,
    sess: play.flatMap(f => f?.sessions ?? []).map(s => { const b = toMs(s.end); return { p, g: String(s.gameId), a: toMs(s.start) || b - s.minutes * 6e4, b, min: s.minutes, approx: !!s.approx }; }).filter(s => s.b > from) };
};
// The day a game was finished: Map "p:id" → { day: [word, 'gold' | 'silver'] }
export const loadDone = async (ps = ['ra', 'steam', 'xbox']) => {
  const m = new Map(), put = (p, id, at, word, tier) => { const k = `${p}:${id}`, d = dayKey(at); if (!d) return; if (!m.has(k)) m.set(k, {}); if (tier === 'gold' || !m.get(k)[d]) m.get(k)[d] = [word, tier]; };
  await Promise.all(ps.map(async p => {
    if (p === 'ra') { for (const a of (await getJson('data/ra/profile.json'))?.pageAwards?.visibleUserAwards ?? []) { if (a.awardType === 'Mastery/Completion') put(p, a.awardData, a.awardedAt, a.awardDataExtra === 1 ? 'Mastered' : 'Completed', 'gold'); else if (a.awardType === 'Game Beaten') put(p, a.awardData, a.awardedAt, 'Beaten', 'silver'); } return; }
    const [prof, bt] = await Promise.all([getJson(`data/${p}/profile.json`), getJson(`data/${p}/beaten.json`)]);
    for (const g of prof?.perfectGames ?? []) put(p, g.appId ?? g.titleId, g.completedAt, p === 'steam' ? 'Perfect' : 'Completed', 'gold');
    for (const g of bt?.games ?? []) put(p, g.appId ?? g.titleId, g.beatenAt, 'Beaten', 'silver');
  }));
  return m;
};

// ── Games outside the consoles ──────────────────────────────────────────────
// The consoles hand in games they built from their own index; the other pages build them here, from an index entry or a game's
// own file (the same fields in both)
const EDS = [64, 128, 150, 200, 208, 300, 424], RA = 'https://media.retroachievements.org';
export const xboxImg = (url, w) => !url ? url : url.includes('store-images.s-microsoft.com') ? `${url}${url.includes('?') ? '&' : '?'}w=${w}` : url.includes('images-eds') ? `${url}&w=${EDS.find(x => x >= w) ?? 424}` : url;
// "~Hack~ Name [Subset - Bonus]" → its parts
export const raName = t => { const tags = [], bare = (t ?? '').replace(/~([^~]+)~\s*/g, (_, x) => { tags.push(x); return ''; }).trim(), m = bare.match(/^(.+?)\s*\[Subset\s*[-–]\s*(.+?)\]$/); return { name: m ? m[1].trim() : bare, sub: m ? m[2].trim() : null, tags, full: t }; };
// A Steam game's pictures picked in the admin, over the ones at Steam's addresses (steam-art.js: await steamArtReady first).
// `focus` also says the hero can't be read (artOf); the logo is shown as it is
export const logoPick = k => k?.logo ? { logo: { src: k.logo.thumb, w: k.logo.width, h: k.logo.height } } : {};
export const picked = id => { const k = steamPick(id); return !k ? {} : { ...(k.hero ? { hero: k.hero.url, strip: k.hero.thumb, focus: k.hero.focus ?? '50%' } : {}), ...(k.cover ? { cover: k.cover.thumb } : {}), ...logoPick(k) }; };
export const gameOf = (p, id, d, art) => { d ??= {}; id = String(id);
  if (p === 'steam') { const at = `https://cdn.akamai.steamstatic.com/steam/apps/${id}/`;
    return { p, id, name: d.gameName ?? d.name, icon: d.iconUrl, cover: d.coverUrl ?? `${at}library_600x900.jpg`, banner: d.headerUrl ?? `${at}header.jpg`, hero: d.heroUrl ?? `${at}library_hero.jpg`, logos: [d.logoUrl, `${at}logo_2x.png`, `${at}logo.png`].filter(Boolean), ...picked(id), e: d.unlocked ?? 0, n: d.total ?? 0, min: d.playtimeForever ?? 0 }; }
  if (p === 'xbox') return { p, id, name: d.gameName ?? d.name, icon: xboxImg(d.iconUrl, 208), cover: xboxImg(d.posterUrl ?? d.iconUrl, 300), hero: d.heroUrl ? xboxImg(d.heroUrl, 1600) : null, strip: d.heroUrl ? xboxImg(d.heroUrl, 640) : null, e: d.unlocked ?? 0, n: d.total ?? 0, min: 0 };
  const a = art?.[id], shot = [d.imageIngame, d.imageTitle].find(x => x && !x.endsWith('/000002.png'));
  return { p, id, ...raName(d.title), icon: raIcon(d.imageIcon ? RA + d.imageIcon : null, id, art), shot: shot ? RA + shot : null, con: d.consoleName, hero: a?.hero?.url ?? null, strip: a?.hero?.thumb, banner: a?.grid?.thumb, focus: a?.hero?.focus, ...logoPick(a), e: d.numAwardedToUser ?? 0, n: d.numAchievements ?? 0, min: (d.userTotalPlaytime ?? 0) / 60 }; };
// `hint`: what's known already (a name, an icon), for a game that has no file (never played, want to play)
export const pvGame = async (p, id, hint = {}) => { const [d, art] = await Promise.all([getJson(`data/${p}/games/${id}.json`), p === 'ra' ? getJson('data/ra/art.json') : steamArtReady]), g = gameOf(p, id, d, art?.games);
  if (!d) { if (hint.name) Object.assign(g, p === 'ra' ? raName(hint.name) : { name: hint.name }); g.icon = hint.icon ?? g.icon; } return g; };

// Opens a game in the shared sheet, whatever page it's on
export const openOut = g => import('./game-sheet.js').then(m => m.openGame({ p: g.p, id: g.id, title: g.full ?? g.name, icon: g.icon }));
// Every played game of these platforms, from their indexes: (p, id, hint) → game
export const loadGames = async (ps = ['ra', 'steam', 'xbox']) => {
  const art = ps.includes('ra') ? await getJson('data/ra/art.json') : null, by = {}, made = new Map(); await steamArtReady;
  await Promise.all(ps.map(async p => { const d = await getJson(`data/${p}/games/index.json`); by[p] = (p === 'ra' ? d?.games : d?.achievementProgress) ?? {}; }));
  return (p, id, hint = {}) => { const k = `${p}:${id}`; if (!made.has(k)) { const d = by[p]?.[id], g = gameOf(p, id, d, art?.games); if (!d) Object.assign(g, p === 'ra' ? raName(hint.name) : { name: hint.name ?? 'Unknown game' }, { icon: hint.icon ?? g.icon }); g.open = () => openOut(g); made.set(k, g); } return made.get(k); };
};
// A game as a wide picture (the banner's shape): its banner, else its key art, else its icon on its blurred screenshot
export function WidePic({ g, cls = '', children }) {
  const [bad, setBad] = useState(0), l = [g.banner && [g.banner], (g.strip || g.hero) && [g.strip || g.hero, g.focus]].filter(Boolean), s = l[bad];
  return h('span', { className: `cp-wide ${cls}` }, s ? h(Pic, { key: s[0], src: s[0], loading: 'lazy', className: 'f', style: s[1] ? { objectPosition: `${s[1]} 30%` } : undefined, onError: () => setBad(bad + 1) })
    : (g.shot || g.icon) && h(Fragment, null, h(Pic, { src: g.shot || g.icon, loading: 'lazy', className: 'b' }), g.icon && h(Pic, { src: g.icon, loading: 'lazy', className: 'i', onError: gone })), children);
}
// A row of a series', a day's or a rotation's games, in the platform's edge colour; the picked one outlined
export const Rail = ({ games, on, pick, label }) => h('div', { className: 'cp-rail', role: 'group', 'aria-label': label }, games.map((g, i) =>
  h('button', { key: `${g.p}:${g.id}`, className: `press${on === i ? ' on' : ''}${g.off ? ' off' : ''}`, 'aria-pressed': on == null ? undefined : on === i, title: g.full ?? g.name, 'aria-label': g.full ?? g.name, onClick: e => { e.currentTarget.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest', inline: 'nearest' }); pick(g, i); }, style: { '--p': COLOR[g.p] } }, h(WidePic, { g }))));

// A game's wide art filling a strip or a piece: key art, else the banner, else its icon blurred
export function StripArt({ g }) {
  const [i, set] = useState(0), l = [(g.strip ?? g.hero) && [g.strip ?? g.hero, g.focus], g.banner && [g.banner]].filter(Boolean)[i];
  return l ? h(Pic, { key: l[0], className: 'cp-hero', src: l[0], loading: 'lazy', style: l[1] ? { objectPosition: `${l[1]} 30%` } : undefined, onError: () => set(i + 1) }) : h(Pic, { className: `cp-blur${g.p === 'ra' ? ' px' : ''}`, src: g.shot || g.icon, loading: 'lazy', onError: gone });
}

// A series as a strip of art: its newest started game with key art (`faces`, best first; one whose picture is missing gives way to
// the next, the last resort is the icon, blurred). `line`: how much of it is started
export function SeriesStrip({ name, faces, back, line, done, beat, pct, on, href }) {
  const [i, set] = useState(0), g = faces[i];
  return h(href ? 'a' : 'button', { className: 'cp-sr press wide', onClick: on, href },
    g ? h(Pic, { key: g.id, className: 'cp-hero', src: g.strip ?? g.hero, loading: 'lazy', style: g.focus ? { objectPosition: `${g.focus} 30%` } : undefined, onError: () => set(i + 1) })
      : back && h(Pic, { className: `cp-blur${back.p === 'ra' ? ' px' : ''}`, src: back.shot || back.banner || back.icon, loading: 'lazy', onError: gone }),
    h('span', { className: 'cp-shade' }), h('span', { className: 'tx' }, h('b', null, name), h('small', null, line), (done > 0 || beat > 0) && h('small', null, done > 0 && h('i', { style: { color: GOLD } }, `★ ${done} done`), beat > 0 && h('i', { style: { color: SILVER } }, `${beat} beaten`))),
    h('b', { className: 'pc' }, pctText(pct)), h('span', { className: 'cp-bar' }, h('i', { style: { width: `${Math.max(1, pct)}%`, background: pct >= 100 ? GOLD : BLUE } })));
}
// A game of the shared series (data/hub/series-games.json) in this file's shape
export const seriesGame = (x, art) => { const a = x.p === 'ra' ? art?.[x.id] : null, ra = x.p === 'ra', full = x.p === 'xbox' ? x.art?.replace(/([?&]w=)\d+/, '$11600') : x.art;
  return { p: x.p, id: x.id, ...(ra ? raName(x.title) : { name: x.title }), icon: x.square ?? x.icon, banner: ra ? a?.grid?.thumb : x.p === 'steam' ? x.icon : null, hero: ra ? a?.hero?.url : full, strip: ra ? a?.hero?.thumb : x.art, focus: a?.hero?.focus,
    shot: ra && !x.wide ? x.art : null, ...(x.p === 'steam' ? picked(x.id) : logoPick(a)), e: x.unlocked ?? 0, n: x.total ?? 0, min: x.minutes ?? 0, last: x.lastMs ?? 0, off: !x.unlocked && !x.minutes }; };

// ── Rows of the series sheets (the consoles' and the Series page's; .pg, .pa.lt) ──
// A game (this file's shape): its wide picture, name and facts, how far it is. `on`: a tap (button or link props), null: it
// opens nothing; `facts`: words under the name; `icon`: the platform's; `won`: { at, ach?, pct? } the day it was done and its
// rarest or last achievement
export function SheetGame({ g, on, facts = [], icon, won }) {
  const p = pctOf(g);
  return h(!on ? 'div' : on.href ? 'a' : 'button', { ...on, className: `pg${on ? ' press wide' : ''}`, style: { '--p': COLOR[g.p] } }, h('span', { className: 'al-pic' }, h(WidePic, { g })),
    h('span', { className: 'm' }, h('b', null, breakable(g.name), h(Tags, { tags: g.tags })), g.sub && h('em', null, g.sub),
      h('small', null, icon && h('img', { src: icon, alt: '' }), [...facts, g.last ? `${shortAgo(g.last)} ago` : null].filter(Boolean).join(' · ')),
      won?.at && h('small', { className: 'w' }, h('span', { style: { color: GOLD } }, `★ ${fmtDate(won.at)}`), won.ach && h('span', null, won.ach.replace(/^"|"$/g, '')), won.pct != null && h('span', { className: 'v' }, `${won.pct}%`)),
      g.n > 0 && g.e > 0 && h(Bar, { g })),
    h('span', { className: 'r' }, g.n > 0
      ? h(Fragment, null, h('b', { style: g.done ? { color: GOLD } : undefined }, g.e ? pctText(p) : num(g.n)), h('small', null, g.e ? `${num(g.e)} / ${num(g.n)}` : 'to earn'))
      : h('small', null, g.p === 'ra' ? 'No set' : 'None')));
}
// The newest unlock in the series
export const SheetUnlock = ({ icon, px, name, game, at, on }) => h(!on ? 'div' : on.href ? 'a' : 'button', { ...on, className: 'pa on lt' },
  icon ? h('img', { src: icon, alt: '', className: px ? 'px' : '', onError: gone }) : h('span', { className: 'ph' }),
  h('span', { className: 'm' }, h('b', null, name), h('p', null, game)), h('span', { className: 'r' }, h('small', null, `${shortAgo(at)} ago`)));

// The header of a page that isn't a console: its title, its buttons (children), the Preview switch
export const TitleHead = ({ t, headRef, children }) => h('header', { ref: headRef, className: 'cp-head' }, h('h1', { className: 'cp-title' }, t), children);
// Tabs over the stage that pin when it scrolls away: true once pinned (they need their own ground then)
export function useStuck(ref) {
  const [stuck, set] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(e => set(!e[0].isIntersecting), { rootMargin: matchMedia('(min-width: 768px)').matches ? '-55px 0px 0px' : '0px' }); io.observe(ref.current); return () => io.disconnect(); }, []);
  return stuck;
}
