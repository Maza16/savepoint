// The console pages' preview build ("game first"), shared by profile/ra, profile/steam and profile/xbox (ES module, no JSX;
// shared pieces in preview-kit.js, styles in preview.css). Each page's app.js keeps its data loading, its openers and its
// sheets, turns what it loaded into one shape (`c`, see ConsolePreview) and renders this instead of its header and tabs while
// the Preview switch is on.
//   pv ? <ConsolePreview c={…} /> : …current header and main…
// Every tab opens on a stage: one game's art behind the header and the tab bar, the game's name (Steam: its logo) and numbers
// under them, then the tab's lists.
import { createElement as h, Fragment, useState, useEffect, useMemo, useRef } from 'react';
import { TabBar } from './tabs.js';
import { Roll } from './roll.js';
import { useBatch, batchCls, BatchMeter } from './batch.js';
import { SubFold, subsMatch } from './subseries.js';
import { tierText, tierOf, pctLabel } from './sheet-extras.js';
import { toMs, dayKey, todayKey, addDays } from './time.js';
import { ActivityLog, PastYear, Month30, DayChip, LogSkeleton, buildDays, heatOf } from './activity-log.js';
import { COLOR, BLUE, GOLD, NEARLY, STALE_MS, Icon, num, fold, hours, ago, pctOf, pctText, byName, gone, useWide, Bar, Head, More, Chips, Find, Empty, Cover, Tile, shelfLine,
  useAsync, useFresh, useLogo, Pic, Stage, NoStage, SeriesStrip, StripArt, SkGrid, chunk, history, newest, withBadges, rarest, loadLog, useStuck } from './preview-kit.js';
export { useProfPreview } from './preview-kit.js';
// The preview folds Recent and Progress into Library: the tab to show after a switch, or for an old ?tab= link
export const pvTab = (tab, on) => on ? (tab === 'recent' || tab === 'progress' ? 'library' : tab) : tab === 'library' ? 'progress' : tab;

// ── Home ────────────────────────────────────────────────────────────────────
const Nums = ({ c }) => h('div', { className: 'cp-nums' }, c.nums.map(n => h('div', { key: n.l },
  h('b', { style: { color: n.c } }, n.text ?? h(Roll, { id: n.id, seen: true, value: n.v, fmt: n.fmt ?? num })), h('small', null, n.l))));

function Latest({ c, go }) {
  const list = useAsync(c.p, async () => { const l = []; for (let i = 1; i <= 4 && l.length < 9; i++) l.push(...await chunk(c.p, i)); return newest(l).slice(0, 9); });
  if (list && !list.length) return null;
  const u = list?.[0], g = u && c.game(u.g);
  return h('section', null, h(Head, { t: 'Latest unlocks', gold: true, to: 'Activity', on: () => go('activity') }),
    !u ? h('div', { className: 'shimmer', style: { height: 118 } }) : h('div', { className: 'anim-fade' },
      h('button', { className: 'cp-un press wide', onClick: () => c.open(u.g) }, h(Pic, { src: u.icon, className: c.p === 'ra' ? 'px' : '' }),
        h('span', { className: 'm' }, h('b', null, u.name), h('small', null, c.p === 'ra' && u.desc ? `${u.desc} · ` : '', g?.name)),
        h('span', { className: 'v', style: { color: c.p === 'ra' ? GOLD : tierText(tierOf(u.r)) } }, c.p === 'ra' ? `${u.pts} pt` : u.r != null ? `${pctLabel(u.r)}%` : '', h('small', null, ago(u.t)))),
      h('div', { className: 'cp-bd' }, list.slice(1).map(x => h('button', { key: `${x.g}-${x.a}`, className: 'press', onClick: () => c.open(x.g), title: `${x.name} · ${c.game(x.g)?.name ?? ''}`, 'aria-label': x.name },
        h(Pic, { src: x.icon, loading: 'lazy', className: c.p === 'ra' ? 'px' : '' }))))));
}
function Rarest({ c, n }) {
  const list = useAsync(`${c.p}-${n}`, () => rarest(c, n));
  if (list && !list.length) return null;
  return h('section', null, h(Head, { t: 'Rarest unlocks', gold: true }),
    h('div', { className: `cp-cols${list ? ' anim-fade' : ''}`, style: { '--n': n } }, !list ? Array.from({ length: n }, (_, i) => h('div', { key: i, className: 'shimmer', style: { aspectRatio: 1 } }))
      : list.map(u => h('button', { key: `${u.g}-${u.a}`, className: 'cp-rare press', onClick: () => c.open(u.g), title: u.name }, h(Pic, { src: u.icon, loading: 'lazy', style: { borderColor: tierOf(u.r)?.color }, onError: gone }),
        h('b', { style: { color: tierText(tierOf(u.r)) } }, `${pctLabel(u.r)}%`), h('small', null, c.game(u.g)?.name ?? '')))));
}
// Columns with their numbers on top: [[label, value, title?]]
const Columns = ({ data, last = BLUE, H = 112 }) => { const M = Math.max(1, ...data.map(d => d[1]));
  return h('div', { className: 'cp-years', style: { height: H + 20 } }, data.map(([l, v], i) => h('div', { key: l, className: `${i === data.length - 1 ? 'on' : ''}${v === M ? ' pk' : ''}` },
    h('b', null, num(v)), h('i', { className: 'pv-y', style: { '--i': i, height: Math.max(2, v / M * (H - 42)), background: i === data.length - 1 ? last : undefined } }), h('small', null, data.length > 6 ? `’${String(l).slice(2)}` : l)))); };

