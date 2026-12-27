// The Activity page's preview build ("game first"; ES module, no JSX; pieces in ../assets/preview-kit.js and activity-log.js).
// app.js keeps the data, the filter, the picked day and the view, and renders this in place of its header and main while the
// Preview switch is on. Playtime and Unlocks open on the last 14 days over the art of the game most played / unlocked in them,
// then the past year and the log; Playing on the last played game, then the games in rotation.
//   c: { chunks, playtime (null while loading), playing, view, views, pick(view), filter, setFilter, day, setDay, heat, streakMin,
//        share, swipe, bodyRef }
import { createElement as h, Fragment, useMemo, useRef } from 'react';
import { TabBar } from '../assets/tabs.js';
import { Roll } from '../assets/roll.js';
import { fmtMin } from '../assets/sheet-extras.js';
import { toMs, todayKey, addDays } from '../assets/time.js';
import { ActivityLog, PastYear, Fortnight, DayChip, LogSkeleton, buildDays } from '../assets/activity-log.js';
import { ROOT, BLUE, GOLD, COLOR, Icon, num, hours, pctOf, pctText, useWide, useAsync, useFresh, useStuck, loadGames, loadDone, withRarity, Stage, NoStage, TitleHead, Head, Chips, Empty, WidePic, Tags } from '../assets/preview-kit.js';

const NAME = { ra: 'RA', steam: 'Steam', xbox: 'Xbox' }, icon = p => `${ROOT}assets/icon-${p}.png`;
const SIZE = [430, 500];
// The big total, rolling from the last filter's to this one's: HTML for its small units (numbers only)
const bigTime = n => { const m = Math.round(n), H = Math.floor(m / 60); return `${H ? `${num(H)}<em>h</em> ` : ''}${m % 60}<em>m</em>`; }, bigCount = n => `${num(n)}<em> unlock${Math.round(n) === 1 ? '' : 's'}</em>`;
const agoDays = n => n === 0 ? 'Today' : n === 1 ? 'Yesterday' : `${n} days ago`;

