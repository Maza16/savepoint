// Extra pieces of a game's sheet, shared by every game sheet (the shared sheet in game-sheet.js, the RA,
// Steam and Xbox profile sheets, the Series page's): no JSX, React.createElement like game-sheet.js;
// styles are the .sx-* block in ui.css. Each page maps its own achievements to one shape and passes them in:
//   useSheetExtras({ p, id, achs, norm, done, beaten })  → x, everything below reads it
//     norm(a) = { key, name, unlocked, at (ms), pct (global % or null), type? (RA) }
//     beaten  = { at (ms) | null, name | null } when the game is beaten (Steam / Xbox beaten.json, RA's award)
//   moreStats(x, { idle })  the header card's second row (sessions, average session, pace, days idle)
//   SeriesRow               the series (or sub-series) the game is in, under the header (series-games.json)
//   SheetList               the scrolling part: How it went, Rarity, Sessions, then what's left (easiest
//                           first) and the unlocks (newest first, First unlock / Beaten marks); the page
//                           draws each achievement row itself through renderRow(a, { mark, left, tier })
// Play sessions come from data/{ra,steam}/playtime/{YYYY}.json (the log starts in 2026; Xbox has none),
// fetched once per page when the first sheet opens (~5 KB a year compressed).
import React, { useState, useEffect, useMemo } from 'react';
import { toMs, dayKey, addDays, keyToDate, splitByDay, fmtClock } from './time.js';
import { statusPills, previewOn } from './sheet.js';

const h = React.createElement;
const ROOT = new URL('../', import.meta.url).href;
const once = {};
const getJson = path => once[path] ??= fetch(ROOT + path).then(r => r.ok ? r.json() : null).catch(() => null);

// Playtime logging started in 2026 (same as PLAYTIME_FIRST_YEAR in analytics/app.js)
const LOG_FIRST_YEAR = 2026;
const GOLD = '#e5b143', SILVER = '#b8c4ce', BLUE = '#66c0f4';
const LEFT_SHOWN = 10;      // What's left: the easiest 10, then "Show all"
const SESSIONS_SHOWN = 8;   // Sessions: the newest 8, then "Show all"
const UNL_SHOWN = 10;       // Unlocked (All filter): the newest 10, then "Show all"; the Unlocked filter shows every one
const WEEKS = 13;
const SLACK = 2 * 60000;    // an unlock this close to a session's ends counts in it

// The five rarity tiers, as everywhere else (analytics/utils.js RARITY_TIERS, Activity, Completions)
export const TIERS = [
    { id: 'ultra',    label: 'Ultra rare', max: 5,        color: '#e5b143' },
    { id: 'very',     label: 'Very rare',  max: 10,       color: '#c8901a' },
    { id: 'rare',     label: 'Rare',       max: 25,       color: '#66c0f4' },
    { id: 'uncommon', label: 'Uncommon',   max: 50,       color: '#8f98a0' },
    { id: 'common',   label: 'Common',     max: Infinity, color: '#546270' },
];
export const tierOf = pct => pct == null || isNaN(pct) ? null : TIERS.find(t => pct < t.max);
// Text in a tier's colour: Common's muted grey is too dark for small text
export const tierText = t => !t ? '#546270' : t.id === 'common' ? '#8f98a0' : t.color;
export const pctLabel = p => p < 0.1 ? '<0.1' : String(+p.toFixed(1));
const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;

export const fmtMin = m => { m = Math.round(m); return m < 60 ? `${m}m` : `${Math.floor(m / 60).toLocaleString()}h${m % 60 ? ` ${m % 60}m` : ''}`; };
// Same rule as the share cards (took() in share-cards.js): days, then months, then years
const took = d => d < 60 ? [d, d === 1 ? 'day' : 'days'] : d < 730 ? [Math.round(d / 30.4), 'months'] : [Math.round(d / 365), 'years'];
const fmtDay = (ms, year = true) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
const thisYear = ms => new Date(ms).getFullYear() === new Date().getFullYear();
const dayGap = (a, b) => Math.round((keyToDate(dayKey(b)) - keyToDate(dayKey(a))) / 86400000);

