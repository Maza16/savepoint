// The activity log of the preview build (ES module, no JSX; styles .al-* in preview.css): play sessions and unlocks as days,
// newest first, a game once a day with its art. Used by the consoles' Activity tabs, the Activity page and the hub.
//   buildDays({ un, sess, done })  → [{ day, rows: [{ p, g, un, sess, loose, min, end, tag }], min, un }]
//   ActivityLog({ days, mode, … }) mode 'all' (consoles), 'play', 'un', 'hub' (a short list, a row opens the game)
//   PastYear({ … })                the year's numbers, streaks and heatmap, folded over the log (open beside it on desktop)
//   Fortnight, Month30             the last 14 / 30 days as bars; a tap on one shows that day only (DayChip clears it)
import { createElement as h, Fragment, useState, useMemo } from 'react';
import { useBatch, BatchMeter } from './batch.js';
import { tierText, tierOf, fmtMin } from './sheet-extras.js';
import { computeStreak, yearOf, useSummaryOpen } from './activity-ui.js';
import { dayKey, todayKey, addDays, keyToDate, fmtClock, fmtDayKey, splitByDay } from './time.js';
import { COLOR, ROOT, Icon, num, Tags, gone, useAsync, WidePic, BLUE, GOLD } from './preview-kit.js';

const GRACE = 5 * 6e4;     // an unlock this close to a session belongs to it
const RUN = 3;             // days in a row from which a game's days are drawn as one run
const dm = { day: 'numeric', month: 'short' };
const pctTxt = p => p < 1 ? '<1%' : `${Math.round(p)}%`;
const uns = n => `${num(n)} unlock${n === 1 ? '' : 's'}`;

// un: [{ p, g, t (ms), a, name, icon?, desc?, r?, pts? }], sess: [{ p, g, a, b (ms), min, approx }], done: loadDone()'s map.
// A session past midnight counts on each day by the share played on it
export function buildDays({ un = [], sess = [], done }) {
  const m = new Map(), at = (day, p, g) => { const k = `${day}|${p}:${g}`; if (!m.has(k)) m.set(k, { key: k, day, p, g, id: `${p}:${g}`, un: [], sess: [], loose: [], min: 0, end: 0 }); return m.get(k); };
  for (const s of sess) { const parts = splitByDay(s.a, s.b), span = parts.reduce((n, x) => n + x.ms, 0);
    for (const x of parts) { const r = at(x.key, s.p, s.g), min = span ? s.min * x.ms / span : s.min, last = x.key === dayKey(s.b) ? s.b : keyToDate(addDays(x.key, 1)).getTime() - 1;
      r.sess.push({ ...s, min, un: [] }); r.min += min; r.end = Math.max(r.end, last); } }
  for (const u of [...un].sort((a, b) => b.t - a.t)) { const r = at(dayKey(new Date(u.t)), u.p, u.g); r.un.push(u); r.end = Math.max(r.end, u.t); (r.sess.find(s => u.t >= s.a - GRACE && u.t <= s.b + GRACE)?.un ?? r.loose).push(u); }
  const days = new Map();
  for (const r of m.values()) { if (!r.un.length && r.min < 1) continue;
    r.sess.sort((a, b) => b.b - a.b); r.tag = done?.get(r.id)?.[r.day];
    if (!days.has(r.day)) days.set(r.day, { day: r.day, rows: [], min: 0, un: 0 });
    const d = days.get(r.day); d.rows.push(r); d.min += r.min; d.un += r.un.length; }
  return [...days.values()].map(d => (d.rows.sort((a, b) => b.end - a.end), d)).sort((a, b) => b.day.localeCompare(a.day));
}