const SYS = 'https://static.retroachievements.org/assets/images/system/';
const SYS_ICON = { 'PlayStation': 'ps1', 'PlayStation 2': 'ps2', 'PlayStation Portable': 'psp', 'Nintendo DS': 'ds', 'Nintendo DSi': 'dsi', 'Nintendo 3DS': '3ds', 'Nintendo 64': 'n64', 'Game Boy': 'gb', 'Game Boy Color': 'gbc', 'Game Boy Advance': 'gba',
  'NES/Famicom': 'nes', 'SNES/Super Famicom': 'snes', 'GameCube': 'gc', 'Wii': 'wii', 'Genesis/Mega Drive': 'md', 'Sega CD': 'scd', 'Saturn': 'sat', 'Dreamcast': 'dc', 'Game Gear': 'gg', 'Master System': 'sms', '32X': '32x', 'PC Engine/TurboGrafx-16': 'pce',
  'PC Engine CD/TurboGrafx-CD': 'pccd', 'Standalone': 'exe', 'WASM-4': 'wasm4', 'Arduboy': 'ard', 'PC-9800': '9800', 'PC-8000/8800': '8088', 'WonderSwan': 'ws', 'Pokemon Mini': 'mini', 'Atari Lynx': 'lynx', 'Arcade': 'arc', 'Virtual Boy': 'vb', 'Neo Geo Pocket': 'ngp', 'MSX': 'msx' };
const SYS_NAME = { 'PlayStation Portable': 'PSP', 'NES/Famicom': 'NES', 'SNES/Super Famicom': 'SNES', 'Game Boy Advance': 'GB Advance', 'Game Boy Color': 'GB Color', 'Genesis/Mega Drive': 'Mega Drive', 'PC Engine CD/TurboGrafx-CD': 'PC Engine CD', 'PC Engine/TurboGrafx-16': 'PC Engine' };
const sysIcon = con => SYS_ICON[con] ? `${SYS}${SYS_ICON[con]}.png` : null, sysName = con => SYS_NAME[con] ?? con;
const systems = games => { const m = {}; for (const g of games) { if (!g.e) continue; const s = m[g.con] ??= { con: g.con, games: 0, e: 0, min: 0 }; s.games++; s.e += g.e; s.min += g.min; } return Object.values(m).sort((a, b) => b.e - a.e); };
function Systems({ c, go, wide }) {
  const all = useMemo(() => systems(c.games), [c.games]), M = all[0]?.e ?? 1;
  return h('section', null, h(Head, { t: 'Systems', to: `All ${all.length}`, on: () => go('library', { sys: null }) }),
    h('div', { className: 'cp-sys' }, all.slice(0, wide ? 9 : 6).map((s, i) => h('button', { key: s.con, className: 'cp-card press', onClick: () => go('library', { sys: s.con }) },
      h('span', { className: 'r' }, sysIcon(s.con) && h('img', { src: sysIcon(s.con), alt: '', onError: gone }), h('b', null, num(s.e))),
      h('span', { className: 't' }, sysName(s.con)), h('small', null, `${s.games} game${s.games === 1 ? '' : 's'} · ${Math.round(s.min / 60)}h`),
      h('span', { className: 'cp-bar' }, h('i', { className: 'pv-x', style: { '--i': i, width: `${s.e / M * 100}%`, background: GOLD } }))))));
}
const MostPlayed = ({ c, n }) => { const l = [...c.games].sort((a, b) => b.min - a.min).slice(0, n);
  return h('section', null, h(Head, { t: 'Most played' }), h('div', { className: 'cp-cols', style: { '--n': n } }, l.map(g => h('button', { key: g.id, className: 'cp-most press', onClick: g.open, title: g.name }, h(Cover, { g, bar: false }), h('b', null, `${num(Math.floor(g.min / 60))}h`), h('small', null, g.name))))); };
function ScoreYears({ wide }) {
  const data = useAsync('gs', async () => { const y = {}; for (const u of await history('xbox')) { const k = new Date(u.t).getFullYear(); y[k] = (y[k] ?? 0) + (u.pts ?? 0); } return Object.entries(y); });
  return data && !data.length ? null : h('section', null, h(Head, { t: 'Gamerscore by year', gold: true }), data ? h(Columns, { data, last: '#34556e', H: wide ? 150 : 112 }) : h('div', { className: 'shimmer', style: { height: 132 } }));
}
// Finished games: gold first. Steam's perfect games as wide banners, its beaten ones as covers; RA icons, Xbox posters
function Finished({ c, wide }) {
  const [open, setOpen] = useState(false);
  const { gold, silver } = useMemo(() => { const l = [...c.done].sort((a, b) => toMs(b.at) - toMs(a.at)); return { gold: l.filter(x => x.tier === 'gold'), silver: l.filter(x => x.tier !== 'gold') }; }, [c.done]);
  if (c.doneReady && !c.done.length) return null;
  const steam = c.p === 'steam', cols = steam ? (wide ? 10 : 5) : wide ? (c.p === 'ra' ? 8 : 10) : 4, rows = c.p === 'xbox' && wide ? 1 : 2;
  const cut = (l, n) => open ? l : l.slice(0, n), mix = steam ? silver : [...gold, ...silver], total = c.done.length;
  const g4 = steam ? cut(gold, 4) : [], rest = cut(mix, steam ? cols : cols * rows);
  const it = (x, wd) => { const g = c.game(String(x.key)); return h('button', { key: x.key, className: `cp-done press ${x.tier}${wd ? ' wd' : ''}`, onClick: x.onOpen, title: x.title ?? x.name, 'aria-label': x.title ?? x.name },
    wd || !g ? h('span', { className: `cp-pic ${wd ? 'wd' : ''}` }, h(Pic, { src: x.tile, loading: 'lazy', className: x.pixel ? 'px' : '', onError: gone })) : h(Cover, { g, bar: false })); };
  return h('section', null, h(Head, { t: c.doneTitle, gold: true, pill: c.doneReady ? `${total} game${total === 1 ? '' : 's'}` : null }),
    !c.doneReady ? h('div', { className: 'shimmer', style: { height: 150 } }) : h('div', { key: open, className: 'anim-fade' },
      g4.length > 0 && h('div', { className: 'cp-cols', style: { '--n': wide ? 4 : 2 } }, g4.map(x => it(x, true))),
      rest.length > 0 && h('div', { className: 'cp-cols', style: { '--n': cols, marginTop: g4.length ? 8 : 0 } }, rest.map(x => it(x))),
      (open || g4.length + rest.length < total) && h(More, { open, total, on: () => setOpen(!open) })));
}