// Icons (inline: the mock's marks; Lucide 0.263 has no medal that reads at 9px)
const P = {
    medal: [['path', { d: 'M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15' }], ['path', { d: 'M11 12 5.12 2.2' }], ['path', { d: 'm13 12 5.88-9.8' }], ['path', { d: 'M8 7h8' }], ['circle', { cx: 12, cy: 17, r: 5 }]],
    star:  [['path', { d: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z', fill: 'currentColor', stroke: 'none' }]],
    lib:   [['path', { d: 'm16 6 4 14' }], ['path', { d: 'M12 6v14' }], ['path', { d: 'M8 8v12' }], ['path', { d: 'M4 4v16' }]],
    clock: [['circle', { cx: 12, cy: 12, r: 10 }], ['path', { d: 'M12 6v6l4 2' }]],
    down:  [['path', { d: 'M12 5v14' }], ['path', { d: 'm19 12-7 7-7-7' }]],
    chev:  [['path', { d: 'm6 9 6 6 6-6' }]],
    right: [['path', { d: 'm9 18 6-6-6-6' }]],
    lock:  [['rect', { x: 3, y: 11, width: 18, height: 11, rx: 2 }], ['path', { d: 'M7 11V7a5 5 0 0 1 10 0v4' }]],
};
const Icon = ({ name, size = 12, sw = 2.2, className }) => h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, className },
    ...P[name].map(([t, a], i) => h(t, { key: i, ...a })));

// Late header pieces (series row, the second stats row) wait for the sheet's opening slide to end
// (--sheet-up, 358ms): nothing in the header may animate while the panel moves (it blinked on Android)
const OPEN_MS = 380;
const useAfterOpen = () => {
    const [ok, setOk] = useState(false);
    useEffect(() => { const t = setTimeout(() => setOk(true), OPEN_MS); return () => clearTimeout(t); }, []);
    return ok;
};

// This game's play sessions, oldest first: { sessions: [{ start, end, minutes }], from } (`from` = the
// platform's first logged session, where the log starts). null while loading; Xbox: no sessions
export function usePlayLog(p, id) {
    const none = p !== 'ra' && p !== 'steam';
    const [log, setLog] = useState(none ? { sessions: [], from: null, none: true } : null);
    useEffect(() => {
        if (none || id == null) return;
        let live = true;
        const years = [];
        for (let y = LOG_FIRST_YEAR; y <= new Date().getUTCFullYear(); y++) years.push(y);
        Promise.all(years.map(y => getJson(`data/${p}/playtime/${y}.json`))).then(files => {
            if (!live) return;
            let from = Infinity;
            const sessions = [];
            for (const f of files) for (const s of f?.sessions ?? []) {
                const end = toMs(s.end), start = toMs(s.start) || end - s.minutes * 60000;
                if (start < from) from = start;
                if (String(s.gameId) === String(id)) sessions.push({ start, end, minutes: s.minutes });
            }
            sessions.sort((a, b) => a.end - b.end);
            setLog({ sessions, from: Number.isFinite(from) ? from : null });
        });
        return () => { live = false; };
    }, [p, id]);
    return log;
}

const nameKey = s => (s ?? '').replace(/^"|"$/g, '').trim().toLowerCase();

// First unlock, the unlock that beat the game, and the finish (Mastered / Perfect / Completed, else beaten)
function gameFacts(list, done, beaten) {
    const unl = list.filter(a => a.unlocked && a.at).sort((a, b) => a.at - b.at);
    const first = unl[0] ?? null;
    let beat = null;
    if (beaten && unl.length) {
        const near = l => !l.length ? null : beaten.at ? l.reduce((b, a) => Math.abs(a.at - beaten.at) < Math.abs(b.at - beaten.at) ? a : b) : l[0];
        beat = near(unl.filter(a => beaten.name && nameKey(a.name) === nameKey(beaten.name)))   // the win condition by name
            ?? near(unl.filter(a => a.type === 'win_condition'))                                // RA marks it in the set
            ?? (beaten.at ? near(unl.filter(a => Math.abs(a.at - beaten.at) < 5 * 60000)) : null);
    }
    const beatAt = beaten ? (beaten.at || beat?.at || 0) : 0;
    let finish = null;
    if (first && done) {
        const rated = unl.filter(a => a.pct != null);
        const rarest = rated.length ? rated.reduce((b, a) => a.pct < b.pct ? a : b) : null;
        finish = { kind: 'done', at: unl[unl.length - 1].at, close: rarest };
    } else if (first && beatAt) {
        finish = { kind: 'beaten', at: beatAt, close: beat ?? (beaten.name ? { name: beaten.name } : null) };
    }
    return { unl, first, beat, beatAt, finish };
}

// One call per sheet: the play log, the achievements in one shape, the facts above
export function useSheetExtras({ p, id, achs, norm, done = false, beaten = null }) {
    const log = usePlayLog(p, id);
    const opened = useAfterOpen();
    const list = useMemo(() => (achs ?? []).map(a => ({ ...norm(a), src: a })), [achs]);
    const facts = useMemo(() => gameFacts(list, done, beaten), [list, done, beaten?.at, beaten?.name]);
    return { p, id, log, list, facts, opened, done };
}

// The header card's second row: sessions, average session, minutes per unlock (logged time over the
// unlocks since the game's first logged session) and days idle (`idle`: only where the header doesn't
// already show Last played; never on a finished game). Values that don't exist are left out
export function moreStats(x, { idle = true } = {}) {
    if (!x.opened || !x.log) return [];
    const s = x.log.sessions, out = [];
    if (s.length) {
        const total = s.reduce((n, v) => n + v.minutes, 0);
        out.push({ value: s.length.toLocaleString(), label: s.length === 1 ? 'session' : 'sessions' });
        out.push({ value: fmtMin(total / s.length), label: 'avg session' });
        const since = s[0].start - SLACK, earned = x.facts.unl.filter(a => a.at >= since).length;
        if (earned > 0) out.push({ value: fmtMin(total / earned), label: 'per unlock', color: BLUE });
    }
    if (idle && !x.done) {
        const last = Math.max(s.length ? s[s.length - 1].end : 0, x.facts.unl.length ? x.facts.unl[x.facts.unl.length - 1].at : 0);
        if (last && Date.now() - last >= 86400000) {
            const d = Math.floor((Date.now() - last) / 86400000);
            out.push({ value: d < 7 ? `${d}d` : d < 30 ? `${Math.floor(d / 7)}w` : d < 365 ? `${Math.floor(d / 30)}mo` : `${Math.floor(d / 365)}y`, label: 'idle' });
        }
    }
    // four don't fit a phone with the long label
    if (out.length > 3) for (const o of out) if (o.label === 'avg session') o.label = 'avg';
    return out.slice(0, 4);
}

// ── Series row (under the header) ────────────────────────────────────────────────
// The game's series from data/hub/series-games.json; in a sub-series, its name after the series' and the
// count and status pills of the sub-series' games. Links to the Series page (?open=, &sub=)
const seriesCounts = games => {
    let done = 0, beaten = 0, started = 0;
    for (const g of games) {
        const hasAch = g.total > 0, d = hasAch && g.unlocked >= g.total, s = hasAch && g.unlocked > 0 && !d;
        if (d) done++; else if (s && g.beaten) beaten++; else if (s) started++;
    }
    return { total: games.length, done, beaten, started };
};
export function SeriesRow({ p, id }) {
    const opened = useAfterOpen();
    const [hit, setHit] = useState(null);
    useEffect(() => {
        let live = true;
        const key = `${p}:${id}`;
        getJson('data/hub/series-games.json').then(d => {
            if (!live) return;
            const se = d?.series?.find(s => s.games?.some(g => g.key === key));
            if (!se) return setHit(false);
            const grp = se.groups?.find(g => g.keys?.includes(key));
            const games = grp ? se.games.filter(g => grp.keys.includes(g.key)) : se.games;
            setHit({ id: se.id, name: se.name, group: grp ? { id: grp.id, name: grp.name } : null, ...seriesCounts(games) });
        });
        return () => { live = false; };
    }, [p, id]);
    if (!hit || !opened) return null;
    const href = `${ROOT}series/?open=${encodeURIComponent(hit.id)}${hit.group ? `&sub=${encodeURIComponent(hit.group.id)}` : ''}`;
    return h('a', { href, className: 'sx-ser anim-fade', 'aria-label': `Series: ${hit.name}${hit.group ? `, ${hit.group.name}` : ''}` },
        h(Icon, { name: 'lib', size: 14 }),
        h('span', { className: 'sx-ser-nm' },
            h('span', { className: 's' }, hit.name),
            hit.group && h('i', null, '›'),
            hit.group && h('em', null, hit.group.name)),
        h('span', { className: 'sx-ser-ct' }, `${hit.total} ${hit.total === 1 ? 'game' : 'games'}`),
        h('span', { className: 'sx-ser-pl' }, statusPills({ done: hit.done, beaten: hit.beaten, started: hit.started })),
        h(Icon, { name: 'right', size: 16, sw: 2, className: 'sx-ser-go' }));
}

// ── Section heading inside the list (bar, uppercase title, line) ────────────────────
const SecHead = ({ title, color, children }) => h('div', { className: 'sx-h' },
    h('span', { className: 'bar', style: { background: color } }), h('span', { className: 't' }, title), h('span', { className: 'ln' }), children);

// ── How it went (finished games) ─────────────────────────────────────────────────
// Start to finish (took()), the hours and sessions up to the finish when the whole span is in the play log, else lifetime
// playtime and days with unlocks (Xbox: no hours), and the span as a line: a tick per day with unlocks,
// the logged part in blue, a star (done) or medal (beaten) at the end
export function HowItWent({ x, lifetime, doneWord }) {
    const f = x.facts;
    if (!f.finish) return null;
    const { first, finish } = f, done = finish.kind === 'done', col = done ? GOLD : SILVER;
    const word = done ? doneWord : 'Beaten';
    const [n, unit] = took(Math.max(1, dayGap(first.at, finish.at) + 1));
    const upTo = f.unl.filter(a => a.at <= finish.at + 60000);
    const dayFirst = new Map();
    for (const a of upTo) { const k = dayKey(a.at); if (!dayFirst.has(k)) dayFirst.set(k, a.at); }
    const span = Math.max(1, finish.at - first.at);
    const X = t => Math.min(100, Math.max(0, ((t - first.at) / span) * 100));
    const log = x.log, xbox = !!log?.none;
    // Logged play up to the finish, the sessions before the first unlock included (a story game is often
    // played for hours before its first achievement). Only shown when the log covers the whole span
    const toFinish = log ? log.sessions.filter(s => s.start <= finish.at) : [];
    const inSpan = toFinish.filter(s => s.end >= first.at);
    const whole = !!log && !xbox && log.from != null && first.at >= log.from && inSpan.length > 0;
    const sk = h('span', { className: 'shimmer sx-sk' });
    const cells = [[h(React.Fragment, null, n, h('small', null, unit)), `Start to ${word.toLowerCase()}`, '#fff']];
    if (!log) cells.push([sk, '\u00a0'], [sk, '\u00a0']);
    else if (whole) cells.push([fmtMin(toFinish.reduce((t, s) => t + s.minutes, 0)), `Played to ${word.toLowerCase()}`, BLUE], [toFinish.length, toFinish.length === 1 ? 'Session' : 'Sessions']);
    else {
        cells.push(lifetime > 0 && !xbox ? [fmtMin(lifetime), 'Played in total', BLUE] : [upTo.length, upTo.length === 1 ? 'Unlock' : 'Unlocks', BLUE]);
        cells.push([dayFirst.size, dayFirst.size === 1 ? 'Day with unlocks' : 'Days with unlocks']);
    }
    const logX = !whole && inSpan.length ? X(Math.min(...inSpan.map(s => s.start))) : null;
    const closeName = finish.close?.name?.replace(/^"|"$/g, '');
    return h('div', { className: 'sx-sec sx-how anim-fade' },
        h(SecHead, { title: 'How it went', color: col }),
        h('div', { className: 'sx-card' },
            h('div', { className: 'sx-band' }, cells.map(([v, l, c], i) => h('div', { key: i },
                h('b', { className: log || i === 0 ? 'anim-fade' : '', style: { color: c ?? '#c6d4df' } }, v), h('span', null, l)))),
            h('div', { className: 'sx-span' },
                h('div', { className: 'sx-ends' },
                    h('span', { className: 'l' }, fmtDay(first.at), h('small', null, 'First unlock')),
                    h('span', { className: 'r' }, h('small', null, word), h('b', null, fmtDay(finish.at)),
                        closeName && h('em', { style: { color: col } }, closeName))),
                h('div', { className: 'sx-tl' },
                    logX != null && h('span', { className: 'log', style: { left: `${logX}%` } }),
                    [...dayFirst.values()].map((t, i) => h('span', { key: i, className: 'tk', style: { left: `${X(t)}%` } })),
                    h('span', { className: 'end', style: { background: col } }, h(Icon, { name: done ? 'star' : 'medal', size: 11 }))),
                logX != null && h('div', { className: 'sx-key' },
                    h('span', null, h('i', { className: 'tk' }), 'Day with unlocks'),
                    h('span', null, h('i', { className: 'lg' }), 'Play logged')))));
}

// ── Rarity: the whole set as one bar in the five tiers, earned lit, the rest hatched ──
export function RarityBar({ x }) {
    const rated = x.list.filter(a => a.pct != null);
    if (!rated.length) return null;
    const tiers = [...TIERS].reverse().map(t => {
        const of = rated.filter(a => tierOf(a.pct) === t);
        return { ...t, n: of.length, e: of.filter(a => a.unlocked).length };
    }).filter(t => t.n > 0);
    const hatch = c => `repeating-linear-gradient(135deg, ${rgba(c, 0.55)} 0 2px, ${rgba(c, 0.14)} 2px 5px)`;
    return h('div', { className: 'sx-sec anim-fade' },
        h(SecHead, { title: 'Rarity', color: GOLD }),
        h('div', { className: 'sx-rar', role: 'img', 'aria-label': tiers.map(t => `${t.label} ${t.e} of ${t.n}`).join(', ') },
            tiers.map(t => h('span', { key: t.id, className: 'seg', style: { flex: t.n } },
                t.e > 0 && h('i', { style: { flex: t.e, background: t.color } }),
                t.n > t.e && h('i', { style: { flex: t.n - t.e, background: hatch(t.color) } })))),
        h('div', { className: 'sx-rkey' },
            tiers.map(t => h('span', { key: t.id }, h('i', { style: { background: t.color } }), t.label, h('span', { className: 'c' }, h('b', null, t.e), h('em', null, '/', t.n)))),
            h('span', { className: 'sp' }, h('i', { style: { background: '#8f98a0' } }), 'earned', h('i', { style: { background: hatch('#8f98a0'), marginLeft: 6 } }), 'left')));
}

// ── Sessions (a fold, closed by default) ──────────────────────────────────────────
// 13 weeks of play as bars (ending this week, or at the last session when that's older), then one row per
// session, newest first: date, clock, length, the unlocks in it as dots in their tier colour along its
// length, the session that beat the game marked
export function SessionsFold({ x }) {
    const [open, setOpen] = useState(false);
    const [all, setAll] = useState(false);
    const s = x.log?.sessions;
    const data = useMemo(() => {
        if (!s?.length) return null;
        const total = s.reduce((n, v) => n + v.minutes, 0);
        // unlocks per session (each counts once, in the first session around it)
        const used = new Set();
        const rows = s.map(v => {
            const un = x.facts.unl.filter(a => !used.has(a.key) && a.at >= v.start - SLACK && a.at <= v.end + SLACK);
            un.forEach(a => used.add(a.key));
            const len = Math.max(1, v.end - v.start);
            return { ...v, un, beat: !!x.facts.beatAt && x.facts.beatAt >= v.start - SLACK && x.facts.beatAt <= v.end + SLACK,
                dots: un.map(a => ({ key: a.key, x: Math.min(100, Math.max(0, ((a.at - v.start) / len) * 100)), tier: tierOf(a.pct), win: a.key === x.facts.beat?.key })) };
        }).reverse();
        // weeks: 7-day blocks back from the end day; minutes split at local midnight
        const today = dayKey(Date.now()), lastKey = dayKey(s[s.length - 1].end);
        const endKey = dayGap(s[s.length - 1].end, Date.now()) < WEEKS * 7 ? today : lastKey;
        const weeks = Array(WEEKS).fill(0);
        for (const v of s) {
            const parts = splitByDay(v.start, v.end), ms = parts.reduce((n, p) => n + p.ms, 0);
            for (const p of parts) {
                const ago = Math.round((keyToDate(endKey) - keyToDate(p.key)) / 86400000), w = WEEKS - 1 - Math.floor(ago / 7);
                if (w >= 0 && w < WEEKS && ago >= 0) weeks[w] += ms ? (v.minutes * p.ms) / ms : v.minutes;
            }
        }
        const startKey = addDays(endKey, -(WEEKS * 7 - 1));
        return { total, rows, weeks, from: fmtDay(keyToDate(startKey).getTime(), false), to: endKey === today ? 'This week' : fmtDay(keyToDate(endKey).getTime()) };
    }, [s, x.facts]);
    if (!data) return null;
    const mx = Math.max(...data.weeks), pk = data.weeks.indexOf(mx);
    const row = r => h('div', { key: r.end, className: `sx-srow ${r.beat ? 'beat' : ''}` },
        h('div', { className: 'sx-s1' },
            h('span', { className: 'dt' }, new Date(r.start).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(thisYear(r.start) ? {} : { year: 'numeric' }) })),
            h('span', { className: 'ck' }, `${fmtClock(r.start)}–${fmtClock(r.end)}`),
            r.beat && h(Mark, { kind: 'beaten' }),
            h('span', { className: 'sp' }),
            h('span', { className: 'ln' }, fmtMin(r.minutes)),
            h('span', { className: `un ${r.un.length ? '' : 'none'}` }, r.un.length ? `${r.un.length} ${r.un.length === 1 ? 'unlock' : 'unlocks'}` : 'No unlocks')),
        h('div', { className: 'sx-line' },
            h('span', { className: 'cap', style: { left: 0 } }), h('span', { className: 'cap', style: { right: 0 } }),
            r.dots.map(d => d.win
                ? h('span', { key: d.key, className: 'win', style: { left: `${d.x}%` } }, h(Icon, { name: 'medal', size: 10 }))
                : h('span', { key: d.key, className: 'dot', style: { left: `${d.x}%`, background: d.tier?.color ?? '#8f98a0' } }))));
    return h('div', { className: 'sx-sec sx-fold anim-fade' },
        h('button', { className: `sx-foldh ${open ? 'open' : ''}`, onClick: () => setOpen(o => !o), 'aria-expanded': open },
            h(Icon, { name: 'clock', size: 13, sw: 2 }),
            h('span', { className: 'tx' }, h('b', null, data.rows.length), data.rows.length === 1 ? ' session · ' : ' sessions · ', h('b', null, fmtMin(data.total)), ' logged'),
            h('span', { className: 'sp' }),
            h(Icon, { name: 'chev', size: 14, sw: 2, className: 'chev' })),
        open && h('div', { className: 'sx-foldb anim-fade' },
            mx > 0 && h('div', { className: 'sx-weeks', role: 'img', 'aria-label': `Play per week over ${WEEKS} weeks, most ${fmtMin(mx)}` },
                data.weeks.map((w, i) => h('i', { key: i, className: `${w ? '' : 'z'} ${i === pk ? 'pk' : ''}`, 'data-v': i === pk ? fmtMin(mx) : undefined,
                    style: { height: w ? `${Math.max(8, (w / mx) * 100)}%` : 0 } }))),
            mx > 0 && h('div', { className: 'sx-wax' }, h('span', null, data.from), h('span', null, data.to)),
            data.rows.slice(0, SESSIONS_SHOWN).map(row),
            all && data.rows.length > SESSIONS_SHOWN && h('div', { className: 'anim-fade' }, data.rows.slice(SESSIONS_SHOWN).map(row)),
            data.rows.length > SESSIONS_SHOWN && !all && h('button', { className: 'sx-all', onClick: () => setAll(true) }, `Show all ${data.rows.length}`, h(Icon, { name: 'chev', size: 13, sw: 2 }))));
}

