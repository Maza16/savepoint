// Year vs year panel of the three profile Overviews (ES module, no JSX; styles .yy-* in ui.css).
// This year so far against last year up to the same local date (1 Jan – today in both), for the
// page's own platform: Unlocks, Games with an unlock, Finished (the games in the page's Completions /
// Game awards, each counted in the year of its date there), and Hours (RA, Steam) when last year has
// a play log. Each row: this year's value and bar, last year's under it, the change as ▲ / ▼ %.
// Loads only when mounted (the Overview tab): history/index.json, then the history years the span
// touches; playtime/{YYYY}.json only from PLAYTIME_FIRST_YEAR on. Viewer's timezone (assets/time.js).
// Farms stay in, like the rest of the profile; hidden games are already gone (assets/hidden.js).
import { createElement as h, useState, useEffect, useRef } from 'react';
import { dayKey, todayKey, fmtDayKey, splitByDay, toMs } from './time.js';
import { Roll } from './roll.js';

const DATA = new URL('../data/', import.meta.url).href;
// Playtime logging started in 2026 (data/{ra,steam}/playtime/{YYYY}.json); older years have no file
const PLAYTIME_FIRST_YEAR = 2026;
const PLAY_PLATFORMS = ['ra', 'steam'];

const getJson = (url) => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);
const NUM = n => Math.round(n).toLocaleString('en-US');
const HRS = m => `${Math.round(m / 60).toLocaleString('en-US')}h`;

// The two spans as local day keys: [start, end] for this year and last year
export const spans = (today = todayKey()) => {
  const Y = +today.slice(0, 4), md = today.slice(5);
  return { Y, md, cur: [`${Y}-01-01`, today], prev: [`${Y - 1}-01-01`, `${Y - 1}-${md}`] };
};
const inSpan = (k, [a, b]) => k >= a && k <= b;

// UTC years the two spans can touch (a local 1 January can still be 31 December in UTC), up to now
const utcYears = (Y) => {
  const from = new Date(Y - 1, 0, 1).getUTCFullYear(), to = new Date().getUTCFullYear();
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
};

// Pure: the numbers for both spans. unlocks: history rows { t, g }; sessions: playtime rows
// { start, end }; finished: dates; play: whether the platform logs playtime
export function computeYY({ unlocks, sessions, finished, play, today = todayKey() }) {
  const { Y, cur, prev } = spans(today);
  const side = (span) => {
    const u = unlocks.filter(x => inSpan(dayKey(x.t), span));
    return { unlocks: u.length, games: new Set(u.map(x => String(x.g))).size, finished: finished.filter(t => t && inSpan(dayKey(t), span)).length, minutes: 0 };
  };
  const a = side(cur), b = side(prev);
  // Hours: only when last year has a log. The year logging started is partly tracked: no change there
  let hours = null;
  if (play && Y - 1 >= PLAYTIME_FIRST_YEAR && sessions) {
    let first = '';
    for (const s of sessions) {
      const e = toMs(s.end), st = toMs(s.start) || e;
      for (const { key, ms } of splitByDay(st, e)) {
        if (inSpan(key, cur)) a.minutes += ms / 60000;
        else if (inSpan(key, prev)) { b.minutes += ms / 60000; if (!first || key < first) first = key; }
      }
    }
    if (first) hours = { since: Y - 1 === PLAYTIME_FIRST_YEAR ? first : null };
  }
  return { Y, cur, prev, a, b, hours };
}

// One fetch per platform and day, kept for the page's life: back on the Overview it shows at once
const cache = new Map();
function loadYY(p) {
  const today = todayKey(), key = `${p}|${today}`;
  if (cache.has(key)) return cache.get(key);
  const { Y } = spans(today);
  const years = utcYears(Y);
  const play = PLAY_PLATFORMS.includes(p);
  const job = (async () => {
    const idx = await getJson(`${DATA}${p}/history/index.json`);
    const listed = years.filter(y => idx?.years?.[y]);
    const playYears = play && Y - 1 >= PLAYTIME_FIRST_YEAR ? years.filter(y => y >= PLAYTIME_FIRST_YEAR) : [];
    const [hist, logs] = await Promise.all([
      Promise.all(listed.map(y => getJson(`${DATA}${p}/history/${y}.json`))),
      Promise.all(playYears.map(y => getJson(`${DATA}${p}/playtime/${y}.json`))),
    ]);
    return {
      unlocks: hist.flatMap(f => f?.unlocks ?? []),
      sessions: playYears.length ? logs.flatMap(f => f?.sessions ?? []) : null,
      play,
    };
  })();
  cache.set(key, job);
  job.catch(() => cache.delete(key));
  return job;
}
const done = new Map();   // resolved loads, so a remount renders without a skeleton

const CAL = [['rect', { width: 18, height: 18, x: 3, y: 4, rx: 2 }], ['path', { d: 'M16 2v4' }], ['path', { d: 'M8 2v4' }], ['path', { d: 'M3 10h18' }]];
const Head = () => h('h2', { className: 'text-[13px] text-white tracking-wide uppercase font-medium border-b border-[#2a475e] pb-1.5 flex items-center gap-2 mb-3' },
  h('span', { className: 'w-[3px] h-[14px] bg-[#66c0f4] rounded-[1px] shrink-0' }),
  h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: '#66c0f4', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
    ...CAL.map(([t, a], i) => h(t, { key: i, ...a }))),
  ' Year vs year');