function Home({ c, go, wide, swipe }) {
  const G = c.games, g = G?.[0], fresh = useFresh(!!G);
  const stage = !G ? h(NoStage, { big: true }) : !g ? h(NoStage, { big: true, text: 'Nothing played yet' }) : h(Stage, { g, big: true, swipe, kicker: `Last played${g.con ? ` · ${g.con}` : ''}`, pct: g.n ? pctOf(g) : null,
    facts: [[ago(g.last), 'Last played'], c.p !== 'xbox' && g.min > 0 && [hours(g.min), 'Played'], g.n > 0 && [`${g.e} / ${g.n}`, 'Achievements'],
      c.p === 'ra' ? g.pts != null && [num(g.pts), 'Points', GOLD] : c.p === 'xbox' ? g.tg > 0 && [`${num(g.gs)} / ${num(g.tg)}`, 'Gamerscore', GOLD] : g.n > 0 && !g.done && [g.n - g.e, 'Left']] });
  const rec = G?.slice(1, wide ? (c.p === 'ra' ? 11 : 9) : 13);
  return h(Fragment, null, stage, h('div', { className: `cp-body${swipe ? '' : ' anim-in'}` }, h('div', { className: 'cp-strip' }, h(Nums, { c })),
    h('section', null, h(Head, { t: 'Recent games', to: 'Library', on: () => go('library') }), !G ? h('div', { key: 'sk', className: `cp-shelf${c.p === 'ra' ? ' sq' : ''}` }, Array.from({ length: 4 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { aspectRatio: c.p === 'ra' ? 1 : 2 / 3 } })))
      : h('div', { key: 'in', className: `cp-shelf${c.p === 'ra' ? ' sq' : ''}${fresh ? ' stagger' : ''}` }, rec.map(x => h(Tile, { key: x.id, g: x, line: shelfLine(x) })))),
    G && h('div', { className: `cp-two${fresh ? ' anim-fade' : ''}` },
      c.p === 'xbox' ? h(Rarest, { c, n: wide ? 6 : 5 }) : h('div', null, h(Latest, { c, go }), c.p === 'ra' && wide && h(Finished, { c, wide })),
      c.p === 'ra' ? h(Systems, { c, go, wide }) : c.p === 'steam' ? h(MostPlayed, { c, n: wide ? 6 : 5 }) : h(ScoreYears, { wide })),
    G && !(c.p === 'ra' && wide) && h(Finished, { c, wide })));
}

// ── Library ─────────────────────────────────────────────────────────────────
const nearly = g => !g.done && g.e > 0 && pctOf(g) >= NEARLY, stale = g => !g.last || Date.now() - g.last > STALE_MS;
const VIEWS = { all: () => true, nearly, active: g => !g.done && g.e > 0 && !nearly(g) && !stale(g), beaten: g => g.beaten && !g.done, done: g => g.done, dropped: g => !g.done && g.e > 0 && !nearly(g) && stale(g), started: g => g.e > 0, untouched: g => !g.e && g.n > 0 };
const LIB_SORT = { last: ['Last played', (a, b) => b.last - a.last], played: ['Most played', (a, b) => b.min - a.min], pct: ['Most progress', (a, b) => pctOf(b) - pctOf(a) || b.last - a.last], name: ['Name', byName], score: ['Gamerscore', (a, b) => b.gs - a.gs] };
const VKEY = 'gh:pvLib';
// The game closest to done: played in the last half year first, then the highest share
const closest = G => { const near = G.filter(g => !g.done && g.e > 0 && g.n > 4), half = Date.now() - 183 * 864e5, pick = l => l.sort((a, b) => pctOf(b) - pctOf(a) || b.last - a.last)[0];
  const top = near.filter(g => pctOf(g) >= 50); return pick(top.filter(g => g.last > half)) ?? pick(top) ?? pick(near) ?? G[0]; };