// ── Small pieces ────────────────────────────────────────────────────────────
const range = (s, day) => `${s.approx ? '≈ ' : ''}${dayKey(new Date(s.a)) !== day ? `${new Date(s.a).toLocaleDateString('en-GB', { weekday: 'short' })} ` : ''}${fmtClock(s.a)}–${fmtClock(s.b)}`;
// When the row's unlocks came, for a day with no session: one time, or first–last
const unRange = un => { const a = fmtClock(un.at(-1).t), b = fmtClock(un[0].t); return a === b ? b : `${a}–${b}`; };
const Badges = ({ un, n, cls = '' }) => h('span', { className: `al-bd ${cls}` }, un.slice(0, n).map(u => h('img', { key: `${u.a}-${u.t}`, src: u.icon, alt: '', title: u.name, loading: 'lazy', className: u.p === 'ra' ? 'px' : '', onError: gone })), un.length > n && h('i', null, `+${un.length - n}`));
const Fold = ({ open, on, children, cls = '' }) => h('button', { className: `al-fold ${cls}`, 'aria-expanded': open, onClick: on }, children, h(Icon, { n: open ? 'up' : 'down', s: 13 }));
const Unlocks = ({ un }) => un.map(u => { const c = tierText(tierOf(u.r)); return h('div', { key: `${u.a}-${u.t}`, className: 'al-u' }, h('img', { src: u.icon, alt: '', loading: 'lazy', className: u.p === 'ra' ? 'px' : '', onError: gone }),
  h('p', null, h('b', null, u.name), u.desc && u.desc !== u.name && h('small', null, u.desc)), h('span', null, h('b', { style: { color: u.r != null ? c : GOLD } }, u.r != null ? pctTxt(u.r) : u.pts ? `${u.pts} pt` : ''), h('small', null, fmtClock(u.t)))); });
// Unlocks as rows: all of up to 4 (desktop, two columns: 5), else 3 (4) and the rest as small badges that open them
function UnlockRows({ un, wide }) {
  const N = wide ? 4 : 3, [open, setOpen] = useState(false), cut = !open && un.length > N + 1;
  return h('div', { className: 'al-ul' }, h(Unlocks, { un: cut ? un.slice(0, N) : un }), (cut || open) && h('button', { className: 'al-mo', 'aria-expanded': open, onClick: () => setOpen(!open) }, cut && un.slice(N, N + 6).map(u => h('img', { key: u.a, src: u.icon, alt: '', loading: 'lazy', onError: gone })),
    h('span', null, cut ? `${un.length - N} more` : 'Show less', h(Icon, { n: cut ? 'down' : 'up', s: 13 }))));
}
// A game's sessions on one day: a line in its platform's colour with a dot each, filled when it has unlocks
const Sessions = ({ r }) => h('div', { className: 'al-se anim-fade' }, r.sess.map((s, i) => h('div', { key: i, className: s.un.length ? 'u' : '' }, h('span', { className: 't' }, range(s, r.day)), h(Badges, { un: s.un, n: 4 }), h('b', null, fmtMin(s.min)))));