// Change like Analytics (▲ green / ▼ red %); last year at 0 has no %: "new" when this year has some
const Delta = ({ a, b }) => {
  if (!b) return h('span', { className: `yy-d${a > 0 ? ' up' : ''}` }, a > 0 ? 'new' : '');
  const v = Math.round((a - b) / b * 100);
  return h('span', { className: `yy-d ${v > 0 ? 'up' : v < 0 ? 'down' : ''}` }, `${v > 0 ? '▲' : v < 0 ? '▼' : '='} ${Math.abs(v)}%`);
};

const Row = ({ id, label, a, b, col, fmt = NUM, since, Y }) => {
  const mx = Math.max(a, b) || 1;
  const w = v => (v > 0 ? { width: `${v / mx * 72}%` } : { width: 0, minWidth: 0 });
  return h('div', { className: 'yy-row' },
    h('span', { className: 'yy-l' }, label),
    h('div', { className: 'yy-bars' },
      h('div', { className: 'yy-b' }, h('i', { style: { ...w(a), background: col } }),
        h('b', { style: { color: col } }, h(Roll, { id: `yy:${id}:${Y}`, seen: true, value: a, fmt }))),
      h('div', { className: 'yy-b prev' }, h('i', { style: w(b) }), h('b', null, fmt(b)),
        since && h('span', { className: 'cpill' }, `from ${fmtDayKey(since, { day: 'numeric', month: 'short' })}`))),
    since ? h('span', { className: 'yy-d' }) : h(Delta, { a, b }));
};

const Frame = ({ Y, prevLabel, range, children, className = '' }) => h('div', { className: `yy ${className}` },
  h('div', { className: 'yy-key' },
    h('span', null, h('i', { style: { background: '#66c0f4' } }), h('b', null, Y)),
    h('span', null, h('i', { style: { background: '#3d5060' } }), prevLabel),
    h('span', { className: 'cpill' }, range),
    h('span', { className: 'ar' }, h('span', { className: 'crit-arrows' }, h('span', { className: 'up' }, '▲'), h('span', { className: 'down' }, '▼')), `vs ${prevLabel}`)),
  children);

const Skeleton = ({ Y, range }) => h(Frame, { Y, prevLabel: Y - 1, range },
  [0, 1, 2].map(i => h('div', { key: i, className: 'yy-row' },
    h('span', { className: 'shimmer', style: { width: 52, height: 11 } }),
    h('div', { className: 'yy-bars' },
      h('div', { className: 'yy-b' }, h('span', { className: 'shimmer', style: { width: '70%', height: 6 } })),
      h('div', { className: 'yy-b prev' }, h('span', { className: 'shimmer', style: { width: '55%', height: 6 } }))),
    h('span', { className: 'shimmer', style: { width: 34, height: 11, justifySelf: 'end' } }))));

// p: 'ra' | 'steam' | 'xbox'; finished: the page's completion items (each with `at`), ready once they are in
export function YearVsYear({ p, finished, ready = true }) {
  const today = todayKey(), key = `${p}|${today}`;
  const [data, setData] = useState(() => done.get(key) ?? null);
  const arrived = useRef(!data);   // loaded after mount: the card fades in over its skeleton
  useEffect(() => {
    if (data) return;
    let live = true;
    loadYY(p).then(d => { done.set(key, d); if (live) setData(d); }).catch(() => live && setData({ unlocks: [], sessions: null, play: false }));
    return () => { live = false; };
  }, [key]);
  const { Y } = spans(today);
  const range = `1 Jan – ${fmtDayKey(today, { day: 'numeric', month: 'short' })}`;
  if (!data || !ready) return h('div', null, h(Head), h(Skeleton, { Y, range }));
  const r = computeYY({ ...data, finished: (finished ?? []).map(x => x.at), today });
  const { a, b } = r;
  // Nothing in either year (Xbox since 2025): no panel
  if (!(a.unlocks || b.unlocks || a.finished || b.finished || (r.hours && (a.minutes || b.minutes)))) return null;
  return h('div', null, h(Head),
    h(Frame, { Y, prevLabel: Y - 1, range, className: arrived.current ? 'anim-fade' : '' },
      h(Row, { id: `${p}:unlocks`, Y, label: 'Unlocks', a: a.unlocks, b: b.unlocks, col: '#66c0f4' }),
      h(Row, { id: `${p}:games`, Y, label: 'Games', a: a.games, b: b.games, col: '#c6d4df' }),
      h(Row, { id: `${p}:finished`, Y, label: 'Finished', a: a.finished, b: b.finished, col: '#e5b143' }),
      r.hours && h(Row, { id: `${p}:hours`, Y, label: 'Hours', a: a.minutes, b: b.minutes, col: '#66c0f4', fmt: HRS, since: r.hours.since })));
}
