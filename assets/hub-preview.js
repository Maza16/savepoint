// The hub's preview build ("game first"; ES module, no JSX; pieces in preview-kit.js, the log in activity-log.js, styles .hp-* in
// preview.css). index.html keeps the current hub in plain JS: with the Preview switch on it hides that one, loads this file and
// calls mountHub(box, { off }), so a phone downloads only the design it shows. Every section reads its own files, shows a
// skeleton until they're in and goes when it has nothing or is switched off in the admin (data/hub/config.json).
import { createElement as h, Fragment, useState, useMemo, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Roll } from './roll.js';
import { loadPlaying, backlogPlaying } from './playing.js';
import { fmtMin } from './sheet-extras.js';
import { steamArtReady } from './steam-art.js';
import { toMs, dayKey, todayKey, addDays, keyToDate, splitByDay } from './time.js';
import { ROOT, COLOR, BLUE, GOLD, SILVER, LOG_FIRST_YEAR, Icon, num, hours, ago, useWide, pctText, gone, getJson, useAsync, artOf, Pic, Tags, Head, Stage, NoStage, PreviewButton, Rail, WidePic, SeriesStrip, StripArt, seriesGame, gameOf, pvGame, openOut, xboxImg, chunk, newest, loadDone } from './preview-kit.js';
import { buildDays, ActivityLog, LogSkeleton } from './activity-log.js';