// ── One game on one day ─────────────────────────────────────────────────────
function Row({ r, mode, game, mixed, wide, badges }) {
  const g = game(r.p, r.g), [openS, setS] = useState(false), [openU, setU] = useState(false), play = mode === 'play', hub = mode === 'hub', all = mode === 'all';
  const un = useAsync(r.un.some(u => !u.icon) ? r.key : null, () => badges(r.un)) ?? r.un, n = un.length, many = r.sess.length > 1;
  // On a phone one badge goes beside the name, more get a strip of their own; the hub and desktop keep them beside it
  const side = !play && mode !== 'un' && n > 0 && !openU && (hub || wide || n === 1), max = wide ? 6 : hub && n > 2 ? 1 : 2;
  const time = many ? h(Fold, { open: openS, on: () => setS(!openS) }, `${r.sess.length} sessions`) : r.sess.length ? h('span', null, range(r.sess[0], r.day)) : n > 0 && h('span', null, unRange(un));
  const count = n > 0 && (all && n > 1 ? h(Fold, { cls: 'n', open: openU, on: () => setU(!openU) }, uns(n)) : h('span', { className: 'n' }, uns(n)));
  const facts = (hub ? [r.min >= 1 && h('span', null, h('b', null, fmtMin(r.min)), ' played'), count] : play ? [time, count] : mode === 'un' ? [h('span', null, unRange(un)), count]
    : [time, r.min >= 1 && h('b', null, fmtMin(r.min)), count]).filter(Boolean);
  const link = { onClick: g.open, 'aria-label': g.full ?? g.name };
  const kids = [
    hub ? h(WidePic, { key: 'p', g, cls: 'al-pic' }) : h('button', { key: 'p', className: 'al-pic press', tabIndex: -1, ...link }, h(WidePic, { g })),
    h('div', { key: 't', className: 'al-tx' }, h('div', { className: 'al-nm' }, h(hub ? 'b' : 'button', hub ? null : link, g.name, g.tags?.length ? h(Tags, { tags: g.tags }) : null), r.tag && h('u', { className: r.tag[1] }, r.tag[0])), g.sub && h('em', null, g.sub),
      h('div', { className: 'al-fa' }, mixed && h('img', { src: `${ROOT}assets/icon-${r.p}.png`, alt: '' }), facts.map((f, i) => h(Fragment, { key: i }, i > 0 && h('i', null, '·'), f)))),
    side ? h(Badges, { key: 's', un, n: max }) : play ? h('strong', { key: 's' }, fmtMin(r.min)) : null,
    play && h('div', { key: 'k', className: 'al-tk' }, r.sess.map((s, i) => { const t0 = keyToDate(r.day).getTime(), t1 = keyToDate(addDays(r.day, 1)).getTime(), a = Math.max(s.a, t0), b = Math.min(s.b, t1), W = t1 - t0; return h('i', { key: i, style: { left: `${(a - t0) / W * 100}%`, width: `${Math.max(1.2, (b - a) / W * 100)}%` } }); })),
    !hub && openS && mode !== 'un' && h(Sessions, { key: 'l', r }),
    all && n > 1 && !side && !openU && h('button', { key: 'b', className: 'al-st', onClick: () => setU(true), 'aria-label': `Show the ${uns(n)}` }, h(Badges, { un, n: n > 8 ? 7 : 8 })),
    all && openU && h('div', { key: 'o', className: 'al-ul anim-fade' }, h(Unlocks, { un })),
    mode === 'un' && h(BySession, { key: 'u', r, un, wide }),
  ];
  return hub ? h('button', { className: 'al-gr', style: { '--p': COLOR[r.p] }, ...link }, kids) : h('div', { className: 'al-gr', style: { '--p': COLOR[r.p] } }, kids);
}
// The Unlocks view: the day's unlocks of a game, split by session when they came in more than one
function BySession({ r, un, wide }) {
  const l = r.sess.filter(s => s.un.length), cut = l.length + (r.loose.length ? 1 : 0);
  if (cut < 2) return h(UnlockRows, { un, wide });
  const head = (t, m, n) => h('div', { className: 'al-sh' }, h('b', null, t), m && h('span', null, m), h('em', null, uns(n)));
  return h('div', { className: 'al-by' }, l.map((s, i) => h(Fragment, { key: i }, head(range(s, r.day), fmtMin(s.min), s.un.length), h(UnlockRows, { un: s.un, wide }))),
    r.loose.length > 0 && h(Fragment, null, head(unRange(r.loose), null, r.loose.length), h(UnlockRows, { un: r.loose, wide })));
}

// ── The same game day after day ─────────────────────────────────────────────
// Its art once, on the newest day, then a line per day down one vertical line. Longest runs first; a day belongs to one run
function runsOf(days) {
  const by = {}; days.forEach((d, i) => d.rows.forEach(r => (by[r.id] ??= []).push(i)));
  const runs = [];
  for (const [id, l] of Object.entries(by)) { let from = 0; for (let i = 1; i <= l.length; i++) if (i === l.length || l[i] !== l[i - 1] + 1 || days[l[i]].day !== addDays(days[l[i - 1]].day, -1)) { if (i - from >= RUN) runs.push({ id, a: l[from], b: l[i - 1] }); from = i; } }
  const of = Array(days.length).fill(null);
  for (const r of runs.sort((x, y) => (y.b - y.a) - (x.b - x.a) || x.a - y.a)) { if (of.slice(r.a, r.b + 1).some(Boolean)) continue;
    const l = days.slice(r.a, r.b + 1).map(d => d.rows.find(x => x.id === r.id));
    for (let i = r.a; i <= r.b; i++) of[i] = { ...r, i, n: l.length, min: l.reduce((n, x) => n + x.min, 0), un: l.reduce((n, x) => n + x.un.length, 0) }; }
  return of;
}
const RunHead = ({ run, r, game, mixed }) => { const g = game(r.p, r.g), link = { onClick: g.open, 'aria-label': g.full ?? g.name };
  return h('div', { className: 'al-gr', style: { '--p': COLOR[r.p] } }, h('button', { className: 'al-pic press', tabIndex: -1, ...link }, h(WidePic, { g })),
    h('div', { className: 'al-tx' }, h('div', { className: 'al-nm' }, h('button', link, g.name, g.tags?.length ? h(Tags, { tags: g.tags }) : null)), g.sub && h('em', null, g.sub),
      h('div', { className: 'al-fa' }, mixed && h('img', { src: `${ROOT}assets/icon-${r.p}.png`, alt: '' }), run.min >= 1 && h('b', null, fmtMin(run.min)), run.min >= 1 && run.un > 0 && h('i', null, '·'), run.un > 0 && h('span', { className: 'n' }, uns(run.un))),
      h('span', { className: 'al-run' }, `${run.n} days in a row`))); };