// ── Marks and bits for the pages' achievement rows ──────────────────────────────────
// "First unlock" (blue) on the first achievement earned, "Beaten" (silver, medal) on the win condition
export const Mark = ({ kind }) => kind === 'beaten'
    ? h('span', { className: 'sx-tag' }, h(Icon, { name: 'medal', size: 9, sw: 2.4 }), 'Beaten')
    : h('span', { className: 'sx-tag first' }, 'First unlock');
// A locked achievement's global % and tier, big on the right (What's left)
export const TierPct = ({ pct }) => {
    const t = tierOf(pct);
    return t && h('span', { className: 'sx-pct', style: { color: tierText(t) } }, pctLabel(pct), '%', h('small', null, t.label));
};

// ── The preview build's rows: one look for every sheet. The badge, the words, and on the right how rare it is over the day
// it was unlocked, or the tier's name while it's locked. norm() supplies what they show besides the fields above:
// { icon, px? (pixel art), desc, pts? (text), ratio? (RA), hc? (hardcore %), soft? (a softcore unlock), href? } ──
const KIND = { progression: ['Progression', GOLD], win_condition: ['Win condition', '#ff6b6b'], missable: ['Missable', '#ff9800'] };
const ratioColor = r => r >= 30 ? '#ff6b6b' : r >= 20 ? GOLD : r >= 10 ? BLUE : '#8f98a0';
function PvRow({ a, mark }) {
    const t = tierOf(a.pct), kind = KIND[a.type];
    return h('div', { className: `pa${a.unlocked ? ' on' : ''}` },
        a.icon ? h('img', { src: a.icon, alt: '', loading: 'lazy', className: a.px ? 'px' : '', onError: e => { e.target.style.visibility = 'hidden'; } }) : h('span', { className: 'ph' }, !a.unlocked && h(Icon, { name: 'lock', size: 16, sw: 2 })),
        h('div', { className: 'm' },
            h('b', null, a.href ? h('a', { href: a.href, target: '_blank', rel: 'noreferrer' }, a.name) : a.name, mark && h(Mark, { kind: mark })),
            a.desc && a.desc !== a.name && h('p', null, a.desc),
            (a.pts || kind || a.soft) && h('small', null, a.pts && h('span', null, a.pts),
                a.ratio > 0 && h('span', { style: { color: ratioColor(a.ratio) } }, `×${a.ratio.toFixed(1)}`),
                kind && h('span', { style: { color: kind[1] } }, kind[0]),
                a.hc != null && h('span', { className: 'd' }, `${a.hc > 0 && a.hc < 1 ? '<1' : Math.round(a.hc)}% hardcore`),
                a.soft && h('span', null, 'Softcore'))),
        h('div', { className: 'r' }, a.pct != null && h('b', { style: { color: tierText(t) } }, pctLabel(a.pct), '%'),
            h('small', null, a.unlocked ? (a.at ? fmtDay(a.at, !thisYear(a.at)) : '') : t?.label)));
}
function PvGroup({ title, sort, list, cap, row }) {
    const [open, setOpen] = useState(false), first = cap ? list.slice(0, cap) : list, rest = cap ? list.slice(cap) : [];
    return h('section', null, h('h3', { className: 'pa-h' }, title, h('i', null, list.length.toLocaleString()), h('span', null, sort)), first.map(row),
        rest.length > 0 && (open ? h('div', { className: 'pa-r anim-fade' }, rest.map(row))
            : h('button', { className: 'cmp-more', onClick: () => setOpen(true) }, `Show all ${list.length}`, h(Icon, { name: 'chev', size: 13, sw: 2 }))));
}