function Library({ c, sys, setSys, swipe }) {
  const ra = c.p === 'ra', G = c.games;
  const [view, setView] = useState('all'), [q, setQ] = useState(''), [sort, setSort] = useState(ra ? 'system' : 'last');
  const [list, setListOn] = useState(() => { try { return localStorage.getItem(VKEY) === 'list'; } catch { return false; } });
  const setList = v => { setListOn(v); try { localStorage.setItem(VKEY, v ? 'list' : 'tiles'); } catch { /* private mode */ } };
  const SIZE = 48, [limit, more] = useBatch(`${view}-${q}-${sort}-${list}-${sys}`, SIZE);
  const star = useMemo(() => G && closest(G), [G]);
  if (!G) return h(Fragment, null, h(NoStage), h('div', { className: 'cp-body lib' }, h(SkGrid, { c, n: 9 })));
  if (!star) return h(NoStage, { text: 'Nothing played yet' });
  const pool = G.filter(g => (!sys || g.con === sys) && (!q || fold(`${g.name} ${g.sub ?? ''}`).includes(fold(q))));
  const chips = c.p === 'xbox' ? [['all', 'All'], ['nearly', 'Nearly there'], ['done', c.doneWord], ['beaten', 'Beaten'], ['started', 'Started'], ['untouched', 'Not started']]
    : [['all', 'All'], ['nearly', 'Nearly there'], ['active', 'In progress'], ['beaten', 'Beaten'], ['done', c.doneWord], ['dropped', 'Abandoned']];
  const cut = pool.filter(VIEWS[view]), grouped = sort === 'system' && !sys;
  const sorted = view === 'nearly' && (sort === 'last' || sort === 'system') ? cut.sort((a, b) => (a.n - a.e) - (b.n - b.e)) : cut.sort((LIB_SORT[sort] ?? LIB_SORT.last)[1]);
  const order = grouped ? systems(cut).map(s => s.con).concat([...new Set(cut.filter(g => !g.e).map(g => g.con))]).filter((x, i, a) => a.indexOf(x) === i) : null;
  const flat = grouped ? order.flatMap(con => sorted.filter(g => g.con === con)) : sorted, shown = flat.slice(0, limit);
  const line = g => ra ? `${g.e} / ${g.n}` : shelfLine(g);
  const cells = (l, from = 0) => list ? h('div', { className: 'glist' }, l.map(g => h(Fragment, { key: g.id }, c.row(g))))
    : h('div', { className: `cp-grid${ra ? ' sq' : ''}` }, l.map((g, i) => h(Tile, { key: g.id, g, line: line(g), cls: batchCls(from + i, SIZE) })));
  let at = 0;
  const sorts = [...(ra ? [['system', 'By system']] : []), ['last', LIB_SORT.last[0]], ...(c.p !== 'xbox' ? [['played', LIB_SORT.played[0]]] : [['score', LIB_SORT.score[0]]]), ['pct', LIB_SORT.pct[0]], ['name', 'Name']];
  return h(Fragment, null,
    h(Stage, { g: star, swipe, kicker: 'Closest to done', pct: pctOf(star), facts: [[num(star.n - star.e), 'Left'], [`${star.e} / ${star.n}`, 'Achievements'],
      c.p === 'xbox' ? star.tg > 0 && [`${num(star.gs)} / ${num(star.tg)}`, 'Gamerscore', GOLD] : star.min > 0 && [hours(star.min), 'Played']] }),
    h('div', { className: `cp-body lib${swipe ? '' : ' anim-in'}` },
      h('div', { className: 'frow', role: 'group', 'aria-label': 'Show' },
        sys && h('button', { className: 'fchip on', onClick: () => setSys(null), title: 'All systems' }, sysIcon(sys) && h('img', { src: sysIcon(sys), alt: '', className: 'cp-sys-i' }), sysName(sys), h(Icon, { n: 'x', s: 12 })), sys && h('span', { className: 'fsep' }),
        chips.map(([id, l]) => { const n = pool.filter(VIEWS[id]).length; return (n > 0 || id === 'all' || view === id) && h('button', { key: id, className: `fchip${view === id ? ' on' : ''}`, 'aria-pressed': view === id, onClick: () => setView(id) }, l, h('span', { className: 'n' }, num(n))); })),
      h(Find, { q, set: setQ, ph: 'Search games', sort, setSort, sorts }, h('div', { className: 'vtoggle', role: 'group', 'aria-label': 'View' },
        h('button', { className: list ? '' : 'on', 'aria-pressed': !list, title: 'Tiles', onClick: () => setList(false) }, h(Icon, { n: 'grid', s: 13 })), h('button', { className: list ? 'on' : '', 'aria-pressed': list, title: 'List', onClick: () => setList(true) }, h(Icon, { n: 'list' })))),
      h('div', { key: `${view}-${sort}-${list}-${sys}`, className: 'anim-fade' },
        !flat.length ? h(Empty, null, q ? 'No game matches' : 'No games here')
          : grouped ? order.map(con => { const all = flat.filter(g => g.con === con), l = shown.filter(g => g.con === con), s = systems(all)[0]; if (!l.length) return null; const from = at; at += l.length;
            return h('section', { key: con }, h('div', { className: 'cp-con' }, sysIcon(con) && h('img', { src: sysIcon(con), alt: '', onError: gone }), h('b', null, con),
              h('span', null, [`${all.length} game${all.length === 1 ? '' : 's'}`, s && `${num(s.e)} unlock${s.e === 1 ? '' : 's'}`, s && s.min >= 60 && `${Math.round(s.min / 60)}h`].filter(Boolean).join(' · '))), cells(l, from)); })
          : cells(shown),
        h(BatchMeter, { shown: shown.length, total: flat.length, onMore: more }))));
}