function RunLine({ r, mode, badges }) {
  const [openS, setS] = useState(false), [openU, setU] = useState(false), un = useAsync(r.un.some(u => !u.icon) ? r.key : null, () => badges(r.un)) ?? r.un, all = mode === 'all';
  return h(Fragment, null, h('div', { className: `al-sl${un.length ? ' u' : ''}` }, r.sess.length > 1 ? h(Fold, { open: openS, on: () => setS(!openS) }, `${r.sess.length} sessions`) : h('span', { className: 't' }, r.sess.length ? range(r.sess[0], r.day) : unRange(un)),
    un.length > 0 && (all ? h('button', { className: 'al-sb', 'aria-expanded': openU, 'aria-label': uns(un.length), onClick: () => setU(!openU) }, h(Badges, { un, n: 3 })) : h(Badges, { un, n: 3 })), r.tag && h('u', { className: r.tag[1] }, r.tag[0]), r.min >= 1 && h('b', null, fmtMin(r.min))),
    openS && h('div', { className: 'al-in' }, h(Sessions, { r })), openU && h('div', { className: 'al-in al-ul anim-fade' }, h(Unlocks, { un })));
}

// ── The log ─────────────────────────────────────────────────────────────────
// game(p, id): a game of preview-kit.js with its `open`; mixed: several platforms, so each row says which; badges: fills in the
// icons a history unlock lacks; day: the one day picked in a chart above
export function ActivityLog({ days, mode, game, mixed, wide, badges = l => Promise.resolve(l), day = null, id = '' }) {
  const SIZE = 24, [limit, more] = useBatch(`${id}-${mode}-${day}`, SIZE), hub = mode === 'hub';
  const list = useMemo(() => days.map(d => { const rows = d.rows.filter(r => mode === 'play' ? r.min >= 1 : mode !== 'un' || r.un.length); return rows.length === d.rows.length ? d : rows.length && { ...d, rows, min: rows.reduce((n, r) => n + r.min, 0) }; }).filter(d => d && (!day || d.day === day)), [days, mode, day]);
  const months = useMemo(() => { const m = []; for (const d of list) { const k = d.day.slice(0, 7); if (m.at(-1)?.k !== k) m.push({ k, days: [], min: 0, un: 0 }); const x = m.at(-1); x.days.push(d); x.min += d.min; x.un += d.un; }
    for (const x of m) x.run = mode === 'all' || mode === 'play' ? runsOf(x.days) : []; return m; }, [list, mode]);
  const today = todayKey(), p = { mode, game, mixed, wide, badges }; let left = limit;
  if (!list.length) return h('div', { className: 'cp-empty' }, mode === 'play' ? 'No play sessions here' : mode === 'un' ? 'No unlocks here' : 'Nothing here yet');
  return h('div', { className: `al ${mode}${wide ? ' w' : ''}` }, months.map(m => { const l = m.days.slice(0, Math.max(0, left)); left -= m.days.length; if (!l.length) return null;
    return h('section', { key: m.k }, !hub && h('header', null, h('b', null, keyToDate(`${m.k}-01`).toLocaleDateString('en-GB', m.k.slice(0, 4) === today.slice(0, 4) ? { month: 'long' } : { month: 'long', year: 'numeric' })),
      mode === 'play' && h('p', null, ['', '06', '12', '18', '24'].map((x, i) => h('s', { key: i }, x))),
      h('span', null, mode !== 'un' && m.min >= 1 && h('b', null, mode === 'play' && m.min >= 60 ? `${num(m.min / 60)}h` : fmtMin(m.min)), mode === 'all' && m.min >= 1 && m.un > 0 && ' · ', mode !== 'play' && m.un > 0 && h(Fragment, null, h('b', { className: 'n' }, num(m.un)), m.un === 1 ? ' unlock' : ' unlocks'))),
    l.map((d, i) => { const run = m.run[i], date = keyToDate(d.day), mine = run && d.rows.find(r => r.id === run.id), first = run && i === run.a;
      return h('div', { key: d.day, className: `al-dy${d.day === today ? ' td' : ''}${run ? ` run${first ? ' x' : ''}${i === run.b ? ' z' : ''}` : ''}${i && m.run[i - 1] && m.run[i - 1].b === i - 1 ? ' nx' : ''}`, style: run ? { '--p': COLOR[mine.p] } : undefined },
        h('div', { className: 'al-dn' }, h('span', null, h('b', null, date.getDate()), h('small', null, d.day === today ? 'Today' : date.toLocaleDateString('en-GB', { weekday: 'short' })))),
        h('div', { className: 'al-rs' }, run && h('div', { className: 'al-rn' }, first && h(RunHead, { run, r: mine, game, mixed }), h(RunLine, { r: mine, mode, badges })), d.rows.map(r => r !== mine && h(Row, { key: r.key, r, ...p })))); })); }),
    !hub && list.length > SIZE && h(BatchMeter, { shown: Math.min(limit, list.length), total: list.length, onMore: more }));
}
export const LogSkeleton = ({ n = 5 }) => h('div', { className: 'al' }, Array.from({ length: n }, (_, i) => h('div', { key: i, className: 'al-dy' }, h('div', { className: 'al-dn' }, h('span', { className: 'shimmer', style: { height: 30, width: 28, margin: '0 auto' } })), h('div', { className: 'al-rs' }, h('div', { className: 'al-gr' }, h('span', { className: 'cp-wide al-pic shimmer' }), h('div', null, h('div', { className: 'shimmer', style: { height: 13, width: '70%', marginBottom: 8 } }), h('div', { className: 'shimmer', style: { height: 10, width: '45%' } })))))));