const GroupHead = ({ n, word, sort }) => h('div', { className: 'sx-gh' },
    h('span', { className: 'n' }, n.toLocaleString(), h('small', null, word)), h('span', { className: 'ln' }),
    h('span', { className: 'crit' }, h(Icon, { name: 'down', size: 11 }), sort));

// The list part of the sheet. filter: 'all' | 'unlocked' | 'locked'; match(a): the page's other filters
// (RA's Progression / Missable), extras only when none is on. renderRow(src, { mark, left, tier })
export function SheetList({ x, filter, match, extras = true, renderRow, lifetime, doneWord, empty }) {
    const [pv] = useState(previewOn);
    const [all, setAll] = useState(false);
    const [allUnl, setAllUnl] = useState(false);
    const shown = match ? x.list.filter(a => match(a.src)) : x.list;
    const unl = shown.filter(a => a.unlocked).sort((a, b) => (b.at || 0) - (a.at || 0));
    const lck = shown.filter(a => !a.unlocked).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
    // On All the easiest LEFT_SHOWN, the rest behind Show all (they fade in as one group)
    const capped = filter === 'all', lckFirst = capped ? lck.slice(0, LEFT_SHOWN) : lck, lckRest = capped ? lck.slice(LEFT_SHOWN) : [];
    const unlFirst = capped ? unl.slice(0, UNL_SHOWN) : unl, unlRest = capped ? unl.slice(UNL_SHOWN) : [];
    const markOf = a => a.key === x.facts.beat?.key ? 'beaten' : a.key === x.facts.first?.key ? 'first' : null;
    const row = a => renderRow(a.src, {
        mark: markOf(a),
        left: !a.unlocked, tier: tierOf(a.pct),
    });
    const showLeft = filter !== 'unlocked' && lck.length > 0, showUnl = filter !== 'locked' && unl.length > 0;
    const top = [extras && filter !== 'locked' && h(HowItWent, { key: 'how', x, lifetime, doneWord }), extras && filter === 'all' && h(RarityBar, { key: 'rar', x }), extras && filter !== 'locked' && h(SessionsFold, { key: 'ses', x })];
    if (pv) {
        const row = a => h(PvRow, { key: a.key, a, mark: markOf(a) });
        return h(React.Fragment, null, top,
            showLeft && h(PvGroup, { key: 'pl', title: 'Left', sort: 'Easiest first', list: lck, cap: capped && LEFT_SHOWN, row }),
            showUnl && h(PvGroup, { key: 'pu', title: 'Unlocked', sort: 'Newest first', list: unl, cap: capped && UNL_SHOWN, row }),
            !showLeft && !showUnl && empty);
    }
    return h(React.Fragment, null, top,
        showLeft && h(GroupHead, { key: 'gl', n: lck.length, word: 'left', sort: 'Easiest first' }),
        showLeft && lckFirst.map(row),
        showLeft && lckRest.length > 0 && (all
            ? h('div', { key: 'rest', className: 'sx-rest anim-fade' }, lckRest.map(row))
            : h('button', { key: 'all', className: 'sx-all', onClick: () => setAll(true) }, `Show all ${lck.length}`, h(Icon, { name: 'chev', size: 13, sw: 2 }))),
        showUnl && h(GroupHead, { key: 'gu', n: unl.length, word: 'unlocked', sort: 'Newest first' }),
        showUnl && unlFirst.map(row),
        showUnl && unlRest.length > 0 && (allUnl
            ? h('div', { key: 'urest', className: 'sx-rest anim-fade' }, unlRest.map(row))
            : h('button', { key: 'uall', className: 'sx-all', onClick: () => setAllUnl(true) }, `Show all ${unl.length}`, h(Icon, { name: 'chev', size: 13, sw: 2 }))),
        !showLeft && !showUnl && empty);
}