// ── Backlog (Steam, RA) ─────────────────────────────────────────────────────
// The owner's queue (`c.backlog`): its first game on the stage, the rest lined up under it, then what the queue is picked from:
// the games never played on Steam, the want-to-play list on RA. RA's games come from many systems, so each row names its own
const hrs = x => x ? `~${num(x)}h` : '';
const SYS_TAG = { 'PlayStation': 'PS1', 'PlayStation 2': 'PS2', 'Nintendo DS': 'DS', 'Nintendo DSi': 'DSi', 'Nintendo 3DS': '3DS', 'Nintendo 64': 'N64', 'Game Boy Advance': 'GBA', 'Game Boy Color': 'GBC' };
// How big a game's piece is: a floor so a short one can still be read, then by its hours (none typed in: as if 10)
const weight = x => 100 + Math.min(x.hours ?? 10, 120) * 3.4;
// Desktop: the queue cut into rows as even as its order allows (least squares), each stretched to the full width → [[from, to, weight]]
function evenRows(W, full = 1136) {
  const sum = (a, b) => W.slice(a, b).reduce((x, y) => x + y, 0), n = Math.min(W.length, Math.ceil(sum(0) / full)), avg = sum(0) / n, memo = {};
  const best = (s, r) => memo[`${s}-${r}`] ??= (() => { if (r === 1) return [(sum(s) - avg) ** 2, [W.length]]; let b = [Infinity];
    for (let e = s + 1; e <= W.length - r + 1; e++) { const [cost, ends] = best(e, r - 1), t = (sum(s, e) - avg) ** 2 + cost; if (t < b[0]) b = [t, [e, ...ends]]; } return b; })();
  return best(0, n)[1].map((e, r, all) => { const s = all[r - 1] ?? 0; return [s, e, sum(s, e) / avg]; });
}
// One game of the queue on its art. A long one (20h+) has room for its logo; the name waits until that's settled
function Piece({ x, n, style, late }) {
  const long = x.hours >= 20, ra = !!x.con, logo = useLogo(`${x.p}:${x.id}`, long && !!(x.logo || x.logos?.length), true, x), on = x.min > 0;
  return h('button', { className: `cp-q press wide${long ? ' lg' : ''}${late ? ' anim-fade' : ''}`, style, onClick: x.open, title: x.name }, h(StripArt, { g: x }), h('span', { className: 'sh' }), h('i', null, n),
    h('span', { className: 'm' }, logo === undefined ? null : logo ? h('img', { className: 'lg anim-fade', src: logo.src, alt: x.name }) : h('b', null, x.name),
      h('small', null, ra && on && h('em', null, `${hours(x.min)} in`), ra && on && x.note && ' · ', x.note || (on ? null : 'Not started'))),
    h('span', { className: 'v' }, x.hours > 0 && h('b', null, num(x.hours), h('u', null, 'h')),
      ra ? h('small', null, sysIcon(x.con) && h('img', { src: sysIcon(x.con), alt: '', onError: gone }), SYS_TAG[x.con] ?? sysName(x.con)) : on && h('small', { className: 'on' }, `${hours(x.min)} in`)));
}
// The rest of the queue, a longer game on a bigger piece: taller on a phone, more of the row on desktop. There a row that had to
// stretch more is lower by as much, so the pieces compare by area and the block still ends straight on both sides
function Lined({ Q, wide }) {
  const FOLD = 6, ROWS = 2, [open, setOpen] = useState(false), box = useRef(null), rest = Q.slice(1), W = rest.map(weight), rows = useMemo(() => wide && W.length ? evenRows(W) : [], [Q, wide]);
  const total = rest.reduce((n, x) => n + (x.hours ?? 0), 0), piece = (x, i, style, late) => h(Piece, { key: x.id, x, n: i + 2, style, late });
  const flip = () => { setOpen(!open); if (open && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView({ block: 'start' }); };
  return rest.length > 0 && h('section', { ref: box, className: 'cp-lined' }, h(Head, { t: 'Lined up', pill: total > 0 && `~${num(total)}h ahead` }),
    wide ? h('div', { className: 'cp-qs' }, (open ? rows : rows.slice(0, ROWS)).map(([s, e, r], k) => h('div', { key: s, className: `cp-qr${k >= ROWS ? ' anim-fade' : ''}`, style: { height: Math.round(178 * r) } }, rest.slice(s, e).map((x, i) => piece(x, s + i, { flex: `${W[s + i]} 1 0` })))))
      : h('div', { className: 'cp-qs' }, (open ? rest : rest.slice(0, FOLD)).map((x, i) => piece(x, i, { height: Math.round(50 + Math.min(x.hours ?? 10, 60) * 1.75) }, i >= FOLD))),
    (wide ? rows.length > ROWS : rest.length > FOLD) && h(More, { open, total: Q.length, on: flip }));
}
function Backlog({ c, swipe, wide }) {
  const B = c.backlog, W = c.watch, ra = c.p === 'ra';
  // RA with nothing queued: today's pick, an unstarted game with a set, the same all day; games with picked key art first, they fill the stage
  const pick = useMemo(() => { const l = (W ?? []).filter(g => g.n > 0 && !g.e), art = l.filter(g => g.hero), from = art.length > 6 ? art : l; if (!from.length) return null;
    let x = 7; for (const ch of todayKey()) x = (x * 31 + ch.charCodeAt(0)) >>> 0; return [...from].sort((a, b) => a.id - b.id)[x % from.length]; }, [W]);
  if (!B || (ra && !W)) return h(Fragment, null, h(NoStage), h('div', { className: 'cp-body' }, h(Head, { t: 'Lined up' }), Array.from({ length: wide ? 2 : 6 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: wide ? 178 : i % 2 ? 110 : 66, marginBottom: 6 } }))));
  const Q = B.queue, top = Q[0], total = Q.reduce((n, x) => n + (x.hours ?? 0), 0), on = top?.min > 0;
  return h(Fragment, null, top ? h(Stage, { g: top, swipe, kicker: 'Play next', pct: top.e ? pctOf(top) : null, extra: top.note && h('span', { className: 'cp-note' }, top.note),
    facts: [top.hours && [hrs(top.hours), 'To finish'], top.con && [sysName(top.con), 'System'], on ? [hours(top.min), 'Played'] : !top.con && ['Not started', 'Progress'], [num(Q.length), 'In the backlog'], total > 0 && !top.con && [hrs(total), 'In total']] })
    : B.playing ? h(NoStage, { text: 'You’re playing everything on the list' })
    : pick ? h(Stage, { g: pick, swipe, kicker: 'Today’s pick', facts: [[sysName(pick.con), 'System'], [num(pick.n), 'Achievements'], pick.tp > 0 && [num(pick.tp), 'Points', GOLD]] })
    : h(NoStage, { text: 'Nothing lined up yet' }),
  h('div', { className: `cp-body${swipe ? '' : ' anim-in'}` }, h(Lined, { Q, wide }), ra ? h(WantToPlay, { W }) : h(Unplayed, { B })));
}
function Unplayed({ B }) {
  const SIZE = 30, [q, setQ] = useState(''), [ach, setAch] = useState(false), [limit, more] = useBatch(`${q}-${ach}`, SIZE);
  const pool = B.unplayed.filter(g => (!ach || g.stats) && (!q || fold(g.name).includes(fold(q.trim()))));
  return B.unplayed.length > 0 && h('section', null, h(Head, { t: 'Never played', pill: `${num(B.unplayed.length)}${B.owned ? ` of ${num(B.owned)}` : ''}` }),
    h(Find, { q, set: setQ, ph: `Search ${num(B.unplayed.length)} games` }, h('button', { className: `fchip${ach ? ' on' : ''}`, 'aria-pressed': ach, onClick: () => setAch(!ach), title: 'Only games with achievements' }, h(Icon, { n: ach ? 'check' : 'plus', s: 12 }), 'Achievements')),
    h('div', { key: String(ach), className: 'cp-never anim-fade' }, !pool.length && h(Empty, null, 'No game matches'), pool.slice(0, limit).map((g, i) => h('button', { key: g.id, className: `cp-tile press ${batchCls(i, SIZE)}`, onClick: g.open }, h('span', { className: 'cp-pic wd' }, h(Pic, { src: g.banner, loading: 'lazy', onError: g.onBad ?? gone })), h('b', null, g.name))),
      h(BatchMeter, { shown: Math.min(limit, pool.length), total: pool.length, onMore: more })));
}
function WantToPlay({ W }) {
  const SIZE = 48, [con, setCon] = useState('all'), [q, setQ] = useState(''), [sort, setSort] = useState('name'), [limit, more] = useBatch(`${con}-${q}-${sort}`, SIZE);
  if (!W.length) return null;
  const cons = {}; for (const g of W) cons[g.con] = (cons[g.con] ?? 0) + 1;
  const cmp = { name: byName, few: (a, b) => (a.n || 1e9) - (b.n || 1e9) || byName(a, b), pts: (a, b) => (b.tp ?? 0) - (a.tp ?? 0) || byName(a, b), started: (a, b) => (b.e > 0) - (a.e > 0) || pctOf(b) - pctOf(a) || byName(a, b) }[sort];
  const list = W.filter(g => (con === 'all' || g.con === con) && (!q || fold(`${g.name} ${g.sub ?? ''}`).includes(fold(q)))).sort(cmp);
  return h('section', { className: 'cp-want' }, h(Head, { t: 'Want to play' }),
    h(Chips, { label: 'System', on: con, pick: setCon, items: [['all', 'All', W.length], ...Object.entries(cons).sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, sysName(k), n, sysIcon(k)])] }),
    h(Find, { q, set: setQ, ph: `Search ${num(W.length)} games`, sort, setSort, sorts: [['name', 'Name'], ['started', 'Started first'], ['few', 'Fewest to earn'], ['pts', 'Most points']] }),
    h('div', { key: `${con}-${sort}`, className: 'cp-grid sq anim-fade' }, !list.length && h(Empty, null, 'No game matches'),
      list.slice(0, limit).map((g, i) => h(Tile, { key: g.id, g, cls: `${batchCls(i, SIZE)}${g.n ? '' : ' none'}`, line: g.e ? `${g.e} / ${g.n}` : g.n ? `${num(g.n)} to earn` : 'No set' })),
      h(BatchMeter, { shown: Math.min(limit, list.length), total: list.length, onMore: more })));
}