// ── The year ────────────────────────────────────────────────────────────────
export const heatOf = days => { const m = {}; for (const d of days) if (d.un) m[d.day] = { count: d.un, points: d.rows.reduce((n, r) => n + r.un.reduce((a, u) => a + (u.pts ?? 0), 0), 0) }; return m; };
const LV = ['#0f151c', '#24506e', '#3f86b3', BLUE, GOLD];
// 53 weeks in two halves, so nothing scrolls sideways; a tap on a square picks its day
function YearMap({ heat, best, fmt, sel, onSel }) {
  const today = todayKey(), from = addDays(today, -364);
  const { weeks, level } = useMemo(() => { const days = Array.from({ length: 365 }, (_, i) => addDays(from, i)), cells = [...Array((keyToDate(from).getDay() + 6) % 7).fill(null), ...days], w = []; for (let i = 0; i < cells.length; i += 7) w.push(cells.slice(i, i + 7));
    const v = days.map(d => heat[d]?.count ?? 0).filter(Boolean).sort((a, b) => a - b), q = f => v[Math.min(v.length - 1, Math.floor(v.length * f))], a = q(.6), b = q(.9);
    return { weeks: w, level: (d, n) => !n ? 0 : d === best ? 4 : n >= b ? 3 : n >= a ? 2 : 1 }; }, [heat, today]);
  const mon = c => keyToDate(c.find(Boolean)).toLocaleDateString('en-GB', { month: 'short' }), half = Math.ceil(weeks.length / 2);
  const pick = e => { const k = e.target.dataset?.k; if (k && heat[k]) onSel(sel === k ? null : k); };
  return [weeks.slice(0, half), weeks.slice(half)].map((w, j) => { let m = ''; return h('div', { key: j, className: 'al-hm' },
    h('div', { className: 'ml' }, w.map((c, i) => { const n = mon(c), soon = i === 0 && w.slice(1, 3).some(x => mon(x) !== n), l = n !== m && i < w.length - 1 && !soon ? n : ''; m = n; return h('span', { key: i }, l); })),
    h('div', { className: 'gd', onClick: pick }, w.flatMap((c, i) => Array.from({ length: 7 }, (_, k) => { const d = c[k], n = heat[d]?.count ?? 0; return h('i', { key: `${i}-${k}`, 'data-k': d || undefined, title: d ? `${fmtDayKey(d, dm)} · ${fmt(n)}` : undefined, className: `${!d ? 'no' : n ? 'on' : ''}${d === today ? ' now' : ''}${d && d === sel ? ' sel' : ''}`, style: d ? { background: LV[level(d, n)] } : undefined }); })))); });
}
// heat: { day: { count, points? } }; line: what the folded line says, [[value, word, colour]]; nums: the numbers inside;
// min: what a day needs to count for the streak; fmt: a day's count in words; side: beside the log (desktop), always open
export function PastYear({ heat, line, nums, min = 1, fmt, sel, onSel, side }) {
  const [on, toggle] = useSummaryOpen(), open = side || on, { best } = useMemo(() => yearOf(heat), [heat]), sk = useMemo(() => computeStreak(heat, min), [heat, min]), d = n => `${n} day${n === 1 ? '' : 's'}`;
  if (!best) return null;
  return h('section', { className: `al-py${open ? ' open' : ''}${side ? ' side' : ''}` },
    !side && h('button', { className: 'q', onClick: toggle, 'aria-expanded': open }, h('span', null, 'Past year'), line.map(([v, w, c], i) => h('span', { key: w }, i > 0 && '· ', h('b', { style: c ? { color: c } : undefined }, v), ` ${w}`)), h('em', null, open ? 'Less' : '', h(Icon, { n: open ? 'up' : 'down', s: 14 }))),
    open && h('div', { className: `in${side ? '' : ' anim-fade'}` },
      h('div', { className: 'cp-n3' }, [...nums, [fmt(best.count, true), `Best day, ${fmtDayKey(best.key, dm)}`, '#fff']].map(([v, l, c]) => h('div', { key: l }, h('b', { style: { color: c } }, v), h('small', null, l)))),
      h('div', { className: 'cp-n3 sk' }, h('div', null, h('b', { style: { color: sk.current ? GOLD : '#7d8a96' } }, sk.current ? d(sk.current) : 'None'), h('small', null, 'Current streak')),
        sk.longestStart && h('div', null, h('b', null, d(sk.longest)), h('small', null, `Best streak, ${fmtDayKey(sk.longestStart, dm)} – ${fmtDayKey(sk.longestEnd, dm)}`))),
      h(YearMap, { heat, best: best.key, fmt, sel, onSel }),
      h('div', { className: 'al-lg' }, 'Less', LV.map(c => h('i', { key: c, style: { background: c } })), 'Best day')));
}