const SIZE = [586, 500], PART = .76, PS = ['ra', 'steam', 'xbox'], CFG = { ra: 'retroachievements', steam: 'steam', xbox: 'xbox' };
const ico = p => `${ROOT}assets/icon-${p}.png`, Plat = ({ p }) => h('img', { src: ico(p), alt: '' });
const s = (n, w) => `${num(n)} ${w}${n === 1 ? '' : 's'}`, dm = { day: 'numeric', month: 'short' };
const dayAgo = ms => { const d = Math.round((keyToDate(todayKey()) - keyToDate(dayKey(ms))) / 864e5); return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`; };
const prof = p => getJson(`data/${p}/profile.json`), fetchJson = u => getJson(u.replace(/^\.\//, ''));
const tap = g => { g.open = () => openOut(g); return g; };
const game = async (p, id, hint) => tap(await pvGame(p, String(id), hint));
const recall = k => { try { return localStorage.getItem(k); } catch { return null; } }, keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };
const Sk = ({ h: H, n = 1 }) => Array.from({ length: n }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: H, borderRadius: 3, marginTop: i ? 8 : 0 } }));

// ── Data ────────────────────────────────────────────────────────────────────
// Totals over the platforms, each platform's three numbers, and the finished games (completed first, then beaten, each once)
const loadTotals = async () => {
  const [ra, st, xb, sb, xbt] = await Promise.all([...PS.map(prof), getJson('data/steam/beaten.json'), getJson('data/xbox/beaten.json')]);
  const res = ra?.gameAwardsAndProgress?.results ?? [], aw = ra?.pageAwards?.visibleUserAwards ?? [], S = st?.stats ?? {}, X = xb?.stats ?? {};
  const all = [...aw.filter(a => a.awardType === 'Mastery/Completion').map(a => ['ra', a.awardData, a.awardedAt, 1, a.title]), ...aw.filter(a => a.awardType === 'Game Beaten' && a.awardDataExtra === 1).map(a => ['ra', a.awardData, a.awardedAt, 0, a.title]),
    ...(st?.perfectGames ?? []).map(g => ['steam', g.appId, g.completedAt, 1, g.gameName]), ...(xb?.perfectGames ?? []).map(g => ['xbox', g.titleId, g.completedAt, 1, g.gameName]),
    ...(sb?.games ?? []).map(g => ['steam', g.appId, g.beatenAt, 0, g.gameName]), ...(xbt?.games ?? []).map(g => ['xbox', g.titleId, g.beatenAt, 0, g.gameName])];
  const full = new Set(all.filter(x => x[3]).map(x => `${x[0]}:${x[1]}`)), done = all.filter(x => x[3] || x[0] === 'ra' || !full.has(`${x[0]}:${x[1]}`));
  const mastered = res.filter(g => g.highestAwardKind === 'mastered').length, raUn = res.reduce((n, g) => n + (g.numAwarded ?? 0), 0), xBeat = done.filter(x => x[0] === 'xbox' && !x[3]).length;
  // Finished covers: a game once, by its latest date
  const once = new Map(); for (const x of done) { const k = `${x[0]}:${x[1]}`, t = toMs(x[2]), o = once.get(k); if (!o || t > o.t) once.set(k, { p: x[0], id: String(x[1]), t, gold: !!x[3] || !!o?.gold, name: x[4] }); }
  return { ok: !!(ra || st || xb), hours: Math.round((res.reduce((n, g) => n + (g.playtime ?? 0), 0) + (S.totalPlaytimeMin ?? 0)) / 60), unlocks: raUn + (S.unlockedAchievements ?? 0) + (X.unlockedAchievements ?? 0), completed: mastered + (S.perfectCount ?? 0) + (X.perfectCount ?? 0), beaten: done.filter(x => !x[3]).length,
    changed: Math.max(0, ...[ra, st, xb].map(d => Date.parse(d?.metadata?.extractionTimestamp) || 0)), finished: [...once.values()].sort((a, b) => b.t - a.t), count: done.length,
    plats: { ra: ra && [[ra.coreProfile?.totalPoints ?? 0, 'Points', GOLD], [mastered, 'Mastered', GOLD], [raUn, 'Unlocks', BLUE]], steam: st && [[(S.totalPlaytimeMin ?? 0) / 60, 'Hours', BLUE], [S.perfectCount ?? 0, 'Perfect', GOLD], [S.unlockedAchievements ?? 0, 'Unlocks', BLUE]],
      xbox: xb && [[X.gamerscore ?? 0, 'Gamerscore', GOLD], X.perfectCount || !xBeat ? [X.perfectCount ?? 0, 'Completed', GOLD] : [xBeat, 'Beaten', SILVER], [X.unlockedAchievements ?? 0, 'Unlocks', BLUE]] } };
};
// The games in rotation, as games of the kit; nothing playing: the one played last on any platform
const loadRotation = async () => {
  const { groups } = await loadPlaying(fetchJson, './').catch(() => ({ groups: { playing: [], onhold: [], drifting: [] } }));
  const games = await Promise.all(groups.playing.map(async c => { const g = await game(c.platform, c.gameId, { name: c.name, icon: c.icon }); return Object.assign(g, { e: c.progress?.unlocked ?? g.e, n: c.progress?.total ?? g.n, mins: c.totalMinutes ?? c.minutes, sessions: c.sessions, last: c.lastMs }); }));
  return { games, hold: groups.onhold.length, drift: groups.drifting.length };
};
const loadLast = async () => {
  const [ra, st, xb] = await Promise.all(PS.map(prof)), r = ra?.recentlyPlayedGames?.[0], S = st?.recentlyPlayed?.[0], x = xb?.recentlyPlayed?.[0];
  const l = [r && ['ra', r.gameId, toMs(r.lastPlayed), r.title], S && ['steam', S.appId, toMs(S.lastPlayedTs), S.name], x && ['xbox', x.titleId, toMs(x.lastPlayed ?? x.lastPlayedAt), x.name]].filter(Boolean).sort((a, b) => (b[2] || 0) - (a[2] || 0))[0];
  return l ? Object.assign(await game(l[0], l[1], { name: l[3] }), { last: l[2] }) : null;
};
const loadNext = async () => { const d = await getJson('data/hub/next-up.json'), now = Date.now();
  return Promise.all((d?.games ?? []).filter(g => g.n > 0 && g.e < g.n && now - Date.parse(g.last) <= 183 * 864e5).slice(0, 3).map(async x => Object.assign(await game(x.p, x.id, { name: x.title, icon: x.icon }), { e: x.e, n: x.n, last: Date.parse(x.last) }))); };
// A console's Backlog without the games finished since and the ones being played now (the same rule as its profile's Backlog tab).
// A game never played has no file of its own, so it isn't asked for: Steam lists those, RA's index has the played ones
const loadQueue = async (p, n) => {
  const ra = p === 'ra', [bl, pf, x, y, art] = await Promise.all([...(ra ? ['backlog', 'profile', 'games/index'] : ['backlog', 'profile', 'beaten', 'unplayed']).map(f => getJson(`data/${p}/${f}.json`)), ...(ra ? [null, getJson('data/ra/art.json')] : [])]);
  const list = (bl?.games ?? []).map(g => ({ ...g, id: String(g.id ?? g.appId) })), never = new Set((y?.games ?? []).map(g => String(g.appId)));
  const done = new Set(ra ? (pf?.pageAwards?.visibleUserAwards ?? []).filter(a => a.awardType === 'Mastery/Completion' || a.awardType === 'Game Beaten').map(a => String(a.awardData)) : [...(pf?.perfectGames ?? []), ...(x?.games ?? [])].map(g => String(g.appId)));
  const open = list.filter(g => !done.has(g.id)), now = await backlogPlaying(fetchJson, './', open.map(g => g.id), p), left = open.filter(g => !now.has(g.id));
  return { p, total: left.length, games: await Promise.all(left.slice(0, n).map(async g => { const fresh = ra ? !x?.games?.[g.id] : never.has(g.id);
    const it = fresh ? tap(gameOf(p, g.id, ra ? { title: g.name, imageIcon: g.icon, consoleName: g.console } : { name: g.name }, art?.games)) : await game(p, g.id, { name: g.name }); return Object.assign(it, ra ? {} : { name: g.name }, { note: g.note, hrs: g.hours }); })) };
};
// The consoles with something queued, Steam first
const loadBacklog = async ps => {
  await steamArtReady;
  const l = (await Promise.all(ps.map(p => loadQueue(p, 4).catch(e => { console.warn(`Hub: backlog ${p}`, e); return null; })))).filter(q => q?.total > 0);
  keep('sp:backlogs', l.length); return l;
};
// The newest days, cut to `rows` rows: achievement chunk 1 (91 days), the older ones only when that isn't enough
const loadRecent = async rows => {
  const years = []; for (let y = LOG_FIRST_YEAR; y <= new Date().getUTCFullYear(); y++) years.push(y);
  const play = (await Promise.all(['ra', 'steam'].flatMap(p => years.map(async y => ({ p, f: await getJson(`data/${p}/playtime/${y}.json`) }))))), names = { ra: {}, steam: {}, xbox: {} };
  for (const { p, f } of play) for (const [id, g] of Object.entries(f?.games ?? {})) names[p][id] = g.name;
  const from = Date.now() - 365 * 864e5, sess = play.flatMap(({ p, f }) => (f?.sessions ?? []).map(x => { const b = toMs(x.end); return { p, g: String(x.gameId), a: toMs(x.start) || b - x.minutes * 6e4, b, min: x.minutes, approx: !!x.approx }; })).filter(x => x.b > from), done = await loadDone();
  const un = []; let days = [];
  for (const i of [1, 2, 3, 4]) { un.push(...(await Promise.all(PS.map(async p => (await chunk(p, i)).map(u => ({ ...u, p, icon: p === 'xbox' ? xboxImg(u.icon, 64) : u.icon }))))).flat()); days = buildDays({ un: newest(un), sess, done }); if (days.reduce((n, d) => n + d.rows.length, 0) >= rows) break; }
  const out = []; let n = 0; for (const d of days) { if (n >= rows) break; const l = d.rows.slice(0, rows - n); n += l.length; out.push({ ...d, rows: l }); }
  const G = {}; await Promise.all([...new Set(out.flatMap(d => d.rows.map(r => r.id)))].map(async k => { const [p, id] = k.split(':'); G[k] = await game(p, id, { name: names[p][id] ?? 'Unknown game' }); }));
  return { days: out, G };
};
// The viewer's date in earlier years, most unlocks first (scripts/build-on-this-day.js)
const loadThisDay = async () => { const t = new Date(), y = t.getFullYear(), d = await getJson('data/hub/on-this-day.json'), l = (d?.days?.[`${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`] ?? []).filter(r => r.y < y).sort((a, b) => b.n - a.n || b.y - a.y).slice(0, 3);
  return Promise.all(l.map(async r => ({ r, g: await game(r.p, r.id, { name: r.t }) }))); };
const loadSeries = async () => { const [d, a] = await Promise.all([getJson('data/hub/series-games.json'), getJson('data/ra/art.json'), steamArtReady]);
  return (d?.series ?? []).filter(x => x.games.length >= 3).map(x => { const G = [...x.games].sort((p, q) => (q.lastMs ?? 0) - (p.lastMs ?? 0) || (q.unlocked ?? 0) - (p.unlocked ?? 0)).map(g => seriesGame(g, a?.games)), t = x.games.filter(g => g.total > 0), e = t.reduce((n, g) => n + g.unlocked, 0), n = t.reduce((m, g) => m + g.total, 0);
    return { id: x.id, name: x.name, back: G[0], faces: [...G.filter(g => g.e > 0 && g.hero), ...G.filter(g => !g.e && g.hero)], started: G.filter(g => g.e > 0).length, total: G.length, pct: n ? e / n * 100 : 0, last: Math.max(0, ...G.map(g => g.last)) }; }).sort((p, q) => q.last - p.last); };
// The last 30 days by Analytics' default rules (farms and hidden games out, idle games' playtime out), and the 30 before
const load30 = async () => {
  const today = todayKey(), first = addDays(today, -29), prev = addDays(today, -59), t0 = keyToDate(prev).getTime(), years = [...new Set([new Date(t0).getUTCFullYear(), new Date().getUTCFullYear()])];
  const [play, un, F, H, I] = await Promise.all([Promise.all(['ra', 'steam'].flatMap(p => years.map(async y => ((await getJson(`data/${p}/playtime/${y}.json`))?.sessions ?? []).map(x => ({ k: `${p}:${x.gameId}`, a: toMs(x.start), b: toMs(x.end), min: x.minutes }))))),
    Promise.all(PS.map(async p => (await chunk(p, 1)).map(u => ({ k: `${p}:${u.g}`, t: u.t })))), ...['farm', 'hidden', 'idle'].map(f => getJson(`data/hub/${f}-games.json`))]);
  const S = play.flat().filter(x => x.b >= t0), U = un.flat().filter(x => x.t >= t0), not = new Set(F?.notFarms ?? []), out = new Set([...(F?.farms ?? []), ...(H?.games ?? [])]), idle = new Set(I?.games ?? []);
  await Promise.all([...new Set([...S, ...U].map(x => x.k))].filter(k => k.startsWith('steam:') && !not.has(k)).map(async k => { const g = await getJson(`data/steam/games/${k.slice(6)}.json`); if (g && g.unlocked >= 10 && g.playtimeForever != null && g.unlocked / Math.max(g.playtimeForever / 60, .1) > 15) out.add(k); }));
  const day = {}; let before = 0, min = 0; const put = (k, m) => { if (k >= first) { day[k] = (day[k] ?? 0) + m; min += m; } else if (k >= prev) before += m; };
  for (const x of S) { if (out.has(x.k) || idle.has(x.k)) continue; const l = splitByDay(x.a, x.b), span = l.reduce((n, y) => n + y.ms, 0); if (span) for (const y of l) put(y.key, x.min * y.ms / span); else put(dayKey(x.b), x.min); }
  const u = U.filter(x => !out.has(x.k)).map(x => dayKey(x.t));
  return { min, before, un: u.filter(k => k >= first).length, unBefore: u.filter(k => k < first).length, days: Array.from({ length: 30 }, (_, i) => addDays(first, i)).map(k => [k, day[k] ?? 0]) };
};

// ── Pieces ──────────────────────────────────────────────────────────────────
// A game's art as a card: its hero cropped round its subject, else its banner or icon on a blurred copy
function ArtCard({ g, H, cls = '', on, children }) {
  const art = useAsync(`${g.p}:${g.id}`, () => artOf(g)), back = g.shot || g.banner || g.icon, front = g.p === 'ra' ? g.icon : g.banner || g.icon;
  return h('button', { className: `hp-art press wide ${cls}`, style: { height: H }, onClick: on ?? g.open, title: g.full ?? g.name },
    art && !art.flat && h(Pic, { go: true, crossOrigin: art.cors ? 'anonymous' : undefined, src: art.src, className: 'hh', style: { objectPosition: `${art.focus ? art.focus((document.documentElement.clientWidth > 1023 ? 340 : Math.min(document.documentElement.clientWidth || 450, 720) - 32) / H) : art.pos ?? '50%'} 25%` }, onError: gone }),
    art?.flat && h(Fragment, null, h(Pic, { go: true, src: back, className: 'bb', onError: gone }), h(Pic, { go: true, src: front, className: `ff${g.p === 'ra' ? ' px' : ''}`, onError: gone })),
    h('span', { className: 'sh' }), children);
}
const Nums = ({ T, cls = '' }) => h('div', { className: `cp-nums ${cls}` }, [['hours', T?.hours, 'Hours played', BLUE], ['unlocks', T?.unlocks, 'Unlocks', BLUE], ['completed', T?.completed, 'Completed', GOLD], ['beaten', T?.beaten, 'Beaten', SILVER]].map(([k, v, l, c]) =>
  h('div', { key: k }, h('b', { key: v == null ? 'sk' : 'in', className: 'anim-fade', style: { color: c } }, v == null ? h('span', { className: 'shimmer', style: { display: 'block', width: 46, height: 16, margin: '3px 0' } }) : h(Roll, { id: `hub:${k}`, value: v, fmt: num, seen: true })), h('small', null, l))));
// Unlocks up to the next round number, a segment per step done
function Milestone({ n }) {
  if (!n) return null;
  const step = n < 1000 ? 100 : n < 10000 ? 1000 : n < 50000 ? 5000 : 10000, done = Math.floor(n / step), to = (done + 1) * step;
  return h('div', { className: 'hp-mile anim-fade' }, h('div', { 'aria-hidden': true }, Array.from({ length: done + 1 }, (_, i) => h('u', { key: i }, h('i', { className: 'pv-x', style: { '--i': i, width: i < done ? '100%' : `${(n - done * step) / step * 100}%` } })))), h('span', null, h('b', null, num(to - n)), ` unlocks to ${num(to)}`));
}
const Change = ({ now, was }) => { if (!(was > 0)) return null; const v = Math.round((now - was) / was * 100); return h('i', { style: { color: v > 0 ? '#6cc85e' : v < 0 ? '#ff6b6b' : '#8f98a0' } }, ` ${v > 0 ? '▲' : v < 0 ? '▼' : '='} ${Math.abs(v)}%`); };
const played = m => m >= 1 ? `${hours(m)} played` : 'Not started';
// A section's data: undefined while loading (its skeleton), null or empty when there's nothing (it goes)
const useData = (key, on, run) => useAsync(on ? key : null, () => run().catch(e => { console.warn(`Hub: ${key}`, e); return null; }));

// The latest Memory Card, half in its slot: the year's art, its numbers and a block per day. The card drops in and the blocks
// are read the first time the strip is on screen. The panel opens the card, Play starts the recap
const LEVELS = [[.12, '0'], [.4, '1'], [.66, '2'], [1, '3']];
function MemoryCard({ m }) {
  const ref = useRef(null), [seen, setSeen] = useState(false), c = m.card ?? {}, pad = (new Date(Date.UTC(m.year, 0, 1)).getUTCDay() + 6) % 7, wks = Math.ceil(((c.days?.length ?? 0) + pad) / 7);
  useEffect(() => { const io = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) { setSeen(true); io.disconnect(); } }, { threshold: .6 }); io.observe(ref.current); return () => io.disconnect(); }, []);
  const at = ch => [...c.days].map((x, d) => x === ch ? `M${Math.floor((d + pad) / 7) * 10} ${(d + pad) % 7 * 10}h8v8h-8z` : '').join('');
  const nums = [c.minutes >= 60 && [`${num(c.minutes / 60)}h`, 'played'], [num(c.unlocks ?? 0), 'unlocks'], [num(c.games ?? 0), 'games'], c.finished > 0 && [num(c.finished), 'finished'], !(c.minutes >= 60) && c.activeDays > 0 && [num(c.activeDays), 'days']].filter(Boolean).slice(0, 4);
  return h('div', { ref, className: `hp-mc${seen ? ' in' : ''}`, style: { '--c': m.colour ?? '63, 224, 197' } },
    h('a', { className: 'go', href: './memory-card/', 'aria-label': `Memory Card ${m.year}: ${m.title}` }),
    h('span', { className: 'cd', 'aria-hidden': true }, h('i', { className: 'pl' }), h('i', { className: 'gr' }), h('span', { className: 'lb' }, c.art && h(Pic, { src: c.art, className: c.shot ? 'shot' : undefined, style: { objectPosition: c.focus ?? '50%' }, onError: gone }), h('small', null, `Card ${String(c.no ?? 1).padStart(2, '0')}`), h('b', null, m.year))),
    h('div', { className: 'tx' }, h('div', { className: 't' }, h('span', null, h('b', null, m.title), c.why && h('small', null, c.why, m.partial && ' so far')), h('a', { className: 'ply', href: './memory-card/?play', 'aria-label': `Play the ${m.year} recap` }, h('svg', { width: 11, height: 11, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }, h('path', { d: 'M5 3v18l16-9z' })), 'Play')),
      h('div', { className: 'n' }, nums.map(([v, l]) => h('span', { key: l }, h('b', null, v), h('small', null, l)))),
      c.days && h('svg', { className: 'bl', viewBox: `0 0 ${wks * 10 - 2} 68`, role: 'img', 'aria-label': `${m.year}, a block per day` }, LEVELS.map(([o, ch]) => h('path', { key: ch, d: at(ch), fillOpacity: o })))));
}

// ── The page ────────────────────────────────────────────────────────────────
function Hub({ off }) {
  const cfg = useAsync('cfg', async () => (await getJson('data/hub/config.json')) ?? {}), wide = useWide(), mid = useWide('(min-width: 768px)');
  const [sel, setSel] = useState(0), [spin, setSpin] = useState(false), C = cfg ?? {}, on = k => C[k]?.visible !== false, see = p => C.platforms?.[CFG[p]]?.visible !== false, vis = PS.filter(see);
  const T = useAsync('totals', loadTotals), R = useAsync('rot', loadRotation), playing = on('playing') ? R?.games ?? [] : [];
  const last = useAsync(R && cfg && !playing.length ? 'last' : null, loadLast), next = useData('next', on('nextup'), loadNext), blPs = ['steam', 'ra'].filter(see), bl = useData(`backlog-${blPs}`, cfg && on('backlog') && blPs.length > 0, () => loadBacklog(blPs));
  const rec = useData(`recent-${wide ? 9 : 4}`, on('activity'), () => loadRecent(wide ? 9 : 4)), otd = useData('otd', on('onthisday'), loadThisDay), ser = useData('series', on('series'), loadSeries), mc = useAsync('mc', async () => (await getJson('memory-card/years.json')) ?? null);
  const d30 = useData('30', mid && on('analytics'), load30), fin = useData(T && 'fin', mid && on('completions'), async () => Promise.all(T.finished.slice(0, 5).map(async x => ({ ...x, g: await game(x.p, x.id, { name: x.name }) }))));
  useMemo(() => { if (!cfg) return; document.title = `${cfg.username ?? ''} · Savepoint`; for (const [id, t] of [['topbar-username', cfg.username], ['footer-site-url', cfg.siteUrl]]) { const e = document.getElementById(id); if (e) e.textContent = t ?? ''; } }, [cfg]);

  // Stage: the picked game in rotation, with the others as a rail under it
  const g = playing[Math.min(sel, playing.length - 1)] ?? last, waiting = !cfg || !R || (!playing.length && last === undefined);
  const more = R && on('playing') && (playing.length + R.hold + R.drift > 0) && h('a', { className: 'hp-more', href: './activity/?view=playing' }, h('span', null, [[playing.length, 'playing'], [R.hold, 'on hold'], [R.drift, 'drifting']].filter(x => x[0]).map(([n, w], i) => h(Fragment, { key: w }, i > 0 && ' · ', h('b', null, n), ` ${w}`))), h('em', null, 'All playing', h(Icon, { n: 'chev', s: 13 })));
  const stage = waiting ? h(NoStage, { size: SIZE }) : !g ? h(NoStage, { size: SIZE, text: 'Nothing played yet' })
    : h(Stage, { g, size: SIZE, part: PART, cls: 'hubst', kicker: h(Fragment, null, h(Plat, { p: g.p }), `${playing.length ? 'Playing' : 'Last played'}${g.last ? ` · ${dayAgo(g.last)}` : ''}`),
        facts: [(g.mins ?? g.min) >= 1 && [hours(g.mins ?? g.min), 'Played'], g.n > 0 && [`${num(g.e)} / ${num(g.n)}`, 'Achievements'], g.n > g.e && [num(g.n - g.e), 'Left'], wide && g.sessions > 0 && [num(g.sessions), 'Sessions']],
        pct: g.n > 0 ? g.e / g.n * 100 : null, foot: h(Fragment, null, playing.length > 1 && h(Rail, { games: playing, on: sel, pick: (_, i) => setSel(i), label: 'Games you are playing' }), more) });
  const head = h('header', { className: 'cp-head' }, h('span', { className: 'cp-av' }, h('img', { src: `${ROOT}assets/avatar.png`, alt: '' })),
    h('div', { className: 'cp-id' }, h('h1', null, cfg ? h('span', null, cfg.username) : h('span', { className: 'shimmer', style: { width: 90, height: 16 } }), cfg && vis.map(p => h('a', { key: p, href: `./profile/${p}/`, 'aria-label': `${CFG[p]} profile` }, h(Plat, { p })))), h('p', null, cfg?.motto ?? ' ')),
    wide && h(Nums, { T }), h(PreviewButton, { on: true, onClick: off }));

  const mile = T ? h(Milestone, { n: T.unlocks }) : h('div', { className: 'hp-mile' }, h('span', { className: 'shimmer', style: { flex: 1, height: 16 } }));
  // The skeleton has as many rows as the last visit found, so what's under it stays put
  const nextWas = Math.min(3, +recall('sp:nextRows') || 1); if (next?.length) keep('sp:nextRows', next.length);
  const Next = on('nextup') && (next === undefined || next?.length > 0) && h('section', null, h(Head, { t: 'Next up', pill: 'Sets 60%+ done' }), next ? h('div', { className: 'hp-list stagger' }, next.map(x => h('button', { key: `${x.p}:${x.id}`, className: 'cp-sr press wide', onClick: x.open }, h(StripArt, { g: x }), h('span', { className: 'cp-shade' }),
    h('span', { className: 'tx' }, h('b', null, x.name), x.sub && h('small', { style: { color: GOLD } }, x.sub), h('small', null, h(Plat, { p: x.p }), ` ${x.e} / ${x.n} · ${ago(x.last)}`)), h('b', { className: 'pc hp-left' }, num(x.n - x.e), h('small', null, 'left')), h('span', { className: 'cp-bar' }, h('i', { className: 'pv-x', style: { width: `${x.e / x.n * 100}%`, background: BLUE } }))))) : h(Sk, { h: 88, n: nextWas }));
  // Backlog: one console's queue shows its first game and the next few; with two, each shows its next game and names the one after it
  const blWas = +(recall('sp:backlogs') ?? 1), one = bl?.length === 1 ? bl[0] : null, blUrl = p => `./profile/${p}/?tab=backlog`;
  const nextCard = (g, H, k) => h(ArtCard, { g, H }, h('span', { className: 'tx' }, h('span', null, h('i', { className: 'k' }, k), h('b', null, g.name, h(Tags, { tags: g.tags })), g.sub && h('small', { style: { color: GOLD } }, g.sub), g.note && h('small', null, g.note)), h('span', { className: 'r' }, g.hrs > 0 && h('b', null, `~${num(g.hrs)}h`), h('small', null, played(g.min)))));
  const Back = on('backlog') && blPs.length > 0 && (bl === undefined ? blWas > 0 : bl?.length > 0) && h('section', null, h(Head, { t: 'Backlog', ...(one && { to: one.total > 1 ? `All ${one.total}` : 'Backlog', href: blUrl(one.p) }) }),
    !bl ? h('div', { className: `hp-bl${blWas > 1 ? ' duo' : ''}` }, blWas > 1 ? PS.slice(0, 2).map(p => h('div', { key: p }, h('div', { className: 'shimmer', style: { height: wide ? 176 : 140, borderRadius: 3 } }), h('div', { className: 'hp-more' }))) : h(Fragment, null, h('div', { className: 'shimmer', style: { height: 190, borderRadius: 3 } }), h('div', null, h(Sk, { h: 60, n: wide ? 3 : 2 }))))
    : one ? h('div', { key: 'one', className: `hp-bl anim-fade${one.games.length < 2 ? ' one' : ''}` }, nextCard(one.games[0], 190, 'Play next'),
        one.games.length > 1 && h('div', null, one.games.slice(1, wide ? 4 : 3).map((x, i) => h('button', { key: x.id, className: 'cp-bl', onClick: x.open }, h('i', null, i + 2), h(WidePic, { g: x }), h('span', { className: 'm' }, h('b', null, x.name), h('small', null, x.min >= 1 && h('em', null, played(x.min)), x.min >= 1 && x.note && ' · ', x.note)), x.hrs > 0 && h('span', { className: 'v' }, `~${num(x.hrs)}h`)))))
    : h('div', { key: 'duo', className: 'hp-bl duo anim-fade' }, bl.map(q => h('div', { key: q.p }, nextCard(q.games[0], wide ? 176 : 140, h(Fragment, null, h(Plat, { p: q.p }), `Next on ${q.p === 'ra' ? 'RA' : 'Steam'}`)),
        h('a', { className: 'hp-more', href: blUrl(q.p) }, h('span', null, q.games[1] ? h(Fragment, null, 'Then ', h('b', null, q.games[1].name)) : 'Nothing after it yet'), h('em', null, q.total > 1 ? `All ${q.total}` : 'Backlog', h(Icon, { n: 'chev', s: 13 })))))));
  const Rec = on('activity') && (rec === undefined || rec?.days.length > 0) && h('section', null, h(Head, { t: 'Recent activity', to: 'All activity', href: './activity/' }), rec ? h('div', { className: 'hp-log' }, h(ActivityLog, { arrive: true, days: rec.days, mode: 'hub', mixed: vis.length > 1, wide, game: (p, id) => rec.G[`${p}:${id}`] })) : h(LogSkeleton, { n: 4 }));
  const Otd = on('onthisday') && (otd === undefined || otd?.length > 0) && h('section', null, h(Head, { t: 'On this day', pill: new Date().toLocaleDateString('en-GB', dm) }), otd ? h('div', { className: 'anim-fade' },
    h(ArtCard, { g: otd[0].g, H: 176 }, h('span', { className: 'yr' }, otd[0].r.y), h('span', { className: 'tx' }, h('span', null, h('b', null, otd[0].g.name, h(Tags, { tags: otd[0].g.tags })), otd[0].g.sub && h('small', { style: { color: GOLD } }, otd[0].g.sub), h('small', null, h('i', null, s(otd[0].r.n, 'unlock')), otd[0].r.g > 0 && ` · +${s(otd[0].r.g, 'more game')}`, otd[0].r.l && ` · ${otd[0].r.l}`)))),
    otd.length > 1 && h('div', { className: 'hp-yrs' }, otd.slice(1).map(({ r, g: x }) => h('button', { key: r.y, className: 'press', onClick: x.open, title: x.full ?? x.name }, h(StripArt, { g: x }), h('span', { className: 'sh' }), h('span', { className: 'tx' }, h('b', null, r.y, h('i', null, `${num(r.n)} ${r.n === 1 ? 'unlock' : 'unlocks'}`)), h('small', null, x.name)))))) : h(Sk, { h: 176 }));
  const Card = mc === undefined ? h('section', null, h(Head, { t: 'Memory Card' }), h(Sk, { h: 164 })) : mc?.latest && h('section', { className: 'anim-fade' }, h(Head, { t: 'Memory Card', pill: mc.years?.length > 1 && `${mc.years.length} cards` }), h(MemoryCard, { m: mc.latest }));
  const Fin = mid && on('completions') && (!T || T.finished.length > 0) && h('section', null, h(Head, { t: 'Finished', gold: true, to: T && `All ${num(T.count)}`, href: './completions/' }), fin ? h('div', { className: 'hp-fin stagger' }, fin.map(x => h('button', { key: `${x.p}:${x.id}`, className: `press${x.gold ? ' gold' : ''}`, onClick: x.g.open, title: `${x.g.full ?? x.g.name} · ${x.gold ? 'completed' : 'beaten'} ${dayAgo(x.t).toLowerCase()}` }, h(Portrait, { g: x.g })))) : h('div', { key: 'sk', className: 'hp-fin' }, Array.from({ length: 5 }, (_, i) => h('span', { key: i, className: 'shimmer' }))));
  const An = mid && on('analytics') && d30 !== null && h('section', null, h(Head, { t: 'Last 30 days', to: 'Analytics', href: './analytics/' }), d30 ? h('a', { className: 'cp-card hp-30 anim-fade', href: './analytics/' }, h('div', { className: 'cp-nums' }, [[fmtMin(d30.min >= 60 ? Math.round(d30.min / 60) * 60 : d30.min), 'Played', d30.min, d30.before], [num(d30.un), 'Unlocks', d30.un, d30.unBefore]].map(([v, l, a, b]) => h('div', { key: l }, h('b', { style: { color: BLUE } }, v), h('small', null, l, h(Change, { now: a, was: b }))))),
    h('div', { className: 'b' }, d30.days.map(([k, m], i) => h('i', { key: k, title: `${keyToDate(k).toLocaleDateString('en-GB', dm)} · ${fmtMin(m)}`, className: `pv-y${m >= 1 ? ' on' : ''}`, style: { '--i': i, height: m >= 1 ? 6 + m / Math.max(...d30.days.map(x => x[1])) * 46 : 3 } })))) : h(Sk, { h: 124 }));
  const Pl = mid && vis.length > 0 && h('section', null, h(Head, { t: 'Platforms' }), T ? h('div', { className: 'hp-pl anim-fade' }, vis.filter(p => T.plats[p]).map(p => h('a', { key: p, href: `./profile/${p}/` }, h(Plat, { p }), T.plats[p].map(([v, l, c]) => h('span', { key: l }, h('b', { style: { color: c } }, num(v)), h('small', null, l)))))) : h(Sk, { h: 46, n: 3 }));
  const Ser = on('series') && (ser === undefined || ser?.length > 0) && h('section', null, h(Head, { t: 'Series', to: ser && `All ${ser.length}`, href: './series/' }), ser ? h('div', { className: 'hp-ser stagger' }, ser.slice(0, wide ? 4 : mid ? 4 : 3).map(x => h(SeriesStrip, { key: x.id, name: x.name, faces: x.faces, back: x.back, line: `${x.started} of ${x.total} started`, pct: x.pct, href: `./series/?open=${encodeURIComponent(x.id)}` }))) : h(Sk, { h: 88, n: wide ? 1 : 3 }));
  const foot = h('p', { className: 'hp-foot' }, T?.changed > 0 && h('span', null, `Last change ${new Date(T.changed).toLocaleDateString('en-GB', { ...dm, year: 'numeric' })}`), h('a', { href: './changelog/' }, 'Changelog'), h('button', { disabled: spin, onClick: async () => { if (!window.spCheck) return location.reload(); setSpin(true); await window.spCheck(); setSpin(false); }, title: 'Look for new activity and app updates' }, h(Icon, { n: 'refresh', s: 13, className: spin ? 'animate-spin' : '' }), 'Refresh'));
  // Nothing shows before the config is in: a section switched off would flash
  const body = !cfg ? h(Sk, { h: 88, n: 3 }) : wide ? h(Fragment, null, h('div', { className: 'hp-cols' }, h('div', null, Back, Rec), h('div', null, Next, mile, Fin, Otd, Card)), (An || Pl) && h('div', { className: 'cp-two' }, An, Pl), Ser, foot)
    : h(Fragment, null, h(Nums, { T, cls: 'hp-t' }), mile, Next, Back, Rec, Otd, Card, Fin, mid && h('div', { className: 'hp-mid' }, An, Pl), Ser, foot);
  return h('div', { className: 'cp notabs hp' }, head, h('div', { className: 'cp-content' }, stage, h('div', { className: 'cp-body' }, body)));
}
// Every finished game at the same tall shape: its cover, or (RA, no cover) its icon or banner on a blurred copy
function Portrait({ g }) {
  const [bad, setBad] = useState(false), flat = g.p === 'ra' ? g.icon : bad ? g.banner ?? g.icon : null;
  return flat ? h('span', { className: 'cp-pic bn' }, h(Pic, { src: flat, className: 'b' }), h(Pic, { src: flat, className: `f${g.p === 'ra' ? ' px' : ''}`, onError: gone })) : h('span', { className: 'cp-pic' }, h(Pic, { src: g.cover, loading: 'lazy', onError: () => setBad(true) }));
}

export function mountHub(box, { off }) {
  const root = createRoot(box); root.render(h(Hub, { off }));
  return () => root.unmount();
}