// ── Series ──────────────────────────────────────────────────────────────────
// `c.series`: the page's own series cards; `face(card)` = the game that stands for one: its latest played with key art, else any with it
const seriesRow = (c, s) => { const G = s.games.map(x => c.seriesGame(x)), by = [...G].sort((a, b) => (b.e > 0) - (a.e > 0) || b.last - a.last);
  return { s, id: s.series.id, name: s.series.name, G: by, face: by.find(g => g.e > 0 && g.hero) ?? by.find(g => g.hero) ?? by[0], started: G.filter(g => g.e > 0).length, done: s.mastered ?? s.perfect ?? 0, beat: s.beatenCount, e: s.achEarned, n: s.achTotal, pct: s.pct, last: s.lastMs, subs: s.subs }; };
const Strip = ({ r, on }) => h(SeriesStrip, { name: r.name, faces: [...r.G.filter(g => g.e > 0 && g.hero), ...r.G.filter(g => !g.e && g.hero)], back: r.face, line: `${r.started} of ${r.G.length} started`, done: r.done, beat: r.beat, pct: r.pct, on });

function Series({ c, swipe }) {
  const [view, setView] = useState('all'), [q, setQ] = useState(''), [sort, setSort] = useState('last');
  const rows = useMemo(() => c.series?.map(s => seriesRow(c, s)), [c.series, c.games]);
  if (!rows) return h(Fragment, null, h(NoStage), h('div', { className: 'cp-body lib' }, Array.from({ length: 6 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: 88, marginBottom: 8 } }))));
  if (!rows.length) return h(NoStage, { text: 'No series yet' });
  const isOn = r => r.e > 0, cmp = { last: (a, b) => b.last - a.last || byName(a, b), pct: (a, b) => b.pct - a.pct || byName(a, b), games: (a, b) => b.G.length - a.G.length || byName(a, b), name: byName }[sort];
  const top = [...rows].sort((a, b) => isOn(b) - isOn(a) || b.last - a.last)[0], f = fold(q), hit = r => !f || fold(r.name).includes(f) || subsMatch(r.subs, f, fold) || r.G.some(g => fold(g.full ?? g.name).includes(f));
  const all = rows.filter(hit).sort(cmp), plain = !f && view === 'all' && sort === 'last';
  const on = view === 'untouched' ? [] : all.filter(r => isOn(r) && !(plain && r === top)), off = view === 'started' ? [] : all.filter(r => !isOn(r) && !(plain && r === top));
  const strip = r => { const card = h(Strip, { key: r.id, r, on: () => c.openSeries(r.s) }); return r.subs ? h(SubFold, { key: r.id, subs: r.subs, names: true, onOpen: i => c.openSeries({ ...r.s, __sub: i }) }, card) : card; };
  return h(Fragment, null,
    h(Stage, { g: top.face, swipe, open: () => c.openSeries(top.s), kicker: isOn(top) ? 'Last played series' : 'Series', title: h('span', { className: 'cp-t' }, top.name), pct: top.pct,
      extra: h('span', { className: `cp-cv${c.p === 'ra' ? ' sq' : ''}` }, top.G.slice(0, 9).map(g => h('span', { key: g.id, className: g.done ? 'done' : g.beaten ? 'beat' : g.e > 0 ? 'on' : '' }, h(Cover, { g, bar: false })))),
      facts: [[`${top.started} / ${top.G.length}`, 'Games started'], [`${num(top.e)} / ${num(top.n)}`, 'Achievements'], [pctText(top.pct), 'Done']] }),
    h('div', { className: `cp-body lib${swipe ? '' : ' anim-in'}` },
      h(Chips, { on: view, pick: setView, items: [['all', 'All', rows.length], ['started', 'Started', rows.filter(isOn).length], ['untouched', 'Not started', rows.filter(r => !isOn(r)).length]] }),
      h(Find, { q, set: setQ, ph: 'Search series or games', sort, setSort, sorts: [['last', 'Last played'], ['pct', 'Most progress'], ['games', 'Most games'], ['name', 'Name']] }),
      h('div', { key: `${view}-${sort}`, className: 'anim-fade' },
        !on.length && !off.length && h(Empty, null, 'No series match'),
        on.length > 0 && h('div', { className: 'cp-strips' }, on.map(strip)),
        off.length > 0 && h('section', null, view === 'all' && h(Head, { t: 'Not started', pill: `${off.length} series` }), h('div', { className: 'cp-off' }, off.map(r => h('button', { key: r.id, className: 'cp-card press', onClick: () => c.openSeries(r.s), title: r.name },
          h(Pic, { src: c.p === 'steam' ? r.face.banner : r.face.icon, loading: 'lazy', className: c.p === 'steam' ? 'wd' : c.p === 'ra' ? 'px' : '', onError: gone }), h('span', null, h('b', null, r.name), h('small', null, `${r.G.length} games`)))))))));
}

