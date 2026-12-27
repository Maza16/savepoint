import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, useCallback } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ChevronDown, Clock, Flame, Gamepad2, Trophy, Share2 } from 'lucide-react';
import { PLATFORM_COLOR, TILDE_TAG_COLORS } from './utils/constants.js';
import { fmtDay, fmtTime, fmtMinutes, fmtMinutesShort, parseTitle, xboxImg } from './utils/helpers.js';
import { normalizeRA, normalizeSteam, normalizeXbox, normalizeSession } from './utils/normalizers.js';
import { TZ, toMs, dayKey, todayKey, addDays, keyToDate, buildHeatmap, splitByDay } from '../assets/time.js';
import { loadPlaying, PLAYING_GROUPS } from '../assets/playing.js';
import { SummarySkeleton } from '../assets/activity-ui.js';
import { raIcon } from '../assets/ra-icon.js';
import { steamHero, steamArtReady } from '../assets/steam-art.js';
import { Roll } from '../assets/roll.js';
import { gameProps } from '../assets/game-sheet.js';
import { useSwipeTabs } from '../assets/tabs.js';
import { getJson, useProfPreview } from '../assets/preview-kit.js';
import { ActivityPreview, pvPeeks } from './preview.js';

// The three views in swipe order, and the skeleton each shows while it slides in (PEEK_PARTS in assets/tabs.js)
const VIEWS = ['playtime', 'achievements', 'playing'];
const VIEW_PEEKS = {
    achievements: ['chips', 'summary', 'log'],
    playtime:     ['chips', 'summary', 'log'],
    playing:      ['chips', 'h2', 'lead', 'log'],
};

// A day counts toward the playtime streak with at least this much play
const PLAYTIME_STREAK_MIN = 15;
// Play sessions overlapping an unlock by this much still count it (unlocks can land
// a little after Steam closes the session)
const UNLOCK_GRACE_MS = 5 * 60 * 1000;

const renderTildeTags = (tags) => {
    if (!tags?.length) return null;
    return tags.map(tag => {
        const s = TILDE_TAG_COLORS[tag] || TILDE_TAG_COLORS['Prototype'];
        return (
            <span key={tag} style={{ fontSize: '7px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', padding: '1px 4px', borderRadius: '2px', flexShrink: 0, background: s.bg, border: `1px solid ${s.border}`, color: s.color }}>
                {tag}
            </span>
        );
    });
};

// ── Heatmap ───────────────────────────────────────────────────────────────────