function Log({ c, wide }) {
  const play = c.view === 'playtime', on = p => c.filter === 'all' || c.filter === p;
  const game = useAsync('games', loadGames), done = useAsync('done', loadDone);
  const raw = useMemo(() => c.chunks && ['ra', 'steam', 'xbox'].flatMap(p => c.chunks[p].flat().map(a => ({ p, g: String(a.gameId), t: toMs(a.unlockedAt), a: p === 'ra' ? a.id.split('-')[1] : a.id, name: a.achievementName, desc: a.description, icon: a.achievementIcon, r: a.rarity ?? a.pct, pts: a.points }))), [c.chunks]);
  const un = useAsync(raw ? 'un' : null, async () => [...await withRarity(raw.filter(u => u.p === 'ra')), ...raw.filter(u => u.p !== 'ra')]) ?? raw;
  const names = useMemo(() => { const m = {}; for (const p of ['ra', 'steam']) for (const s of c.playtime?.[p] ?? []) m[`${p}:${s.gameId}`] = { name: s.gameName, icon: s.gameIcon }; return m; }, [c.playtime]);
  const days = useMemo(() => un && c.playtime && buildDays({ done, un: un.filter(u => on(u.p)), sess: ['ra', 'steam'].filter(on).flatMap(p => c.playtime[p].map(s => ({ p, g: String(s.gameId), a: s.startMs, b: s.endMs, min: s.minutes, approx: s.approx }))) }), [un, c.playtime, done, c.filter]);
  const plats = useMemo(() => play ? ['ra', 'steam'] : ['ra', 'steam', 'xbox'].filter(p => c.chunks?.[p].some(x => x.length)), [play, c.chunks]);
  const chips = h(Chips, { label: 'Platform', on: c.filter, pick: f => { c.setFilter(f); c.setDay(null); }, items: [['all', 'All'], ...plats.map(p => [p, NAME[p], null, icon(p)])] }, c.day && h('span', { className: 'fsep' }), h(DayChip, { day: c.day, on: () => c.setDay(null) }));
  const ready = !!(days && game), at = `${c.filter}-${c.day}`, arrive = useFresh(ready), first = useRef(at);
  // Keyed: the lists are new when they replace their skeleton, so they fade
  const body = kids => h('div', { key: ready ? 'in' : 'sk', className: `cp-body lib${c.swipe ? '' : ' anim-in'}` }, kids);
  if (!days || !game) return h(Fragment, null, h(NoStage, { size: SIZE }), body([h(Fragment, { key: 0 }, chips), h('div', { key: 1, style: { paddingTop: 14 } }, h(LogSkeleton))]));

  const look = (p, id) => game(p, id, names[`${p}:${id}`]), fmt = (n, bare) => play ? fmtMin(n) : bare ? num(n) : `${num(n)} unlock${n === 1 ? '' : 's'}`;
  // The last 14 days: the total and each game's share of them
  const today = todayKey(), from = addDays(today, -13), of = new Map(); let total = 0;
  for (const d of days) if (d.day >= from) for (const r of d.rows) { const v = play ? r.min : r.un.length; if (v > 0) { of.set(r.id, (of.get(r.id) ?? 0) + v); total += v; } }
  const top = [...of].sort((a, b) => b[1] - a[1])[0], last = days.find(d => play ? d.min >= 1 : d.un), face = top?.[0] ?? last?.rows[0].id, g = face && look(...face.split(':'));
  const sel = { sel: c.day, onSel: c.setDay };
  const stage = !g ? h(NoStage, { size: SIZE, text: play ? 'Nothing played yet' : 'No unlocks yet' }) : h(Stage, { g, swipe: c.swipe, size: SIZE, cls: 'big14' }, h(Fragment, null, h('span', { className: 'cp-k' }, 'Last 14 days'),
    h(Roll, { id: `act:${c.view}`, className: 'cp-bn', html: true, value: total, fmt: play ? bigTime : bigCount }),
    top ? h('button', { className: 'cp-l2', onClick: g.open }, h('b', null, of.size), of.size === 1 ? ' game · ' : ` games · most ${play ? 'played' : 'in'} `, h('b', null, g.name), of.size === 1 ? null : `, ${play ? fmtMin(top[1]) : num(top[1])}`) : h('span', { className: 'cp-l2' }, 'Nothing in the last two weeks'),
    h(Fortnight, { heat: c.heat, min: c.streakMin, fmt, ...sel, H: wide ? 84 : 62 })));
  const y0 = addDays(today, -364), yr = Object.entries(c.heat).filter(([k]) => k >= y0).map(([, d]) => d.count), sum = yr.reduce((a, b) => a + b, 0), act = yr.filter(n => n >= c.streakMin).length, all = play ? hours(sum) : num(sum);
  const year = h(PastYear, { key: 'y', heat: c.heat, min: c.streakMin, fmt, side: wide, ...sel, line: [[all, play ? 'played' : sum === 1 ? 'unlock' : 'unlocks'], [num(act), play ? 'days' : 'active days']], nums: [[all, play ? 'Played' : 'Unlocks', BLUE], [num(act), play ? 'Days played' : 'Active days', '#fff']] });
  const seq = arrive && first.current === at; if (!seq) first.current = null;
  const log = h('div', { key: at, className: seq ? '' : 'anim-fade', style: { paddingTop: 14 } }, h(ActivityLog, { arrive: seq, days, mode: play ? 'play' : 'un', game: look, mixed: c.filter === 'all', wide, day: c.day, id: c.filter }));
  return h(Fragment, null, stage, body(wide ? h('div', { className: 'cp-act' }, h('div', { className: 'main' }, chips, log), h('div', { className: 'side' }, year && h(Head, { t: 'Past year' }), year)) : [h(Fragment, { key: 'c' }, chips), year, log]));
}