// ── Activity ────────────────────────────────────────────────────────────────
// The activity log (activity-log.js) with the last 30 days and the past year over it (beside it on desktop); Xbox: every unlock,
// by year. A tap on a bar or a square of the year shows that day only
function Activity({ c, swipe, wide }) {
  const log = useAsync(c.p, () => loadLog(c.p)), fresh = useFresh(!!(log && c.games)), picked = useRef(false), xb = c.p === 'xbox', [day, setDay] = useState(null);
  const top = log?.un[0], badge = useAsync(top ? `${top.g}-${top.a}` : null, () => withBadges(c, [top]))?.[0] ?? top;
  const days = useMemo(() => { if (!log) return null; const done = new Map(); for (const x of c.done) { const k = `${c.p}:${x.key}`, at = done.get(k) ?? {}, d = dayKey(x.at); if (x.tier === 'gold' || !at[d]) at[d] = x.tier === 'gold' ? [c.doneWord, 'gold'] : ['Beaten', 'silver']; done.set(k, at); }
    return buildDays({ ...log, done }); }, [log, c.done]);
  const heat = useMemo(() => { const from = addDays(todayKey(), -364); return days && heatOf(days.filter(d => d.day >= from)); }, [days]);
  if (!days || !c.games) return h(Fragment, null, h(NoStage), h('div', { key: 'sk', className: 'cp-body cp-act' }, h('div', { className: 'side' }, h('div', { className: 'shimmer', style: { height: 108, margin: '20px 0' } })), h('div', { className: 'main', style: { paddingTop: 20 } }, h(LogSkeleton))));
  // The first days arrive one after another; once a day was picked the list only fades
  if (day) picked.current = true; const arrive = fresh && !picked.current;
  const game = (p, id) => { const g = c.game(id), n = log.names[id]; return { ...(g ?? { p, id, name: n?.name ?? 'Unknown game', icon: n?.icon?.startsWith('/') ? `https://media.retroachievements.org${n.icon}` : n?.icon }), open: () => c.open(id) }; };
  const g = top && game(c.p, top.g), H = Object.values(heat), sum = k => H.reduce((n, x) => n + x[k], 0), d30 = Object.keys(heat).filter(k => k > addDays(todayKey(), -30)), n30 = d30.reduce((n, k) => n + heat[k].count, 0);
  const yrs = {}; if (xb) for (const u of log.un) { const y = new Date(u.t).getFullYear(); yrs[y] = (yrs[y] ?? 0) + 1; }
  const fmt = (n, bare) => bare ? num(n) : `${num(n)} unlock${n === 1 ? '' : 's'}`, pick = { sel: day, onSel: setDay }, last = c.p === 'ra' ? [num(sum('points')), 'Points', GOLD] : [num(H.length), 'Active days', '#fff'];
  const year = H.length > 0 && h(PastYear, { heat, side: wide, fmt, ...pick, line: [[num(sum('count')), 'unlocks'], c.p === 'ra' ? [last[0], 'points', GOLD] : [last[0], 'active days']], nums: [[num(sum('count')), 'Unlocks', BLUE], last] });
  return h(Fragment, null,
    g ? h(Stage, { g, swipe, kicker: 'Latest unlock', title: h('span', { className: 'cp-ul' }, badge?.icon ? h(Pic, { src: badge.icon, className: c.p === 'ra' ? 'px' : '' }) : h('i'), h('span', null, h('span', { className: 'cp-t' }, top.name), h('small', null, g.name))),
      facts: [[ago(top.t), 'Unlocked'], c.p === 'ra' ? [`${top.pts} pt`, 'Worth', GOLD] : top.r != null && [`${pctLabel(top.r)}%`, 'Of players', tierText(tierOf(top.r))], xb ? [num(log.un.length), `Since ${new Date(log.un.at(-1).t).getFullYear()}`] : [num(n30), 'Last 30 days']] }) : h(NoStage, { text: 'No unlocks in the last year' }),
    h('div', { key: 'in', className: `cp-body cp-act${swipe ? '' : ' anim-in'}` },
      h('div', { className: 'side' }, xb ? h('section', null, h(Head, { t: 'Unlocks by year' }), h(Columns, { data: Object.entries(yrs), last: '#34556e' })) : h('section', null, h(Head, { t: 'Last 30 days', pill: `${d30.length} day${d30.length === 1 ? '' : 's'} with unlocks` }), h(Month30, { heat, fmt, ...pick })),
        wide && year && h(Head, { t: 'Past year' }), year, wide && h(Rarest, { c, n: 5 })),
      h('div', { className: 'main' }, h('h2', { className: 'cp-h' }, xb ? 'Unlocks' : 'Day by day', h(DayChip, { day, on: () => setDay(null) })),
        h('div', { key: day, className: arrive ? '' : 'anim-fade' }, h(ActivityLog, { arrive, days, mode: 'all', game, wide, day, id: c.p, badges: l => withBadges(c, l) })))));
}