// heatmapData: { day: { count } }; count is unlocks or minutes, `describe(day)` writes the tooltip
const Heatmap = ({ heatmapData, filter, selectedDay, onSelectDay, describe }) => {
    // 365 local days ending today
    const days = useMemo(() => {
        const arr = [];
        const today = todayKey();
        for (let i = 364; i >= 0; i--) {
            const key = addDays(today, -i);
            arr.push({ key, date: keyToDate(key) });
        }
        return arr;
    }, []);

    const weeks = useMemo(() => {
        const ws = [];
        for (let i = 0; i < days.length; i += 7) ws.push(days.slice(i, i + 7));
        return ws;
    }, [days]);

    const monthLabels = useMemo(() => {
        const labels = [];
        let lastMonth = -1;
        weeks.forEach((week, wi) => {
            const m = week[0].date.getMonth();
            if (m !== lastMonth) {
                labels.push({ wi, label: week[0].date.toLocaleDateString('en-GB', { month: 'short' }) });
                lastMonth = m;
            }
        });
        return labels;
    }, [weeks]);

    const maxCount = useMemo(() => Math.max(1, ...Object.values(heatmapData).map(d => d.count ?? d)), [heatmapData]);

    const getColor = (key) => {
        const d = heatmapData[key];
        if (!d) return '#101214';
        const ratio = (d.count ?? d) / maxCount;
        if (filter === 'ra') {
            if (ratio >= 0.8)  return '#e5b143';
            if (ratio >= 0.5)  return '#c8901a';
            if (ratio >= 0.25) return '#7a4a10';
            return '#3d2507';
        }
        if (filter === 'steam') {
            if (ratio >= 0.8)  return '#66c0f4';
            if (ratio >= 0.5)  return '#2a7bba';
            if (ratio >= 0.25) return '#1a5275';
            return '#0d2a3d';
        }
        if (filter === 'xbox') {
            if (ratio >= 0.8)  return '#52b043';
            if (ratio >= 0.5)  return '#3a8a30';
            if (ratio >= 0.25) return '#2f6b30';
            return '#1d3d1f';
        }
        if (ratio >= 0.8)  return '#e5b143';
        if (ratio >= 0.5)  return '#66c0f4';
        if (ratio >= 0.25) return '#2a6b9e';
        return '#1a4a70';
    };

    const legendColors = filter === 'ra'
        ? ['#101214', '#3d2507', '#7a4a10', '#c8901a', '#e5b143']
        : filter === 'steam'
        ? ['#101214', '#0d2a3d', '#1a5275', '#2a7bba', '#66c0f4']
        : filter === 'xbox'
        ? ['#101214', '#1d3d1f', '#2f6b30', '#3a8a30', '#52b043']
        : ['#101214', '#1a4a70', '#2a6b9e', '#66c0f4', '#e5b143'];

    // The year in two halves, one over the other when narrow and side by side when wide: no sideways scroll
    const half = Math.ceil(weeks.length / 2);
    return (
        <div>
            <div className="hm">
                {[weeks.slice(0, half), weeks.slice(half)].map((ws, h) => (
                    <div key={h} className="hm-half" style={{ '--n': half }}>
                        {ws.map((week, i) => {
                            const wi = h * half + i, ml = monthLabels.find(m => m.wi === wi);
                            return (
                                <div key={wi} className="hm-w">
                                    <span>{ml && (i > 0 || !monthLabels.some(m => m.wi === wi + 1)) ? ml.label : ''}</span>
                                    {week.map(({ key }) => (
                                        <i key={key} onClick={() => heatmapData[key] && onSelectDay(selectedDay === key ? null : key)} title={describe(key)}
                                            style={{ background: getColor(key), cursor: heatmapData[key] ? 'pointer' : 'default', outline: selectedDay === key ? '1.5px solid #c6d4df' : 'none' }} />
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                ))}
            </div>
            <div className="flex items-center justify-end gap-1 mt-2">
                <span className="text-[10px] text-[#546270]">Less</span>
                {legendColors.map((c, i) => <div key={i} style={{ width: 10, height: 10, borderRadius: 2, background: c }} />)}
                <span className="text-[10px] text-[#546270]">More</span>
            </div>
        </div>
    );
};

// ── Streak ────────────────────────────────────────────────────────────────────

// Current / longest run of days whose value reaches minValue (1 unlock, or N minutes)
const computeStreak = (heatmapData, minValue) => {
    const activeDays = new Set(
        Object.entries(heatmapData)
            .filter(([, d]) => (d.count ?? d) >= minValue)
            .map(([day]) => day)
    );
    const today = todayKey();
    // Count streak from yesterday backwards; add today only if it already counts
    let current = 0;
    let cursor = addDays(today, -1);
    while (activeDays.has(cursor)) {
        current++;
        cursor = addDays(cursor, -1);
    }
    if (activeDays.has(today)) current++;
    const sortedDays = [...activeDays].sort();
    let longest = 0, longestStart = null, longestEnd = null;
    let runStart = null, runLen = 0, prev = null;
    for (const day of sortedDays) {
        if (prev === null) {
            runStart = day; runLen = 1;
        } else {
            if (day === addDays(prev, 1)) {
                runLen++;
            } else {
                if (runLen > longest) { longest = runLen; longestStart = runStart; longestEnd = prev; }
                runStart = day; runLen = 1;
            }
        }
        prev = day;
    }
    if (runLen > longest) { longest = runLen; longestStart = runStart; longestEnd = prev; }
    const last14 = [];
    for (let i = 13; i >= 0; i--) {
        const key = addDays(today, -i);
        const isToday = i === 0;
        last14.push({
            key,
            label: keyToDate(key).toLocaleDateString('en-GB', { weekday: 'short' }),
            active: activeDays.has(key),
            isToday,
            isPending: isToday && !activeDays.has(key),
        });
    }
    return { current, longest, longestStart, longestEnd, last14 };
};

const PLATFORM_NAME = { ra: 'RA', steam: 'Steam', xbox: 'Xbox' };

// ── Summary card ──────────────────────────────────────────────────────────────

// Last 14 days as bars: height against the busiest of the 14; the current streak gold,
// other days that count blue, days under the streak minimum dim. Tap a bar to filter.
const RecentDays = ({ streakInfo, heatmapData, cellLabel, describe, selectedDay, onSelectDay, slim }) => {
    const days = streakInfo.last14;
    const vals = days.map(d => heatmapData[d.key]?.count ?? 0);
    const max = Math.max(1, ...vals);
    const inStreak = new Set();
    let k = days.length - 1;
    if (!days[k].active) k--;   // today doesn't break a streak until it's over
    while (k >= 0 && days[k].active) inStreak.add(days[k--].key);
    return (
        <div className={`rdays ${slim ? 'slim' : ''}`}>
            {days.map((d, i) => {
                const v = vals[i];
                const cls = inStreak.has(d.key) ? 'streak' : d.active ? 'on' : v ? 'low' : '';
                return (
                    <button key={d.key} title={describe(d.key)} disabled={!v}
                        onClick={() => onSelectDay(selectedDay === d.key ? null : d.key)}
                        className={`rday ${cls} ${selectedDay === d.key ? 'sel' : ''} ${d.isToday ? 'today' : ''}`}>
                        {!slim && <span className="rday-v">{v ? cellLabel(d.key) : ''}</span>}
                        <span className="rday-bar"><i style={{ height: v ? `${Math.max(10, v / max * 100)}%` : 0, '--i': i }} /></span>
                        {!slim && <span className="rday-l">{d.label.slice(0, 2)}</span>}
                    </button>
                );
            })}
        </div>
    );
};

// Current and best streak as two small tiles; the current one lights up gold while it runs
const StreakTiles = ({ streakInfo, minLabel }) => {
    const on = streakInfo.current > 0;
    const days = n => `${n} day${n !== 1 ? 's' : ''}`;
    return (
        <div className="sktiles">
            <div className={`sktile ${on ? 'on' : ''}`}>
                <span className="sktile-ic">
                    <Flame size={16} style={on ? { animation: 'flameFlicker 1.8s ease-in-out infinite' } : undefined} />
                </span>
                <span className="sktile-txt">
                    <b>{on ? days(streakInfo.current) : 'None'}</b>
                    <span>Current streak</span>
                </span>
            </div>
            {streakInfo.longestStart && (
                <div className="sktile best">
                    <span className="sktile-ic"><Trophy size={15} /></span>
                    <span className="sktile-txt">
                        <b>{days(streakInfo.longest)}</b>
                        <span>Best · {fmtDay(streakInfo.longestStart, { day: 'numeric', month: 'short' })} – {fmtDay(streakInfo.longestEnd, { day: 'numeric', month: 'short' })}</span>
                    </span>
                </div>
            )}
        </div>
    );
};

// Share of the year per platform; the filtered platform stays lit, the rest dim
const SplitBar = ({ parts, filter }) => {
    const total = parts.reduce((a, p) => a + (p.value ?? 0), 0);
    return (
        <div className="split">
            <div className="split-bar">
                {total > 0 && parts.filter(p => p.value).map(p => (
                    <i key={p.id} style={{ width: `${p.value / total * 100}%`, background: PLATFORM_COLOR[p.id], opacity: filter === 'all' || filter === p.id ? 1 : 0.25 }} />
                ))}
            </div>
            <div className="split-legend">
                {parts.map(p => (
                    <span key={p.id} className={filter !== 'all' && filter !== p.id ? 'dim' : ''}>
                        <i style={{ background: PLATFORM_COLOR[p.id] }} />
                        {p.value == null ? <>{PLATFORM_NAME[p.id]} <span className="text-[#3d5060]">n/a</span></> : <><b>{p.label}</b> {PLATFORM_NAME[p.id]}</>}
                    </span>
                ))}
            </div>
        </div>
    );
};

// Collapsed (the default on phones): one line with the headline number and the streak, and
// the last 14 days as slim bars, so the timeline starts on the first screen. Expanded: the
// three numbers and the platform split, the 14 days with the streak, the year heatmap.
const SummaryCard = ({ open, onToggle, headline, stats, split, filter, streakInfo, minLabel, heatmap, recent }) => (
    <section className={`asum ${open ? '' : 'closed'}`}>
        {!open ? (
            // Folded: the last 14 days first (what this page is read for), then the year
            <div className="asum-fold anim-fade">
                <button className="afold-stats" onClick={onToggle} aria-expanded={false}>
                    <span className="astat">
                        <b style={{ color: '#66c0f4' }}>{headline.recent}</b>
                        <span>{headline.l}</span>
                    </span>
                    <span className="astat">
                        <b>{headline.games}</b>
                        <span>Game{headline.gamesN !== 1 ? 's' : ''}</span>
                    </span>
                    <span className="astat afold-year hidden sm:flex">
                        <b>{headline.year}</b>
                        <span>Past year</span>
                    </span>
                </button>
                <div className="afold-days">{recent(true)}<span>Last 14 days</span></div>
                <button className="afold-btn" onClick={onToggle} aria-label="Show the year">
                    <ChevronDown size={16} />
                </button>
            </div>
        ) : (
            <div className="anim-fade relative">
                <button className="asum-less" onClick={onToggle} aria-expanded={true}>Less<ChevronDown size={13} className="rotate-180" /></button>
                <div className="asum-top">
                    <div className="asum-sec">
                        <div className="asum-h"><span>Past year</span></div>
                        <div className="astats">
                            {stats.map(s => (
                                <div key={s.l} className="astat">
                                    <b style={{ color: s.color ?? '#c6d4df' }}>{s.v}</b>
                                    <span>{s.l}</span>
                                    {s.sub && <em>{s.sub}</em>}
                                </div>
                            ))}
                        </div>
                        <SplitBar parts={split} filter={filter} />
                    </div>
                    <div className="asum-sec">
                        <div className="asum-h">
                            <span>Last 14 days</span>
                            {minLabel && <span className="crit md:mr-12" title="A day counts toward the streak with this much play"><Flame />{minLabel}</span>}
                        </div>
                        {recent(false)}
                        <StreakTiles streakInfo={streakInfo} minLabel={minLabel} />
                    </div>
                </div>
                <div className="asum-sec">
                    <div className="asum-h">
                        <span>Heatmap</span>
                        <em title="Days and times are shown in your timezone">{TZ}</em>
                    </div>
                    {heatmap}
                </div>
            </div>
        )}
    </section>
);

// ── Log ───────────────────────────────────────────────────────────────────────
// Both timelines are one log per month: a sticky head (month, Playtime's hour scale, month total), then
// the days, each with its date in a narrow column that stays in view while the day scrolls past
const PLAT_ICON = { ra: '../assets/icon-ra.png', steam: '../assets/icon-steam.png', xbox: '../assets/icon-xbox.png' };
// Game name; RA titles lose their ~Tag~ and [Subset - …] syntax (tags, the subset's name in gold)
const LogTitle = ({ platform, name }) => {
    if (platform !== 'ra') return <span className="lg-t"><span className="t">{name}</span></span>;
    const { baseTitle, isSubset, subsetName, tags } = parseTitle(name);
    return <span className="lg-t"><span className="t">{baseTitle}</span>{isSubset ? <span className="ss">{subsetName}</span> : renderTildeTags(tags)}</span>;
};
// [{ day, … }] newest first → [{ m: 'YYYY-MM', days: [{ …, i }] }]; i = the day's place in the whole list
const byMonth = (groups) => {
    const out = [];
    for (const [i, g] of groups.entries()) {
        const m = g.day.slice(0, 7);
        if (out.at(-1)?.m !== m) out.push({ m, days: [] });
        out.at(-1).days.push({ ...g, i });
    }
    return out;
};
const LogMonth = ({ m, scale, total, children }) => {
    const now = todayKey().slice(0, 4) === m.slice(0, 4);
    return (
        <section className="lg">
            <div className={`lg-h ${scale ? 'scaled' : ''}`}>
                <span className="lg-m">{keyToDate(`${m}-01`).toLocaleDateString('en-GB', now ? { month: 'long' } : { month: 'short', year: 'numeric' })}</span>
                {scale && <span className="lg-ax" aria-hidden="true">{HOUR_TICKS.map((t, i) => <i key={t} style={{ left: `${i * 25}%` }}>{t}</i>)}</span>}
                <span className="lg-tot">{total}</span>
            </div>
            {children}
        </section>
    );
};
const LogDay = ({ day, total, style, children }) => {
    const today = day === todayKey();
    return (
        <div className="lg-day anim-fade seq" style={style}>
            <span className={`lg-d ${today ? 'today' : ''}`}><span>
                <small>{today ? 'Today' : keyToDate(day).toLocaleDateString('en-GB', { weekday: 'short' })}</small>{+day.slice(8)}
                {total && <em>{total}</em>}
            </span></span>
            {children}
        </div>
    );
};

// ── Unlock timeline ───────────────────────────────────────────────────────────

// Same boxes while loading
const LogSkeleton = () => (
    <div className="lg" aria-busy="true">
        <div className="lg-h"><span className="shimmer h-2.5 w-16" /></div>
        {[...Array(9)].map((_, i) => (
            <div key={i} className="pl sk">
                <span className="shimmer lg-i" />
                <span className="lg-t"><span className="shimmer h-2.5" style={{ width: `${45 + (i % 3) * 15}%` }} /></span>
                <span className="lg-s"><span className="shimmer h-2 w-28" /></span>
                <span className="pl-t" />
                <span className="pl-e"><span className="shimmer inline-block h-2.5 w-9" /></span>
            </div>
        ))}
    </div>
);

// Steam rarity tiers (global unlock %), same colours as the profiles
const rarityColor = (p) => p < 5 ? '#e5b143' : p < 10 ? '#c8901a' : p < 25 ? '#66c0f4' : p < 50 ? '#8f98a0' : '#546270';

const AchievementRow = ({ ach }) => (
    <div className="ua">
        {ach.achievementIcon ? <img src={ach.achievementIcon} alt="" loading="lazy" /> : <span className="ph" />}
        <span className="ua-m">
            <b>{ach.achievementName}</b>
            {ach.description && ach.description !== ach.achievementName && <span>{ach.description}</span>}
        </span>
        <span className="ua-e">
            {ach.points != null ? <b style={{ color: '#c8a84b' }}>{ach.points} pts</b>
                : ach.rarity != null ? <b style={{ color: rarityColor(ach.rarity) }}>{ach.rarity < 10 ? ach.rarity.toFixed(1) : Math.round(ach.rarity)}%</b> : null}
            {fmtTime(ach.unlockedAt)}
        </span>
    </div>
);

const STEAM_CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';

// Art behind a game strip: the first of `sources` that loads (Steam has no hero for some
// games), else the icon blurred, else nothing. A moved banner's address comes with the games index and
// can arrive after the fixed ones have failed, so a changed list starts over
const StripArt = ({ sources, icon }) => {
    const [i, setI] = useState(0);
    const list = sources.join();
    useEffect(() => { setI(0); }, [list]);
    const src = sources[i];
    if (!src && !icon) return null;
    return (
        <span className="tcard-art">
            {src
                ? <img key={src} src={src} alt="" loading="lazy" onError={() => setI(n => n + 1)} />
                : <img src={icon} alt="" loading="lazy" className="art-icon" />}
        </span>
    );
};

// Runs longer than this fold after SESSION_FOLD - 1 rows (three on phones, four in desktop's two columns)
const SESSION_FOLD = window.matchMedia('(min-width: 768px)').matches ? 5 : 4;

// One run of consecutive unlocks in one game: the game, then its unlocks newest first
const GameSession = ({ session, raArt, steamHeaders }) => {
    const [open, setOpen] = useState(false);
    const sorted = [...session.achs].sort((a, b) => toMs(b.unlockedAt) - toMs(a.unlockedAt));
    const startT = fmtTime(sorted[sorted.length - 1].unlockedAt);
    const endT   = fmtTime(sorted[0].unlockedAt);
    const fold = sorted.length > SESSION_FOLD && !open;
    const shown = fold ? sorted.slice(0, SESSION_FOLD - 1) : sorted;
    // Wide art, best first: Steam's library hero (no logo) then its store banner; RA the hero
    // picked in the admin (data/ra/art.json) then its banner
    const ra = session.platform === 'ra' ? raArt?.[session.gameId] : null;
    const wideArt = session.platform === 'steam'
        // a moved store banner (the games index's headerUrl) 404s at the fixed address
        ? [steamHero(session.gameId), steamHeaders?.[session.gameId] ?? `${STEAM_CDN}/${session.gameId}/header.jpg`]
        : [ra?.hero?.thumb, ra?.grid?.thumb].filter(Boolean);
    const rest = sorted.slice(shown.length);
    return (
        <div className="us" style={{ borderLeftColor: PLATFORM_COLOR[session.platform] }}>
            <a {...gameProps(session.platform, session.gameId, { title: session.gameName, icon: session.gameIcon })} className="us-h">
                <StripArt sources={wideArt} icon={session.gameIcon} />
                {session.gameIcon ? <img src={session.gameIcon} alt="" loading="lazy" className="lg-i" /> : <span className="ph lg-i" />}
                <span className="us-m">
                    <LogTitle platform={session.platform} name={session.gameName} />
                    <span className="lg-s">
                        <img src={PLAT_ICON[session.platform]} alt={PLATFORM_NAME[session.platform]} />
                        <span>{startT === endT ? startT : `${startT} – ${endT}`}</span>
                    </span>
                </span>
                <span className="us-n"><Trophy size={12} />{sorted.length}</span>
            </a>
            <div className={`us-l ${open ? 'open' : ''}`}>{shown.map(a => <AchievementRow key={a.id} ach={a} />)}</div>
            {sorted.length > SESSION_FOLD && (
                <button className="us-more" onClick={() => setOpen(o => !o)} aria-expanded={open}>
                    {!open && <span className="bs">{rest.slice(0, 8).map(a => <img key={a.id} src={a.achievementIcon} alt="" loading="lazy" />)}</span>}
                    <span className="go">{open ? 'Show less' : `${rest.length} more`}<ChevronDown size={12} className={open ? 'rotate-180' : ''} /></span>
                </button>
            )}
        </div>
    );
};

// ── Playtime timeline ─────────────────────────────────────────────────────────

const HOUR_TICKS = ['00', '06', '12', '18', '24'];

// A session's time range, with the weekday when it started the day before
const sessTime = (s, day) => `${dayKey(new Date(s.startMs)) !== day ? new Date(s.startMs).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' : ''}${fmtTime(new Date(s.startMs))}–${fmtTime(new Date(s.endMs))}`;

// One game's play on one day: a 24-hour track with a segment per session (clipped to the day; the scale
// is in the month's head), the day's share of its time and the unlocks those sessions produced.
// Several sessions fold out under it. The link lies under the row, so the fold button isn't inside it
const PlayGameRow = ({ game: g, day }) => {
    const [open, setOpen] = useState(false);
    const n = g.sessions.length;
    const first = g.sessions[0], last = g.sessions[n - 1];
    const startedEarlier = dayKey(new Date(first.startMs)) !== day;
    const from = `${startedEarlier ? new Date(first.startMs).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' : ''}${fmtTime(new Date(first.startMs))}`;
    const approx = g.sessions.some(s => s.approx);
    return (
        <div className="pl" style={{ borderLeftColor: PLATFORM_COLOR[g.platform] }}>
            <a {...gameProps(g.platform, g.gameId, { title: g.gameName, icon: g.gameIcon })} className="pl-a" aria-label={g.gameName} />
            {g.gameIcon ? <img src={g.gameIcon} alt="" loading="lazy" className="lg-i" /> : <span className="ph lg-i" />}
            <LogTitle platform={g.platform} name={g.gameName} />
            <span className="lg-s">
                <img src={PLAT_ICON[g.platform]} alt={PLATFORM_NAME[g.platform]} />
                {n > 1
                    ? <button className={`pl-tog ${open ? 'open' : ''}`} onClick={() => setOpen(o => !o)} aria-expanded={open}>{n} sessions<ChevronDown size={12} /></button>
                    : <span>{approx && '≈ '}{from} – {fmtTime(new Date(last.endMs))}</span>}
                {g.unlocks > 0 && <><i>·</i><span className="n">{g.unlocks} unlock{g.unlocks !== 1 ? 's' : ''}</span></>}
            </span>
            <span className="pl-t">
                {g.segments.map((sg, i) => <i key={i} className={sg.approx ? 'approx' : ''}
                    style={{ left: `${sg.left}%`, width: `${sg.width}%`, background: PLATFORM_COLOR[g.platform] }} />)}
            </span>
            <b className="pl-e">{fmtMinutes(g.minutes)}</b>
            {open && <div className="pl-ss anim-fade">
                {g.sessions.map((s, i) => (
                    <div key={i}>
                        <span className="t">{s.approx && '≈ '}{sessTime(s, day)}</span>
                        <span className="u">{s.unlocks > 0 && <><Trophy size={10} /> {s.unlocks}</>}</span>
                        <span className="m">{fmtMinutes(Math.round(s.dayMinutes))}</span>
                    </div>
                ))}
            </div>}
        </div>
    );
};

// A day's sessions grouped per game (latest played first)
const playDayGames = (day, sessions) => {
    const dayStart = keyToDate(day).getTime();
    const dayLen = keyToDate(addDays(day, 1)).getTime() - dayStart;
    const byGame = new Map();
    for (const s of [...sessions].sort((a, b) => a.startMs - b.startMs)) {
        const key = `${s.platform}-${s.gameId}`;
        const g = byGame.get(key) ?? { ...s, key, sessions: [], segments: [], minutes: 0, unlocks: 0 };
        // This day's share of the session's minutes (same split as the heatmap)
        const parts = splitByDay(s.startMs, s.endMs);
        const span = parts.reduce((a, p) => a + p.ms, 0);
        const part = parts.find(p => p.key === day);
        const dayMinutes = span ? s.minutes * ((part?.ms ?? 0) / span) : s.minutes;
        g.minutes += dayMinutes;
        g.unlocks += s.unlocks;
        g.sessions.push({ ...s, dayMinutes });
        const a = Math.max(s.startMs, dayStart) - dayStart, b = Math.min(s.endMs, dayStart + dayLen) - dayStart;
        g.segments.push({ left: a / dayLen * 100, width: Math.max(0, b - a) / dayLen * 100, approx: s.approx });
        byGame.set(key, g);
    }
    return [...byGame.values()].sort((a, b) => b.sessions.at(-1).endMs - a.sessions.at(-1).endMs);
};

const PlayDay = ({ day, sessions }) => {
    const games = useMemo(() => playDayGames(day, sessions), [day, sessions]);
    return games.map(g => <PlayGameRow key={g.key} game={g} day={day} />);
};

// { day: { count: minutes } } in local days; sessions crossing midnight are split
const buildPlaytimeHeatmap = (sessions) => {
    const map = {};
    for (const s of sessions) {
        const parts = splitByDay(s.startMs, s.endMs);
        const span = parts.reduce((a, p) => a + p.ms, 0);
        for (const p of parts) {
            const cell = map[p.key] ??= { count: 0, sessions: 0 };
            cell.count += span ? s.minutes * (p.ms / span) : s.minutes;
            cell.sessions++;
        }
    }
    for (const [key, cell] of Object.entries(map)) {
        cell.count = Math.round(cell.count);
        if (cell.count === 0) delete map[key];
    }
    return map;
};

// ── Playing view ──────────────────────────────────────────────────────────────

// RA and Steam only (assets/playing.js leaves Xbox out: no playtime)
const PLATFORM_RGB = { ra: '229,177,67', steam: '102,192,244' };
// Group heading colours: in progress blue, fading as the game goes untouched
const GROUP_COLOR = { playing: '#66c0f4', onhold: '#b8c4ce', drifting: '#8f98a0' };
// Each group's rule as chips under its heading (same thresholds as assets/playing.js)
const GROUP_RULES = {
    playing:  <span className="crit"><Clock />Last <b>2</b> weeks, or <b>5h+</b> in <b>6</b></span>,
    onhold:   <span className="crit"><Clock />Idle <b>2–6</b> weeks</span>,
    drifting: <span className="crit"><Clock />Idle <b>6+</b> weeks</span>,
};
// Silver "Beaten" badge, like the profile pages' second-tier status
const BEATEN_CLS = 'text-[7px] font-bold uppercase tracking-[0.08em] px-[5px] py-[2px] rounded-[2px] shrink-0 whitespace-nowrap text-[#c6d4df] bg-[#2a3440] border border-[rgba(184,196,206,0.25)]';

const fmtAgo = (days) => days === 0 ? 'Today' : days === 1 ? 'Yesterday' : `${days}d ago`;
// Lifetime hours: whole hours from 10h up, exact below
const fmtTotal = (m) => m >= 600 ? `${Math.round(m / 60).toLocaleString()}h` : fmtMinutes(m);

// One week cell: brighter = more play that week
const weekAlpha = (minutes) => !minutes ? 0 : minutes >= 300 ? 1 : minutes >= 150 ? 0.75 : minutes >= 60 ? 0.5 : 0.3;

// Wide cover: the Steam header. RA files only carry the square icon, so RA (and a Steam
// game without a header) shows the icon centered on the library mosaic (.art-icon in assets/ui.css)
const TileCover = ({ game: g }) => {
    const [failed, setFailed] = useState(false);
    const wide = g.cover && !failed ? g.cover : null;
    const icon = g.icon;
    if (wide) return <img src={wide} alt="" className="absolute inset-0 w-full h-full object-cover" onError={() => setFailed(true)} />;
    if (!icon) return <div className="absolute inset-0 bg-[#2a475e]" />;
    return (
        <>
            <img src={icon} alt="" className="art-icon absolute inset-0 w-full h-full max-w-none object-cover opacity-70" />
            <img src={icon} alt="" className="absolute top-[11%] left-1/2 -translate-x-1/2 h-[78%] w-auto aspect-square object-cover rounded-[3px] border border-[rgba(0,0,0,0.6)] shadow-[0_4px_14px_rgba(0,0,0,0.6)]" />
        </>
    );
};

// Month names over the 13 week cells, at the week each month starts in
const weekTicks = () => {
    const out = [];
    let last = null;
    for (let i = 0; i < 13; i++) {
        const d = keyToDate(addDays(todayKey(), -(12 - i) * 7));
        if (d.getMonth() !== last && (last !== null || d.getDate() < 15)) out.push({ i, l: d.toLocaleDateString('en-GB', { month: 'short' }) });
        last = d.getMonth();
    }
    return out;
};
// 13 weeks of play, oldest first
const Weeks = ({ g }) => (
    <span className="rw">
        {g.weeks.map((v, i) => {
            const a = weekAlpha(v), ago = 12 - i;
            return <i key={i} style={a ? { background: `rgba(${PLATFORM_RGB[g.platform]},${a})` } : undefined}
                title={`${ago === 0 ? 'This week' : `${ago} week${ago !== 1 ? 's' : ''} ago`}: ${v ? fmtMinutes(v) : 'not played'}`} />;
        })}
    </span>
);
// Whole % of achievements unlocked, null when unknown
const pctOf = g => g.progress?.total ? Math.floor(g.progress.unlocked / g.progress.total * 100) : null;
// The average goes first where a row is narrow (.av)
const facts = g => <>
    <span>{g.sessions} session{g.sessions !== 1 ? 's' : ''}</span>
    <i className="av">·</i><span className="av">{fmtMinutes(Math.round(g.minutes / g.sessions))} avg</span>
    {g.totalMinutes != null && <><i>·</i><span className="cutoff">{fmtTotal(g.totalMinutes)} total</span></>}
</>;
// Blurred art behind the page header, first source that loads
const HeadArt = ({ sources }) => {
    const [k, setK] = useState(0), [ok, setOk] = useState(false);
    const key = sources.join();
    useEffect(() => { setK(0); setOk(false); }, [key]);
    return <div className="art-bg art-header">{sources[k] && <img key={sources[k]} src={sources[k]} alt="" className={ok ? 'loaded' : ''} onLoad={() => setOk(true)} onError={() => setK(n => n + 1)} />}</div>;
};
// The game played last: its art (without any, the icon on the library mosaic), with the progress as the headline
const PlayingLead = ({ game: g, raArt }) => {
    const ra = g.platform === 'ra' ? raArt?.[g.gameId] : null;
    const src = (g.platform === 'steam' ? [steamHero(g.gameId, true), g.cover] : [ra?.hero?.url, ra?.grid?.url]).filter(Boolean);
    const [k, setK] = useState(0);
    const pct = pctOf(g);
    return (
        <a {...gameProps(g.platform, g.gameId, { title: g.name, icon: g.icon })} className="press wide lead">
            {src[k] ? <img key={k} src={src[k]} alt="" onError={() => setK(n => n + 1)} /> : <img src={g.icon} alt="" className="art-icon" />}
            <span className="lead-n"><b>{pct ?? '–'}<small>%</small></b>{g.progress ? `${g.progress.unlocked} of ${g.progress.total}` : ''}</span>
            <span className="lead-in">
                <span className="lead-m">
                    {!src[k] && g.icon && <img src={g.icon} alt="" className="lead-i" />}
                    <span>
                        <span className="lead-k">Last played · {fmtAgo(g.daysAgo)}</span>
                        <LogTitle platform={g.platform} name={g.name} />
                        <span className="lg-s"><img src={PLAT_ICON[g.platform]} alt="" />{facts(g)}</span>
                    </span>
                </span>
                <Weeks g={g} />
            </span>
        </a>
    );
};
const PlayingRow = ({ game: g }) => {
    const pct = pctOf(g);
    return (
        <a {...gameProps(g.platform, g.gameId, { title: g.name, icon: g.icon })} className={`rot ${g.group}`} style={{ borderLeftColor: PLATFORM_COLOR[g.platform] }}>
            <span className="rot-c"><TileCover game={g} /></span>
            <span className="rot-t"><LogTitle platform={g.platform} name={g.name} />{g.beaten && <span className={BEATEN_CLS}>Beaten</span>}</span>
            <span className="lg-s"><img src={PLAT_ICON[g.platform]} alt="" />{facts(g)}</span>
            <Weeks g={g} />
            <span className="rot-e"><span><b>{pct !== null ? `${pct}%` : '–'}</b></span><span className="gbar"><i style={{ width: `${pct ?? 0}%`, background: '#66c0f4' }} /></span><em>{g.daysAgo === 0 ? 'today' : `${g.daysAgo}d ago`}</em></span>
        </a>
    );
};
// The Playing view's groups. They rise in one after another the first time the view fills; after that
// (a filter tap remounts this) the whole block only fades. Read once per mount: flipping the classes
// on a mounted block would start its fade again
let playingIntroDone = false;
const PlayingGroups = ({ games, raArt }) => {
    const [intro] = useState(() => !playingIntroDone);
    useEffect(() => { playingIntroDone = true; }, []);
    const ticks = weekTicks();
    return (
        <div className={`rots ${intro ? 'stagger' : 'anim-fade'}`}>
            {PLAYING_GROUPS.map(grp => {
                const list = games.filter(g => g.group === grp.id);
                if (!list.length) return null;
                const lead = grp.id === 'playing' ? list[0] : null, rows = lead ? list.slice(1) : list;
                return (
                    <section key={grp.id} className={`rots-${grp.id}`}>
                        <div className="flex items-center gap-2 border-b border-[#2a475e] pb-1.5 mb-3">
                            <span className="w-[3px] h-[14px] rounded-[1px] shrink-0" style={{ background: GROUP_COLOR[grp.id] }} />
                            <span className="text-[13px] text-white tracking-wide uppercase font-medium">{grp.label}</span>
                            <span className="text-[12px] text-[#8f98a0] tabular-nums mr-auto">{list.length}</span>
                            {GROUP_RULES[grp.id]}
                        </div>
                        {lead && <PlayingLead game={lead} raArt={raArt} />}
                        {rows.length > 0 && <div className="lg rotl">
                            <div className="rot rot-h" aria-hidden="true"><span className="rw">{ticks.map(t => <em key={t.i} style={{ left: `${t.i / 13 * 100}%` }}>{t.l}</em>)}</span></div>
                            {rows.map(g => <PlayingRow key={g.key} game={g} />)}
                        </div>}
                    </section>
                );
            })}
        </div>
    );
};

// Same boxes
const PlayingSkeleton = () => (
    <div className="rots" aria-busy="true">
        <section className="rots-playing">
            <div className="flex items-center gap-2 border-b border-[#2a475e] pb-1.5 mb-3 h-[29px]">
                <span className="shimmer h-3 w-20" /><span className="shimmer h-[19px] w-32 ml-auto" />
            </div>
            <div className="lead shimmer" />
            <div className="lg rotl">
                <div className="rot rot-h" />
                {[...Array(7)].map((_, i) => (
                    <div key={i} className="rot sk">
                        <span className="rot-c shimmer" />
                        <span className="rot-t"><span className="lg-t"><span className="shimmer h-2.5" style={{ width: `${45 + (i % 3) * 15}%` }} /></span></span>
                        <span className="lg-s"><span className="shimmer h-2 w-40" /></span>
                        <span className="rw">{[...Array(13)].map((_, k) => <i key={k} />)}</span>
                        <span className="rot-e"><span className="shimmer h-[34px] w-full" /></span>
                    </div>
                ))}
            </div>
        </section>
    </div>
);

// Shared fetch for loadPlaying: one request per file, missing files resolve to null
const _playingCache = {};
const fetchJsonOnce = (url) => (_playingCache[url] ??= fetch(url).then(r => r.ok ? r.json() : null).catch(() => null));

// ── App ───────────────────────────────────────────────────────────────────────

const App = () => {
    // All 4 chunks per platform, fetched up front: the heatmap needs every unlock's
    // timestamp to group them into the viewer's local days. The timeline still
    // reveals one chunk at a time (nextChunk - 1 = chunks shown).
    const [chunks,        setChunks]        = useState(null);   // { ra, steam, xbox: [c1, c2, c3, c4] }
    const [steamGameIcons, setSteamGameIcons] = useState({});
    const [steamHeaders,  setSteamHeaders]  = useState({});   // moved store banners (headerUrl)
    const [raArt,         setRaArt]         = useState({});   // RA wide art picked in the admin
    const [xboxGameIcons, setXboxGameIcons] = useState({});
    const [loading,       setLoading]       = useState(true);
    const loadingMore = false;
    const [nextChunk,   setNextChunk]   = useState(2);
    // View from the URL: ?view=unlocks | playing (absent = playtime; old ?view=playtime links still work)
    const [view,        setView]        = useState(() => {
        const v = new URLSearchParams(location.search).get('view');
        return v === 'unlocks' || v === 'achievements' ? 'achievements' : v === 'playing' ? 'playing' : 'playtime';
    });
    // Playing view: games in rotation (assets/playing.js), loaded the first time the view opens
    const pv = useProfPreview();   // the preview build (preview.js)
    const [playing,     setPlaying]     = useState(null);   // { games, groups } | { error: true }
    // Playtime view: sessions for this UTC year and last (covers the 365-day heatmap)
    const [playtime,    setPlaytime]    = useState(null);   // { ra: [...sessions], steam: [...] }
    const [visibleDays, setVisibleDays] = useState(30);
    // The first days of a timeline fade in one after another when it first fills (`.seq`, motion.css);
    // later renders (filters, more days) give no delay, which leaves a finished fade alone
    const timelineIntro = useRef(true);
    const seq = i => ({ '--i': timelineIntro.current && i < 4 ? i : 0 });
    const [filter,      setFilter]      = useState('all');
    const [selectedDay, setSelectedDay] = useState(null);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const sentinelRef = useRef(null);
    // Summary card open or folded, remembered per device; folded by default on phones so
    // the timeline starts on the first screen
    const [summaryOpen, setSummaryOpen] = useState(() => {
        try { const v = localStorage.getItem('gh:activitySummary'); if (v) return v === 'open'; } catch {}
        return window.matchMedia('(min-width: 768px)').matches;
    });
    const toggleSummary = () => setSummaryOpen(o => {
        try { localStorage.setItem('gh:activitySummary', o ? 'closed' : 'open'); } catch {}
        return !o;
    });

    // Desktop: the summary has a column of its own beside the log and is always open there
    const [rail, setRail] = useState(() => window.matchMedia('(min-width: 1024px)').matches);
    useEffect(() => {
        const mq = window.matchMedia('(min-width: 1024px)'), on = () => setRail(mq.matches);
        mq.addEventListener('change', on);
        return () => mq.removeEventListener('change', on);
    }, []);
    const switchView = (next) => {
        setView(next);
        setSelectedDay(null);
        if (next !== 'achievements' && filter === 'xbox') setFilter('all');
        const url = new URL(location.href);
        if (next === 'playtime') url.searchParams.delete('view');
        else url.searchParams.set('view', next === 'achievements' ? 'unlocks' : next);
        history.replaceState(null, '', url);
    };

    // Phones: swipe sideways on the content to move between the views, like the profile tabs.
    // A swiped view starts at its top with the switch in sight when the page was scrolled past it.
    const switchRef = useRef(null);
    const viewWrapRef = useRef(null);
    const [swipeDir, setSwipeDir] = useSwipeTabs(viewWrapRef, VIEWS, view, next => {
        const sw = switchRef.current;
        if (pv) window.scrollTo({ top: 0, behavior: 'instant' });
        else if (sw && sw.getBoundingClientRect().top < 0) {
            window.scrollTo({ top: sw.getBoundingClientRect().top + window.scrollY - 12, behavior: 'instant' });
        }
        switchView(next);
    }, pv ? 'pv' : 'std', pv ? pvPeeks : VIEW_PEEKS);
    // The switch's lit segment is one thumb that slides to the picked view (.seg-thumb in ui.css);
    // its first placement doesn't slide. A tap moves it at once, before the new view renders (a big
    // view takes a moment); a resize (Tailwind's styles arriving, rotation) places it again
    const [thumb, setThumb] = useState(null);
    const thumbRef = useRef(null);
    const boxOf = id => {
        const b = switchRef.current?.querySelector(`[data-view="${id}"]`);
        return b && { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight };
    };
    const pickView = next => {
        const box = boxOf(next), el = thumbRef.current;
        if (box && el) {
            el.classList.remove('still');
            Object.assign(el.style, { transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.w}px`, height: `${box.h}px` });
            setThumb(t => t && { ...t, still: false });
        }
        setSwipeDir(null);
        React.startTransition(() => switchView(next));   // the view renders in slices, so the thumb moves meanwhile
    };
    // A view change slides; the first placement and a resize don't
    const viewNow = useRef(view);
    viewNow.current = view;
    const placeThumb = still => { const box = boxOf(viewNow.current); if (box) setThumb(t => ({ ...box, still: still || !t })); };
    useLayoutEffect(() => placeThumb(false), [view, pv]);
    useEffect(() => {
        const sw = switchRef.current;
        if (!sw || !window.ResizeObserver) return;
        const ro = new ResizeObserver(() => placeThumb(true));
        ro.observe(sw);
        for (const b of sw.querySelectorAll('button')) ro.observe(b);   // their own size settles later than the switch's
        return () => ro.disconnect();
    }, [pv]);

    useEffect(() => {
        if (view !== 'playing' || playing) return;
        Promise.all([loadPlaying(fetchJsonOnce, '../'), steamArtReady]).then(([p]) => setPlaying(p)).catch(() => setPlaying({ error: true, games: [], groups: {} }));
    }, [view]);
    const playingShown = useMemo(
        () => (playing?.games ?? []).filter(g => filter === 'all' || g.platform === filter),
        [playing, filter]
    );

    const fetchChunk = async (platform, i) => {
        const d = await fetch(`../data/${platform}/achievements/${i}.json`)
            .then(r => r.ok ? r.json() : { recentAchievements: [] })
            .catch(() => ({ recentAchievements: [] }));
        return (d.recentAchievements ?? []).map(
            platform === 'ra' ? normalizeRA : platform === 'xbox' ? normalizeXbox : normalizeSteam
        );
    };

    useEffect(() => {
        // getJson: the preview build reads the same files, once
        getJson('data/xbox/games/index.json')
            .then(d => setXboxGameIcons(Object.fromEntries(
                Object.entries(d.achievementProgress ?? {}).map(([id, g]) => [id, xboxImg(g.iconUrl, 64)])
            )))
            .catch(() => {});

        getJson('data/ra/art.json')
            .then(d => setRaArt(d?.games ?? {}))
            .catch(() => {});

        getJson('data/steam/games/index.json')
            .then(d => {
                const games = Object.entries(d.achievementProgress ?? {});
                setSteamGameIcons(Object.fromEntries(games.map(([id, g]) => [id, g.iconUrl ?? g.headerUrl]).filter(([, u]) => u)));
                setSteamHeaders(Object.fromEntries(games.filter(([, g]) => g.headerUrl).map(([id, g]) => [id, g.headerUrl])));
            })
            .catch(() => {});

        const year = new Date().getUTCFullYear();
        const playtimeOf = platform => Promise.all([year - 1, year].map(y =>
            fetch(`../data/${platform}/playtime/${y}.json`)
                .then(r => r.ok ? r.json() : null)
                .catch(() => null)
        )).then(files => files.flatMap(f => (f?.sessions ?? []).map(s => normalizeSession(platform, s, f.games))));
        Promise.all([playtimeOf('ra'), playtimeOf('steam'), steamArtReady]).then(([ra, steam]) => setPlaytime({ ra, steam }));

        const all = platform => Promise.all([1, 2, 3, 4].map(i => fetchChunk(platform, i)));
        Promise.all([all('ra'), all('steam'), all('xbox'), steamArtReady]).then(([ra, steam, xbox]) => {
            setChunks({ ra, steam, xbox });
            setLoading(false);
        });
    }, []);

    const withIcons = (list, icons) => list.map(a => icons[a.gameId] ? { ...a, gameIcon: icons[a.gameId] } : a);
    const shown = (platform) => chunks ? chunks[platform].slice(0, nextChunk - 1).flat() : [];
    // RA's placeholder icon → the square picked in the admin (assets/ra-icon.js)
    const raAchs    = useMemo(() => shown('ra').map(a => ({ ...a, gameIcon: raIcon(a.gameIcon, a.gameId, raArt) })), [chunks, nextChunk, raArt]);
    const steamAchs = useMemo(() => withIcons(shown('steam'), steamGameIcons), [chunks, nextChunk, steamGameIcons]);
    const xboxAchs  = useMemo(() => withIcons(shown('xbox'), xboxGameIcons), [chunks, nextChunk, xboxGameIcons]);

    // Heatmaps from every unlock of the year, in local days
    const heatOf = (platform) => chunks ? buildHeatmap(chunks[platform].flat(), a => a.unlockedAt) : {};
    const raHeatmap    = useMemo(() => heatOf('ra'),    [chunks]);
    const steamHeatmap = useMemo(() => heatOf('steam'), [chunks]);
    const xboxHeatmap  = useMemo(() => heatOf('xbox'),  [chunks]);

    // Play sessions with the number of unlocks each one produced (same platform + game,
    // unlocked between its start and end)
    const sessions = useMemo(() => {
        if (!playtime) return { ra: [], steam: [] };
        const withUnlocks = (platform) => {
            const unlocks = chunks ? chunks[platform].flat() : [];
            return playtime[platform].map(s => ({
                ...s,
                gameIcon: platform === 'ra' ? raIcon(s.gameIcon, s.gameId, raArt) : s.gameIcon,
                unlocks: unlocks.filter(a => a.gameId === s.gameId && (() => {
                    const t = toMs(a.unlockedAt);
                    return t >= s.startMs - UNLOCK_GRACE_MS && t <= s.endMs + UNLOCK_GRACE_MS;
                })()).length,
            }));
        };
        return { ra: withUnlocks('ra'), steam: withUnlocks('steam') };
    }, [playtime, chunks, raArt]);
    const raPlayHeatmap    = useMemo(() => buildPlaytimeHeatmap(sessions.ra),    [sessions]);
    const steamPlayHeatmap = useMemo(() => buildPlaytimeHeatmap(sessions.steam), [sessions]);

    const loadMore = useCallback(() => {
        if (view === 'playtime') { setVisibleDays(prev => prev + 30); return; }
        if (nextChunk > 4) return;
        setNextChunk(prev => prev + 1);
    }, [nextChunk, view]);

    const loadMoreRef = useRef(loadMore);
    useEffect(() => { loadMoreRef.current = loadMore; }, [loadMore]);

    useEffect(() => {
        const onScroll = () => setShowScrollTop(window.scrollY > 300);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const heatmapData = useMemo(() => {
        if (view === 'playtime') {
            if (filter === 'ra') return raPlayHeatmap;
            if (filter === 'steam') return steamPlayHeatmap;
            const merged = {};
            [raPlayHeatmap, steamPlayHeatmap].forEach(h => Object.entries(h).forEach(([day, d]) => {
                merged[day] = { count: (merged[day]?.count ?? 0) + d.count, sessions: (merged[day]?.sessions ?? 0) + d.sessions };
            }));
            return merged;
        }
        if (filter === 'ra') return raHeatmap;
        if (filter === 'steam') return steamHeatmap;
        if (filter === 'xbox') return xboxHeatmap;
        const merged = { ...raHeatmap };
        [steamHeatmap, xboxHeatmap].forEach(h => Object.entries(h).forEach(([day, d]) => {
            merged[day] = { count: (merged[day]?.count ?? 0) + (d.count ?? 0) };
        }));
        return merged;
    }, [view, filter, raHeatmap, steamHeatmap, xboxHeatmap, raPlayHeatmap, steamPlayHeatmap]);

    // A month's whole total (or the picked day's), whatever part of it is on screen
    const fmtMonth = (m) => {
        const n = selectedDay ? heatmapData[selectedDay]?.count ?? 0 : Object.entries(heatmapData).reduce((a, [k, d]) => k.startsWith(m) ? a + d.count : a, 0);
        return view === 'playtime' ? <b>{fmtTotal(n)}</b> : <><b>{n}</b> unlock{n !== 1 ? 's' : ''}</>;
    };
    // Tooltip and streak-circle text for a day
    const describeDay = (key) => {
        const d = heatmapData[key];
        if (!d) return key;
        if (view === 'playtime') return `${key} · ${fmtMinutes(d.count)} · ${d.sessions} session${d.sessions !== 1 ? 's' : ''}`;
        return `${key} · ${d.count} achievement${d.count !== 1 ? 's' : ''}`;
    };
    const cellLabel = (key) => {
        const d = heatmapData[key];
        if (!d) return '';
        // Circles are small: largest unit only (the tooltip keeps the exact time)
        return view === 'playtime' ? fmtMinutesShort(d.count) : d.count;
    };

    const streakInfo = useMemo(
        () => computeStreak(heatmapData, view === 'playtime' ? PLAYTIME_STREAK_MIN : 1),
        [heatmapData, view]
    );

    // Summary card: past-year total, active days and busiest day of the filtered heatmap,
    // and each platform's share of the year
    const yearFrom = addDays(todayKey(), -364);
    const sumYear = (h) => Object.entries(h).reduce((a, [k, d]) => k >= yearFrom ? a + (d.count ?? 0) : a, 0);
    const summaryStats = useMemo(() => {
        const min = view === 'playtime' ? PLAYTIME_STREAK_MIN : 1;
        let total = 0, active = 0, best = null;
        for (const [k, d] of Object.entries(heatmapData)) {
            if (k < yearFrom) continue;
            total += d.count;
            if (d.count >= min) active++;
            if (!best || d.count > best.count) best = { key: k, count: d.count };
        }
        const bestDay = { l: 'Best day', sub: best ? fmtDay(best.key, { day: '2-digit', month: 'short' }) : null };
        // The numbers roll to their new values when the platform filter changes (assets/roll.js)
        const r = (id, n, fmt) => <Roll id={`act:${view}:${id}`} value={n} fmt={fmt} />;
        return view === 'playtime' ? [
            { v: r('total', total, fmtTotal), l: 'Played', color: '#66c0f4' },
            { v: r('active', active), l: 'Days played' },
            { ...bestDay, v: best ? r('best', best.count, fmtMinutes) : '–' },
        ] : [
            { v: r('total', total), l: 'Unlocks', color: '#66c0f4' },
            { v: r('active', active), l: 'Active days' },
            { ...bestDay, v: best ? r('best', best.count) : '–' },
        ];
    }, [heatmapData, view]);
    const recentTotal = useMemo(
        () => streakInfo.last14.reduce((a, d) => a + (heatmapData[d.key]?.count ?? 0), 0),
        [streakInfo, heatmapData]
    );
    // Games touched in the last 14 days (the folded summary), for the filtered platforms
    const recentGames = useMemo(() => {
        const from = addDays(todayKey(), -13);
        const on = p => filter === 'all' || filter === p;
        const keys = new Set();
        if (view === 'playtime') {
            for (const p of ['ra', 'steam']) if (on(p)) for (const s of sessions[p]) if (dayKey(new Date(s.endMs)) >= from) keys.add(`${p}-${s.gameId}`);
        } else if (chunks) {
            for (const p of ['ra', 'steam', 'xbox']) if (on(p)) for (const a of chunks[p][0]) if (dayKey(a.unlockedAt) >= from) keys.add(`${p}-${a.gameId}`);
        }
        return keys.size;
    }, [view, filter, sessions, chunks]);
    const splitParts = useMemo(() => view === 'playtime' ? [
        { id: 'ra',    value: sumYear(raPlayHeatmap),    label: fmtTotal(sumYear(raPlayHeatmap)) },
        { id: 'steam', value: sumYear(steamPlayHeatmap), label: fmtTotal(sumYear(steamPlayHeatmap)) },
        { id: 'xbox',  value: null },
    ] : [
        { id: 'ra',    value: sumYear(raHeatmap),    label: sumYear(raHeatmap).toLocaleString() },
        { id: 'steam', value: sumYear(steamHeatmap), label: sumYear(steamHeatmap).toLocaleString() },
        { id: 'xbox',  value: sumYear(xboxHeatmap),  label: sumYear(xboxHeatmap).toLocaleString() },
    ], [view, raHeatmap, steamHeatmap, xboxHeatmap, raPlayHeatmap, steamPlayHeatmap]);

    const sourceAchs = useMemo(() => {
        const base = filter === 'ra' ? raAchs
            : filter === 'steam' ? steamAchs
            : filter === 'xbox' ? xboxAchs
            : [...raAchs, ...steamAchs, ...xboxAchs];
        return [...base].sort((a, b) => toMs(b.unlockedAt) - toMs(a.unlockedAt));
    }, [raAchs, steamAchs, xboxAchs, filter]);

    const loadedDays = useMemo(() => new Set(sourceAchs.map(a => dayKey(a.unlockedAt))), [sourceAchs]);

    // Auto-load next chunk when selected day has heatmap data but isn't loaded yet
    useEffect(() => {
        if (view !== 'achievements' || !selectedDay || !heatmapData[selectedDay] || loadedDays.has(selectedDay) || nextChunk > 4 || loadingMore) return;
        loadMoreRef.current();
    }, [selectedDay, loadedDays, nextChunk, loadingMore]);

    const displayAchs = useMemo(() => {
        if (!selectedDay) return sourceAchs;
        return sourceAchs.filter(a => dayKey(a.unlockedAt) === selectedDay);
    }, [sourceAchs, selectedDay]);

    // Day → sessions, like cheevo-tracker: a session is a run of consecutive unlocks
    // in the same game, so switching A → B → A gives three sessions in timeline order.
    // Newest session first; achievements inside a session are sorted newest first on render.
    const groups = useMemo(() => {
        const byDay = {};
        displayAchs.forEach(a => {
            const day = dayKey(a.unlockedAt);
            (byDay[day] ??= []).push(a);
        });
        return Object.entries(byDay)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([day, achs]) => {
                const sessions = [];
                [...achs].sort((a, b) => toMs(a.unlockedAt) - toMs(b.unlockedAt)).forEach(a => {
                    const last = sessions[sessions.length - 1];
                    if (last && last.platform === a.platform && last.gameId === a.gameId) last.achs.push(a);
                    else sessions.push({
                        platform: a.platform,
                        gameId: a.gameId,
                        gameName: a.gameName,
                        gameIcon: a.gameIcon,
                        consoleName: a.consoleName,
                        achs: [a],
                    });
                });
                sessions.reverse();
                return { day, achCount: achs.length, sessions };
            });
    }, [displayAchs]);

    // Playtime timeline: day → sessions, newest first. A session crossing midnight is
    // listed under both days; the day total comes from the heatmap (split by day).
    const playGroups = useMemo(() => {
        const base = filter === 'ra' ? sessions.ra : filter === 'steam' ? sessions.steam : [...sessions.ra, ...sessions.steam];
        const byDay = {};
        for (const s of base) for (const part of splitByDay(s.startMs, s.endMs)) (byDay[part.key] ??= []).push(s);
        return Object.entries(byDay)
            .filter(([day]) => !selectedDay || day === selectedDay)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([day, list]) => ({ day, minutes: heatmapData[day]?.count ?? 0, sessions: [...list].sort((a, b) => b.endMs - a.endMs) }));
    }, [sessions, filter, selectedDay, heatmapData]);

    // Share card (assets/share.js): the last 7 local days for the platform filter on screen, hours split at
    // midnight like the timeline, unlocks from achievement chunk 1, the most played games
    const shareWeek = useMemo(() => {
        if (!playtime || !chunks) return null;
        const on = p => filter === 'all' || filter === p;
        const keys = Array.from({ length: 7 }, (_, i) => addDays(todayKey(), i - 6));
        const idx = Object.fromEntries(keys.map((k, i) => [k, i]));
        const days = keys.map(k => ({ k, m: 0, u: 0 }));
        const per = {}, games = new Set();
        for (const p of ['ra', 'steam']) if (on(p)) for (const s of sessions[p]) {
            const parts = splitByDay(s.startMs, s.endMs), span = parts.reduce((a, x) => a + x.ms, 0);
            for (const x of parts) {
                const i = idx[x.key]; if (i == null) continue;
                const m = span ? s.minutes * x.ms / span : s.minutes;
                days[i].m += m;
                (per[`${p}-${s.gameId}`] ??= { p, id: String(s.gameId), name: s.gameName, icon: s.gameIcon, m: 0 }).m += m;
                if (m >= 1) games.add(`${p}-${s.gameId}`);
            }
        }
        for (const p of ['ra', 'steam', 'xbox']) if (on(p)) for (const a of chunks[p]?.[0] ?? []) {
            const i = idx[dayKey(a.unlockedAt)]; if (i != null) { days[i].u++; games.add(`${p}-${a.gameId}`); }
        }
        days.forEach(d => { d.m = Math.round(d.m); });
        const top = Object.values(per).filter(g => g.m >= 1).sort((a, b) => b.m - a.m).slice(0, 3).map(g => ({ ...g, m: Math.round(g.m) }));
        const minutes = days.reduce((a, d) => a + d.m, 0), unlocks = days.reduce((a, d) => a + d.u, 0);
        return minutes || unlocks ? { kind: 'week', label: 'Last 7 days', from: keys[0], to: keys[6], days, minutes, unlocks, games: games.size, top } : null;
    }, [playtime, chunks, sessions, filter]);

    // Scroll sentinel — reveal the next chunk (achievements) or 30 more days (playtime)
    const hasMore = view === 'playtime' ? visibleDays < playGroups.length : nextChunk <= 4;
    const timelineShown = !loading && (view === 'playtime' ? !!playtime && playGroups.length > 0 : groups.length > 0);
    useEffect(() => { if (timelineShown) timelineIntro.current = false; }, [timelineShown]);
    useEffect(() => {
        if (!sentinelRef.current || !hasMore || loadingMore) return;
        const observer = new IntersectionObserver(
            (entries) => { if (entries[0].isIntersecting) loadMoreRef.current(); },
            { rootMargin: '300px' }
        );
        observer.observe(sentinelRef.current);
        return () => observer.disconnect();
    }, [hasMore, nextChunk, visibleDays, view, loadingMore, loading]);

    // Playtime and Playing have no Xbox: both are measured in play time, which Xbox doesn't report
    const filters = useMemo(() => view !== 'achievements' ? [
        { id: 'all',   label: 'All' },
        { id: 'ra',    label: 'RA' },
        { id: 'steam', label: 'Steam' },
    ] : [
        { id: 'all',   label: 'All' },
        { id: 'ra',    label: 'RA' },
        { id: 'steam', label: 'Steam' },
        { id: 'xbox',  label: 'Xbox' },
    ], [view]);

    // The latest played game's art, blurred behind the header like the hub's and the profiles'
    const headArt = useMemo(() => {
        const s = [...sessions.ra, ...sessions.steam].sort((a, b) => b.endMs - a.endMs)[0];
        if (!s) return [];
        return (s.platform === 'steam' ? [steamHero(s.gameId), steamHeaders?.[s.gameId], `${STEAM_CDN}/${s.gameId}/header.jpg`]
            : [raArt?.[s.gameId]?.hero?.url, raArt?.[s.gameId]?.grid?.url]).filter(Boolean);
    }, [sessions, raArt, steamHeaders]);

    return (
        <div className="bg-[#171a21] text-[#c6d4df] min-h-screen flex flex-col font-sans selection:bg-[#66c0f4] selection:text-[#171a21]">
        <style>{`
            @keyframes flameFlicker {
                0%   { transform: scale(1)    rotate(0deg);  opacity: 1;    }
                25%  { transform: scale(1.12) rotate(4deg);  opacity: 0.85; }
                50%  { transform: scale(1.06) rotate(-3deg); opacity: 0.95; }
                75%  { transform: scale(1.10) rotate(2deg);  opacity: 0.88; }
                100% { transform: scale(1)    rotate(0deg);  opacity: 1;    }
            }
        `}</style>

            {/* Topbar */}
            <div className="page-topbar sticky top-0 z-50 bg-[#131a22] border-b border-[#101214] px-4 md:px-8 py-1.5 flex items-center gap-2 text-[10px]">
                <a href="../" className="sp-brand"><img src="../assets/favicon.svg" alt="" />Savepoint</a>
                <span className="text-[#2a475e]">›</span>
                <a href="../" data-site-user="" className="text-[#546270] font-bold tracking-[0.15em] uppercase hover:text-[#8f98a0] transition-colors"></a>
                <span className="text-[#2a475e]">›</span>
                <span className="text-[#c6d4df]">Activity</span>
            </div>

            {/* The preview build, or the current design */}
            {pv ? <ActivityPreview c={{ chunks, playtime, playing, view, pick: next => { setSwipeDir(null); if (next !== view) window.scrollTo({ top: 0, behavior: 'instant' }); switchView(next); }, filter, setFilter, day: selectedDay, setDay: setSelectedDay,
                heat: heatmapData, streakMin: view === 'playtime' ? PLAYTIME_STREAK_MIN : 1, share: shareWeek && (() => import('../assets/share.js').then(m => m.openShare({ kind: 'recap', recap: shareWeek }))),
                swipe: swipeDir === 'swipe', bodyRef: viewWrapRef }} /> : <>
            {/* Header */}
            <header className="ahead">
                <HeadArt sources={headArt} />
                <div className="ahead-in">
                    <div className="ahead-row">
                        <h1><Activity size={20} className="text-[#66c0f4]" /> Activity</h1>
                        {shareWeek && view !== 'playing' && (
                            <button className="share-btn anim-fade" aria-label="Share the last 7 days"
                                onClick={() => import('../assets/share.js').then(m => m.openShare({ kind: 'recap', recap: shareWeek }))}><Share2 size={14} /></button>
                        )}
                        {/* View switch */}
                        {/* Its own full-width row on mobile (three segments don't fit beside the title) */}
                        <div ref={switchRef} className="relative grid grid-cols-3 aswitch md:flex p-[2px] rounded-[3px] border border-[#2a475e] bg-[rgba(16,18,20,0.75)]" role="tablist">
                            {thumb && <span ref={thumbRef} aria-hidden="true" className={`seg-thumb ${thumb.still ? 'still' : ''}`} style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)`, width: thumb.w, height: thumb.h }} />}
                            {[['playtime', 'Playtime', Clock], ['achievements', 'Unlocks', Trophy], ['playing', 'Playing', Gamepad2]].map(([id, label, Icon]) => (
                                <button key={id} role="tab" data-view={id} aria-selected={view === id} onClick={() => pickView(id)}
                                    className={`relative flex items-center justify-center gap-1.5 text-[12.5px] font-medium px-3 py-2 md:py-1.5 rounded-[2px] transition-colors ${
                                        view === id ? `text-white ${thumb ? '' : 'bg-[#2a475e]'}` : 'text-[#8f98a0] hover:text-[#c6d4df]'
                                    }`}>
                                    <Icon size={12} /> {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </header>

            <main className="amain-w mx-auto px-4 md:px-8 pt-4 pb-6 flex-1 w-full flex flex-col gap-6">

                {/* Stable wrapper the swipe moves (the keyed view inside is replaced on every switch) */}
                <div ref={viewWrapRef}>
                {view === 'playing' ? (
                    // Games in rotation: no heatmap, it's about games, not days
                    <div key="playing" className={`${swipeDir === 'swipe' ? '' : 'anim-in'} flex flex-col gap-4`}>
                        <div className="frow" role="group" aria-label="Platform">
                            {filters.map(f => (
                                <button key={f.id} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}
                                    className={`fchip ${filter === f.id ? 'on' : ''}`}>{f.label}</button>
                            ))}
                        </div>
                        {!playing ? <PlayingSkeleton /> : playing.error ? (
                            <div className="text-[#8f98a0] text-[11px] py-4 italic text-center anim-fade">Could not load the games in rotation.</div>
                        ) : (
                            playingShown.length === 0 ? (
                                <div key={filter} className="text-[#8f98a0] text-[11px] py-4 italic text-center anim-fade">No games in rotation.</div>
                            ) : (
                                // One section per group; a group with no games is left out
                                <PlayingGroups key={filter} games={playingShown} raArt={raArt} />
                            )
                        )}
                    </div>
                ) : (
                    // Fades in on each Unlocks/Playtime switch
                    <div key={view} className={`${swipeDir === 'swipe' ? '' : 'anim-in'} acols`}>
                        {/* The platform filter drives everything below it */}
                        <div className="frow" role="group" aria-label="Platform">
                            {filters.map(f => (
                                <button key={f.id} onClick={() => { setFilter(f.id); setSelectedDay(null); }} aria-pressed={filter === f.id}
                                    className={`fchip ${filter === f.id ? 'on' : ''}`}>{f.label}</button>
                            ))}
                            {selectedDay && (
                                <button onClick={() => setSelectedDay(null)} className="ml-auto fchip on anim-fade">{fmtDay(selectedDay, { day: 'numeric', month: 'short' })} ✕</button>
                            )}
                        </div>

                        {/* Not re-keyed on the filter: its numbers roll and its bars move to the new values instead */}
                        {loading || (view === 'playtime' && !playtime) ? <div className="arail"><SummarySkeleton open={rail || undefined} /></div> : (
                            <div className="anim-fade arail">
                                <SummaryCard
                                    open={summaryOpen || rail}
                                    onToggle={toggleSummary}
                                    headline={{ recent: <Roll id={`act:${view}:recent`} value={recentTotal} fmt={view === 'playtime' ? fmtTotal : undefined} />, l: view === 'playtime' ? 'Played' : 'Unlocks', year: summaryStats[0].v, games: <Roll id={`act:${view}:games`} value={recentGames} />, gamesN: recentGames }}
                                    stats={summaryStats}
                                    split={splitParts}
                                    filter={filter}
                                    streakInfo={streakInfo}
                                    minLabel={view === 'playtime' ? `${PLAYTIME_STREAK_MIN} min+ a day` : null}
                                    recent={slim => <RecentDays slim={slim} streakInfo={streakInfo} heatmapData={heatmapData} cellLabel={cellLabel} describe={describeDay}
                                        selectedDay={selectedDay} onSelectDay={setSelectedDay} />}
                                    heatmap={<Heatmap heatmapData={heatmapData} filter={filter} selectedDay={selectedDay} onSelectDay={setSelectedDay} describe={describeDay} />}
                                />
                            </div>
                        )}

                        <div className="alist">
                        {/* Timeline */}
                        {view === 'playtime' ? (
                            !playtime || loading ? <LogSkeleton /> : playGroups.length === 0 ? (
                                <div key={`${filter}-${selectedDay}`} className="text-[#8f98a0] text-[11px] py-4 italic text-center anim-fade">No play sessions found.</div>
                            ) : (
                                <div key={`${filter}-${selectedDay}`} className="lgs anim-fade">
                                    {byMonth(playGroups.slice(0, selectedDay ? undefined : visibleDays)).map(({ m, days }) => (
                                        <LogMonth key={m} m={m} scale total={fmtMonth(m)}>
                                            {days.map(({ day, minutes, sessions: ds, i }) => (
                                                <LogDay key={day} day={day} style={seq(i)} total={new Set(ds.map(s => `${s.platform}-${s.gameId}`)).size > 1 ? fmtMinutes(minutes) : null}><PlayDay day={day} sessions={ds} /></LogDay>
                                            ))}
                                        </LogMonth>
                                    ))}
                                </div>
                            )
                        ) : loading ? <LogSkeleton /> : groups.length === 0 ? (
                            <div key={`${filter}-${selectedDay}`} className="text-[#8f98a0] text-[11px] py-4 italic text-center anim-fade">No achievements found.</div>
                        ) : (
                            <div key={`${filter}-${selectedDay}`} className="lgs anim-fade">
                                {byMonth(groups).map(({ m, days }) => (
                                    <LogMonth key={m} m={m} total={fmtMonth(m)}>
                                        {days.map(({ day, achCount, sessions, i }) => (
                                            <LogDay key={day} day={day} style={seq(i)} total={sessions.length > 1 ? <><Trophy size={9} />{achCount}</> : null}>
                                                {sessions.map(session => <GameSession key={session.achs[0].id} session={session} raArt={raArt} steamHeaders={steamHeaders} />)}
                                            </LogDay>
                                        ))}
                                    </LogMonth>
                                ))}
                            </div>
                        )}

                        {/* Scroll sentinel */}
                        {!loading && hasMore && (view === 'achievements' || !selectedDay) && (
                            <div ref={sentinelRef} className="py-4" />
                        )}
                        </div>
                    </div>
                )}
                </div>
            </main>
            </>}

            {/* Footer */}
            <footer className="bg-[#1b2838] border-t-2 border-[#2a475e] px-4 md:px-8 py-2.5 flex items-center gap-3 mt-auto">
                <div className="w-[3px] h-[18px] rounded-[1px] bg-[#66c0f4] opacity-50 shrink-0" />
                <p className="text-[10px] text-[#546270]">Savepoint · Combined activity</p>
                <a href="../" className="ml-auto text-[10px] text-[#546270] hover:text-[#66c0f4] transition-colors">← Back to hub</a>
            </footer>

            {/* Scroll-to-top */}
            {showScrollTop && (
                <button
                    onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                    className="scroll-top-btn anim-fade fixed bottom-14 right-4 z-50 w-10 h-10 bg-[#131a22] border border-[#2a475e] hover:border-[#66c0f4] hover:text-[#66c0f4] text-[#8f98a0] rounded-full flex items-center justify-center shadow-lg transition-all duration-200 active:scale-90"
                    title="Scroll to top"
                >
                    <ChevronDown size={16} className="rotate-180" />
                </button>
            )}

        </div>
    );
};

createRoot(document.getElementById('root')).render(<App />);