// 13 weeks of play, oldest first
const Weeks = ({ w }) => { const M = Math.max(1, ...w); return h('span', { className: 'cp-wk', title: 'The last 13 weeks' }, w.map((n, i) => h('i', { key: i, style: n ? { background: BLUE, opacity: +(.4 + .6 * n / M).toFixed(2) } : undefined }))); };
const GROUPS = [['playing', 'Playing', 'Last 2 weeks, or 5h+ in 6'], ['onhold', 'On hold', 'Idle 2–6 weeks'], ['drifting', 'Drifting', 'Idle 6+ weeks']];
function Playing({ c, wide }) {
  const game = useAsync('games', loadGames), P = c.playing;
  const chips = h(Chips, { label: 'Platform', on: c.filter, pick: c.setFilter, items: [['all', 'All'], ...['ra', 'steam'].map(p => [p, NAME[p], null, icon(p)])] });
  if (!P || !game) return h(Fragment, null, h(NoStage, { size: SIZE }), h('div', { key: 'sk', className: 'cp-body lib' }, chips, Array.from({ length: 5 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: 66, marginTop: 12 } }))));
  const L = P.games.filter(x => c.filter === 'all' || x.platform === c.filter), look = x => game(x.platform, x.gameId, { name: x.name, icon: x.icon }), pct = x => x.progress?.total ? pctText(x.progress.unlocked / x.progress.total * 100) : null;
  if (!L.length) return h(Fragment, null, h(NoStage, { size: SIZE, text: P.error ? 'Could not load the games in rotation' : 'No games in rotation' }), h('div', { className: 'cp-body lib' }, chips));
  const a = L[0], g = look(a);
  const row = x => { const y = look(x); return h('button', { key: `${x.platform}:${x.gameId}`, className: 'cp-rot press wide', style: { '--p': COLOR[x.platform] }, onClick: y.open }, h(WidePic, { g: y, cls: 'al-pic' }),
    h('span', { className: 'm' }, h('b', null, y.name, y.tags?.length ? h(Tags, { tags: y.tags }) : null), y.sub && h('em', null, y.sub), h('small', null, h('img', { src: icon(x.platform), alt: '' }), `${x.sessions} session${x.sessions === 1 ? '' : 's'} · ${hours(x.totalMinutes || x.minutes)} in all`)),
    h('span', { className: 'v' }, pct(x) ?? '–', h('small', null, x.daysAgo ? `${x.daysAgo}d ago` : 'Today')), h(Weeks, { w: x.weeks })); };
  return h(Fragment, null, h(Stage, { g, swipe: c.swipe, size: SIZE, big: true, kicker: `Last played · ${agoDays(a.daysAgo)}`, facts: [pct(a) && [pct(a), 'Achievements'], [hours(a.minutes), 'Last 13 weeks'], [num(a.sessions), a.sessions === 1 ? 'Session' : 'Sessions']], foot: h(Weeks, { w: a.weeks }) }),
    h('div', { className: `cp-body lib${c.swipe ? '' : ' anim-in'}` }, chips, h('div', { key: c.filter, className: 'cp-rots anim-fade' }, GROUPS.map(([id, t, rule]) => { const all = L.filter(x => x.group === id), l = all.filter(x => x !== a); return l.length > 0 && h('section', { key: id }, h(Head, { t, n: all.length, pill: rule }), l.map(row)); }))));
}

const TABS = [['playtime', 'Playtime'], ['achievements', 'Unlocks'], ['playing', 'Playing']];
export const pvPeeks = { playtime: ['stage', 'chips', 'log'], achievements: ['stage', 'chips', 'log'], playing: ['stage', 'chips', 'list'] };
export function ActivityPreview({ c }) {
  const wide = useWide(), headRef = useRef(null), stuck = useStuck(headRef);
  return h('div', { className: 'cp' }, h(TitleHead, { t: 'Activity', headRef }, c.share && c.view !== 'playing' && h('button', { className: 'share-btn anim-fade', 'aria-label': 'Share the last 7 days', onClick: c.share }, h(Icon, { n: 'share', s: 14 }))),
    h('div', { className: 'ptabs-anchor' }), h('div', { className: `cp-tabs${stuck ? ' stuck' : ''}` }, h(TabBar, { active: c.view, onChange: c.pick, tabs: TABS.map(([id, label]) => ({ id, label, color: BLUE })) })),
    h('div', { className: 'cp-clip' }, h('div', { ref: c.bodyRef, className: 'cp-content' }, h('div', { key: c.view }, h(c.view === 'playing' ? Playing : Log, { c, wide })))));
}