// ── The page ────────────────────────────────────────────────────────────────
const TABS = { overview: ['Home', Home], library: ['Library', Library], backlog: ['Backlog', Backlog], series: ['Series', Series], activity: ['Activity', Activity] };
// The tabs of a console, in order (the page's swipe follows it)
// Whether there are series is known only once the games are in: until then the tab shows if the last visit had it (or was none),
// so the bar doesn't change under a finger. `known`: hasSeries is the answer
const seen = {};
const seriesTab = (p, has, known) => {
  const k = `sp:hasSeries:${p}`;
  try { if (known) { const v = has ? '1' : '0'; if (seen[p] !== v) localStorage.setItem(k, seen[p] = v); } else return has || localStorage.getItem(k) !== '0'; } catch { /* storage blocked */ }
  return has;
};
export const pvTabs = (p, has, known) => { const hasSeries = seriesTab(p, has, known); return tabsOf(p, hasSeries); };
const tabsOf = (p, hasSeries) => ['overview', 'library', ...(p === 'xbox' ? [] : ['backlog']), ...(hasSeries ? ['series'] : []), 'activity'];
export const pvPeeks = { overview: ['stage', 'tiles'], library: ['stage', 'chips', 'fbar', 'tiles'], backlog: ['stage', 'list'], series: ['stage', 'chips', 'fbar', 'list'], activity: ['stage', 'log'] };

// c: { p, name, url, avatar, logo, status, dot?: { color, label }, nums: [{ id, v, l, c, fmt?, text? }],
//      games: [game] newest played first (null while loading), game(id), open(id), row(game) (the page's own list row),
//      series: the page's series cards (null while loading), seriesGame(x), openSeries(card),
//      done: the Completions panel's items, doneReady, doneTitle, doneWord, img?(url, width),
//      backlog?: { queue: [game + note, hours], playing, unplayed?, owned? } (Steam, RA), watch?: [game] (RA's want-to-play list),
//      tab, tabs, onTab, swipe (the tab arrived by a swipe), barRef, bodyRef }
// game: { p, id, name, full?, sub?, tags?, con?, icon, cover?, ext?, banner?, hero?, strip?, focus?, shot?, logos?, e, n, min, last (ms), done, beaten, pts?, tp?, gs?, tg?, open }
export function ConsolePreview({ c }) {
  const wide = useWide(), headRef = useRef(null), stuck = useStuck(headRef), [sys, setSys] = useState(null);
  const go = (tab, o) => { if (o) setSys(o.sys); c.onTab(tab); };
  const View = (TABS[c.tab] ?? TABS.overview)[1];
  return h('div', { className: 'cp', style: { '--pc': COLOR[c.p] } },
    h('header', { ref: headRef, className: 'cp-head' },
      h('a', { className: 'cp-av', href: c.url, target: '_blank', rel: 'noreferrer', 'aria-label': `${c.name}’s profile` }, h('img', { src: c.avatar, alt: '' }), c.dot && h('i', { title: c.dot.label, style: { background: c.dot.color } })),
      h('div', { className: 'cp-id' }, h('h1', null, h('span', null, c.name), h('img', { src: c.logo, alt: '' })), h('p', null, c.status)),
      wide && h(Nums, { c })),
    h('div', { className: 'ptabs-anchor' }),
    h('div', { className: `cp-tabs${stuck ? ' stuck' : ''}` }, h(TabBar, { barRef: c.barRef, active: c.tab, onChange: c.onTab, tabs: c.tabs.map(id => ({ id, label: TABS[id][0], color: COLOR[c.p] })) })),
    h('div', { className: 'cp-clip' }, h('div', { ref: c.bodyRef, className: 'cp-content' }, h('div', { key: c.tab }, h(View, { c, go, wide, swipe: c.swipe, sys, setSys })))));
}

// While the page's profile file loads: the head, the tab bar's line and the stage at their real sizes
export const PreviewSkeleton = ({ p }) => h('div', { className: 'min-h-screen bg-[#171a21] flex flex-col' }, h('div', { className: 'page-topbar', style: { height: 27, background: '#131a22' } }),
  h('div', { className: 'cp', style: { '--pc': COLOR[p] } }, h('header', { className: 'cp-head' }, h('span', { className: 'cp-av shimmer' }), h('div', { className: 'cp-id' }, h('div', { className: 'shimmer', style: { width: 120, height: 14, marginBottom: 7 } }), h('div', { className: 'shimmer', style: { width: 170, height: 10 } }))),
    h('div', { className: 'cp-tabs' }, h('div', { className: 'ptabs', style: { height: 'calc(var(--tb) + 1px)' } })), h('div', { className: 'cp-content' }, h(NoStage, { big: true }), h('div', { className: 'cp-body' }, h('div', { className: 'shimmer cp-strip', style: { height: 64 } })))));