// The last 14 days as bars with their weekday; the running streak in gold. A tap picks the day
export function Fortnight({ heat, min = 1, fmt, sel, onSel, H = 62 }) {
  const sk = computeStreak(heat, min), days = sk.last14, v = days.map(d => heat[d.key]?.count ?? 0), M = Math.max(1, ...v), run = new Set(); let k = 13; if (!days[k].active) k--; while (k >= 0 && days[k].active) run.add(days[k--].key);
  return h('div', { className: 'al-14' }, days.map((d, i) => h('button', { key: d.key, disabled: !v[i], 'aria-pressed': sel === d.key, title: `${fmtDayKey(d.key, dm)} · ${fmt(v[i])}`, onClick: () => onSel(sel === d.key ? null : d.key), className: `${run.has(d.key) ? 'g' : ''}${d.isToday ? ' t' : ''}${sel === d.key ? ' sel' : ''}` },
    h('i', { className: v[i] ? '' : 'z', style: { height: v[i] ? 8 + v[i] / M * H : 3 } }), h('small', null, keyToDate(d.key).toLocaleDateString('en-GB', { weekday: 'narrow' })))));
}
// The last 30 days as bars with their counts on top (the consoles)
export function Month30({ heat, fmt, sel, onSel }) {
  const today = todayKey(), d = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)), v = d.map(k => heat[k]?.count ?? 0), M = Math.max(1, ...v);
  return h('div', { className: 'cp-card al-30' }, h('div', null, d.map((k, i) => h('button', { key: k, disabled: !v[i], 'aria-pressed': sel === k, title: `${fmtDayKey(k, dm)} · ${fmt(v[i])}`, onClick: () => onSel(sel === k ? null : k), className: `${v[i] ? 'on' : ''}${i === 29 ? ' now' : ''}${sel === k ? ' sel' : ''}` }, v[i] > 0 && h('small', null, v[i]), h('i', { style: { height: v[i] ? 6 + v[i] / M * 50 : 3 } })))),
    h('p', null, h('span', null, fmtDayKey(d[0], dm)), h('span', null, 'Today')));
}
// The picked day, as the chip that clears it
export const DayChip = ({ day, on }) => day && h('button', { className: 'fchip on al-chip anim-fade', onClick: on, 'aria-label': 'Show every day' }, fmtDayKey(day, dm), h(Icon, { n: 'x', s: 12 }));
