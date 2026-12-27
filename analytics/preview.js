import React, { useState, useEffect, useMemo, useContext, createContext, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, EyeOff, CalendarDays, Gamepad2, Share2 } from 'lucide-react';
import { TabBar, useSwipeTabs } from '../assets/tabs.js';
import { TZ, dayKey, todayKey, addDays, keyToDate, splitByDay, fmtDayKey } from '../assets/time.js';
import { raIcon } from '../assets/ra-icon.js';
import { gameProps } from '../assets/game-sheet.js';
import { Roll } from '../assets/roll.js';
import { TitleHead, Pic, Stage, NoStage, pvGame, useAsync, useStuck } from '../assets/preview-kit.js';
import {
    RA_MEDIA, PLATFORMS, PLATFORM_COLOR, PLATFORM_LABEL, PLATFORM_SHORT, RARITY_TIERS, rarityTier, HEAT_RAMP,
    FARM_PER_HOUR, FARM_MIN_UNLOCKS, TILDE_TAG_COLORS, DAY_PARTS, DROPPED_MAX_MINUTES, DROPPED_IDLE_DAYS,
    COMEBACK_GAP_DAYS, COMEBACK_MIN_MINUTES, COMEBACK_MIN_UNLOCKS, BINGE_MIN_DAYS, BINGE_MIN_MINUTES, fmtMinutes,
    fmtHours, fmtNum, parseTitle, xboxImg, niceMax, median,
} from './utils.js';

// Playtime logging started in 2026 (data/{ra,steam}/playtime/{YYYY}.json)
const PLAYTIME_FIRST_YEAR = 2026;
const PLAYTIME_PLATFORMS = ['ra', 'steam'];
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hh = (h) => String(((h % 24) + 24) % 24).padStart(2, '0');

const fetchJson = (url) => fetch(url).then(r => (r.ok ? r.json() : null)).catch(() => null);

// ── Periods ───────────────────────────────────────────────────────────────────
// All ranges are local day keys (inclusive), so every metric uses the viewer's days.

// Calendar periods first (this month, this year), then the rolling ones. 30 days stays the default
const PERIODS = [
    { id: 'month', label: 'This month', group: 'Calendar' },
    { id: 'year',  label: 'This year',  group: 'Calendar' },
    { id: '30d',   label: '30 days',    group: 'Rolling' },
    { id: '3m',    label: '3 months',   group: 'Rolling' },
    { id: '12m',   label: '12 months',  group: 'Rolling' },
    { id: 'all',   label: 'All time',   group: 'Everything' },
];
const PERIOD_GROUPS = ['Calendar', 'Rolling', 'Everything'];

// Two day keys as short words: "1 – 21 Dec", "22 Nov – 21 Dec", "1 Apr 2025 – 21 Mar"; `year` adds the end's year
// when both are in the same one ("1 – 21 Dec 2026", the title row). A span crossing a year names both years
const fmtSpan = (a, b, year = false) => {
    const da = keyToDate(a), db = keyToDate(b), sameY = da.getFullYear() === db.getFullYear();
    const dm = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    const y = (d) => ` ${d.getFullYear()}`;
    if (!sameY) return `${dm(da)}${y(da)} – ${dm(db)}${year ? y(db) : ''}`;
    const left = da.getMonth() === db.getMonth() ? String(da.getDate()) : dm(da);
    return `${left} – ${dm(db)}${year ? y(db) : ''}`;
};

const monthStartKey = (key, back = 0) => {
    const d = keyToDate(key);
    const m = new Date(d.getFullYear(), d.getMonth() - back, 1);
    return dayKey(m);
};

const buildRange = (period, firstKey) => {
    const today = todayKey();
    if (period === '30d') {
        const startKey = addDays(today, -29);
        return { startKey, endKey: today, prevStartKey: addDays(today, -59), prevEndKey: addDays(today, -30), unit: 'day', prevLabel: 'previous 30 days' };
    }
    if (period === 'month') {
        // The 1st to today against the same days of last month (the 31st falls back to its last day)
        const startKey = monthStartKey(today), prevStartKey = monthStartKey(today, 1);
        const prevLast = addDays(startKey, -1), prevEndKey = `${prevStartKey.slice(0, 8)}${today.slice(8)}` > prevLast ? prevLast : `${prevStartKey.slice(0, 8)}${today.slice(8)}`;
        const prevName = keyToDate(prevStartKey).toLocaleDateString('en-GB', { month: 'long' });
        return { startKey, endKey: today, prevStartKey, prevEndKey, unit: 'day', prevLabel: `same days of ${prevName}` };
    }
    if (period === '3m') {
        // This month and the two before it, like 12 months
        const startKey = monthStartKey(today, 2);
        return { startKey, endKey: today, prevStartKey: monthStartKey(today, 5), prevEndKey: addDays(startKey, -1), unit: 'week', prevLabel: 'previous 3 months' };
    }
    if (period === '12m') {
        const startKey = monthStartKey(today, 11);
        return { startKey, endKey: today, prevStartKey: monthStartKey(today, 23), prevEndKey: addDays(startKey, -1), unit: 'month', prevLabel: 'previous 12 months' };
    }
    if (period === 'year') {
        const y = keyToDate(today).getFullYear();
        return { startKey: `${y}-01-01`, endKey: today, prevStartKey: `${y - 1}-01-01`, prevEndKey: `${y - 1}${today.slice(4)}`, unit: 'month', prevLabel: `same days of ${y - 1}` };
    }
    return { startKey: firstKey ?? today, endKey: today, prevStartKey: null, prevEndKey: null, unit: 'year', prevLabel: null };
};

const inRange = (key, a, b) => a != null && key >= a && key <= b;

// Bucket keys between two day keys for a unit. A week is keyed by its Monday.
const weekStartKey = (key) => addDays(key, -((keyToDate(key).getDay() + 6) % 7));
const bucketKeyOf = (key, unit) => (unit === 'day' ? key : unit === 'week' ? weekStartKey(key) : unit === 'month' ? key.slice(0, 7) : key.slice(0, 4));
const buildBuckets = (startKey, endKey, unit) => {
    const keys = [];
    if (unit === 'day') {
        for (let k = startKey; k <= endKey; k = addDays(k, 1)) keys.push(k);
    } else if (unit === 'week') {
        for (let k = weekStartKey(startKey); k <= endKey; k = addDays(k, 7)) keys.push(k);
    } else if (unit === 'month') {
        const d = keyToDate(startKey), end = endKey.slice(0, 7);
        for (let m = new Date(d.getFullYear(), d.getMonth(), 1); ; m.setMonth(m.getMonth() + 1)) {
            const k = dayKey(m).slice(0, 7);
            keys.push(k);
            if (k >= end) break;
        }
    } else {
        for (let y = Number(startKey.slice(0, 4)); y <= Number(endKey.slice(0, 4)); y++) keys.push(String(y));
    }
    return keys;
};
const bucketLabel = (k, unit) => {
    if (unit === 'day' || unit === 'week') return keyToDate(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    if (unit === 'month') return keyToDate(`${k}-01`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
    return k;
};

// ── Tooltip ───────────────────────────────────────────────────────────────────
// One fixed tooltip for the page. Marks call show(event, { title, rows }) on hover/focus.
// Rows lead with the value; the series is keyed by a short line in its color.

const TipContext = createContext({ show: () => {}, hide: () => {} });

const Tooltip = ({ tip }) => {
    if (!tip) return null;
    const left = Math.min(tip.x + 14, window.innerWidth - 220);
    const top = Math.min(tip.y + 14, window.innerHeight - 40 - tip.rows.length * 18);
    return (
        <div className="fixed z-[60] pointer-events-none bg-[#0e141b] border border-[#2a475e] rounded-[3px] px-2.5 py-2 shadow-lg min-w-[140px] max-w-[220px]"
            style={{ left, top }}>
            <div className="text-[11px] text-[#8f98a0] mb-1">{tip.title}</div>
            {tip.rows.map((r, i) => (
                <div key={i} className="flex items-center gap-1.5 text-[11px] leading-[18px]">
                    {r.color && <span className="w-2.5 h-[2px] shrink-0 rounded-full" style={{ background: r.color }} />}
                    <span className="text-white font-semibold">{r.value}</span>
                    <span className="text-[#8f98a0] truncate">{r.label}</span>
                </div>
            ))}
        </div>
    );
};

const useTip = (content) => {
    const { show, hide } = useContext(TipContext);
    return {
        onMouseMove: (e) => show(e, content()),
        onMouseLeave: hide,
        onFocus: (e) => { const r = e.currentTarget.getBoundingClientRect(); show({ clientX: r.right, clientY: r.top }, content()); },
        onBlur: hide,
        tabIndex: 0,
    };
};

// ── Building blocks ───────────────────────────────────────────────────────────

// Subset badge + subset name + tilde tags for an RA title (nothing for other platforms).
// Pair with parseTitle(name).baseTitle for the title itself.
const TitleMarks = ({ platform, name }) => {
    if (platform !== 'ra') return null;
    const { subsetName, isSubset, tags } = parseTitle(name);
    return (
        <>
            {isSubset && (
                <>
                    <span className="text-[7px] font-bold uppercase tracking-[0.07em] px-1 py-[1px] rounded-[2px] border border-[rgba(229,177,67,0.3)] bg-[rgba(229,177,67,0.1)] text-[#c8a84b] shrink-0">Subset</span>
                    <span className="text-[8px] text-[#c8a84b] truncate min-w-0">{subsetName}</span>
                </>
            )}
            {tags.map(tag => {
                const c = TILDE_TAG_COLORS[tag] || TILDE_TAG_COLORS.Prototype;
                return (
                    <span key={tag} className="text-[7px] font-bold uppercase tracking-[0.07em] px-1 py-[1px] rounded-[2px] shrink-0"
                        style={{ background: c.bg, border: `1px solid ${c.border}`, color: c.color }}>{tag}</span>
                );
            })}
        </>
    );
};

// What a card or section counts, as criteria chips (styles .crits / .crit in assets/ui.css):
// [{ icon, text, gold }], falsy entries skipped
const Crits = ({ items }) => {
    const list = (items ?? []).filter(Boolean);
    if (!list.length) return null;
    return (
        <div className="crits">
            {list.map((c, i) => {
                const Icon = c.icon;
                return <span key={i} className={`crit ${c.gold ? 'gold' : ''}`}>{Icon && <Icon />}{c.text}</span>;
            })}
        </div>
    );
};

// Segmented switch inside a card (one list or chart at a time)
// One "Hide" chip for the games left out of every section (farms, idle). Opens a checklist; the menu is
// fixed to the screen because the chip row scrolls sideways and would clip it. Each option names its
// first HIDE_NAMES games (the caller orders them by playtime in the period) and counts the rest
const HIDE_NAMES = 3;
// A menu under a filter chip (Hide, the period picker below 1024px): placed under the chip, kept on screen,
// closed by a tap outside, Escape, scrolling or resizing. Menus are portalled to <body> (ChipMenu): .frow fades its
// right edge with a mask while it can scroll, and a mask hides everything inside it, fixed menus too: the period
// menu vanished on the phone once "This year" made the row overflow (2026-12-21)
const useChipMenu = (width = 260) => {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState(null);
    const btnRef = useRef(null), menuRef = useRef(null);
    const toggle = () => {
        if (!open) {
            const r = btnRef.current.getBoundingClientRect();
            const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
            // Grows out of the chip: its origin is the chip's centre, relative to the menu
            setPos({ top: r.bottom + 6, left, ox: Math.round(r.left + r.width / 2 - left) });
        }
        setOpen(!open);
    };
    useEffect(() => {
        if (!open) return;
        const close = (e) => { if (!menuRef.current?.contains(e.target) && !btnRef.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
        const away = () => setOpen(false);
        document.addEventListener('pointerdown', close);
        document.addEventListener('keydown', esc);
        window.addEventListener('scroll', away, { passive: true });
        window.addEventListener('resize', away);
        return () => {
            document.removeEventListener('pointerdown', close);
            document.removeEventListener('keydown', esc);
            window.removeEventListener('scroll', away);
            window.removeEventListener('resize', away);
        };
    }, [open]);
    return { open, setOpen, pos, toggle, btnRef, menuRef };
};
const ChipMenu = ({ menuRef, pos, className, children }) => createPortal(
    <div ref={menuRef} role="menu" className={`fmenu fmenu-in ${className ?? ''}`} style={{ top: pos.top, left: pos.left, transformOrigin: `${pos.ox}px 0` }}>{children}</div>,
    document.body);
const HideMenu = ({ options }) => {
    const { open, pos, toggle, btnRef, menuRef } = useChipMenu();
    const hidden = options.filter(o => o.on).reduce((n, o) => n + (o.count ?? 0), 0);
    const anyOn = options.some(o => o.on);
    return (
        <>
            <button ref={btnRef} onClick={toggle} aria-haspopup="true" aria-expanded={open} aria-label="Hide games" title="Hide games" className={`fchip ${anyOn ? 'on' : ''}`}>
                <EyeOff size={13} /><span className="hidden sm:inline">Hide</span>{options.every(o => o.count != null) && <span className="n anim-fade">{hidden}</span>}
                <ChevronDown size={12} className={`fmenu-caret ${open ? 'open' : ''}`} />
            </button>
            {open && pos && (
                <ChipMenu menuRef={menuRef} pos={pos}>
                    {options.map(o => (
                        <button key={o.id} role="menuitemcheckbox" aria-checked={o.on} onClick={o.toggle} className="fmenu-row">
                            <span className={`fmenu-box ${o.on ? 'on' : ''}`}>{o.on && <Check size={11} strokeWidth={3} />}</span>
                            <span className="fmenu-b">
                                <span className="fmenu-t">{o.label}{o.count != null && <span className="n">{o.count}</span>}</span>
                                {o.names?.length > 0 && (
                                    <span className="fmenu-s">
                                        {o.names.slice(0, HIDE_NAMES).join(', ')}
                                        {o.names.length > HIDE_NAMES && <b> +{o.names.length - HIDE_NAMES} more</b>}
                                    </span>
                                )}
                            </span>
                        </button>
                    ))}
                </ChipMenu>
            )}
        </>
    );
};

// Period below 1024px: one chip naming the period, opening the periods in their groups, each with its dates
const PeriodMenu = ({ period, spans, onPick }) => {
    const { open, setOpen, pos, toggle, btnRef, menuRef } = useChipMenu(280);
    const cur = PERIODS.find(p => p.id === period);
    return (
        <>
            <button ref={btnRef} onClick={toggle} aria-haspopup="true" aria-expanded={open} aria-label={`Period: ${cur.label}`} className="fchip on lg:hidden">
                <CalendarDays size={13} />{cur.label}<ChevronDown size={12} className={`fmenu-caret ${open ? 'open' : ''}`} />
            </button>
            {open && pos && (
                <ChipMenu menuRef={menuRef} pos={pos} className="pmenu">
                    {PERIOD_GROUPS.map(g => (
                        <div key={g} className="pmenu-g">
                            <div className="pmenu-h">{g}</div>
                            {PERIODS.filter(p => p.group === g).map(p => (
                                <button key={p.id} role="menuitemradio" aria-checked={period === p.id} className={`pmenu-row ${period === p.id ? 'on' : ''}`}
                                    onClick={() => { onPick(p.id); setOpen(false); }}>
                                    {p.label}<span>{spans[p.id]}</span>
                                </button>
                            ))}
                        </div>
                    ))}
                </ChipMenu>
            )}
        </>
    );
};
// Period from 1024px: every period inline, the groups split by a line; the dates in each one's tooltip
const PeriodSeg = ({ period, spans, onPick }) => (
    <div className="pseg hidden lg:flex" role="group" aria-label="Period">
        {PERIODS.map((p, i) => (
            <React.Fragment key={p.id}>
                {i > 0 && p.group !== PERIODS[i - 1].group && <i />}
                <button aria-pressed={period === p.id} className={period === p.id ? 'on' : ''} title={spans[p.id]} onClick={() => onPick(p.id)}>{p.label}</button>
            </React.Fragment>
        ))}
    </div>
);

const Delta = ({ v }) => (v == null ? null : (
    <span className={`an-delta ${v > 0 ? 'up' : v < 0 ? 'down' : ''}`}>{v > 0 ? '▲' : v < 0 ? '▼' : '='} {Math.abs(v)}%</span>
));

const STEAM_CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';

// Day-of-week × hour grid; cells: [7][24] numbers
// Average unlocks: 0.43 → "0.43", 2.5 → "2.5"
// 3 → "3 days ago", 40 → "1 month ago", 400 → "1 year ago"
const agoLabel = (ms) => {
    const days = Math.floor((Date.now() - ms) / 86400000);
    const [n, unit] = days < 1 ? [0, 'today'] : days < 30 ? [days, 'day'] : days < 365 ? [Math.floor(days / 30), 'month'] : [Math.floor(days / 365), 'year'];
    return n ? `${n} ${unit}${n === 1 ? '' : 's'} ago` : 'today';
};

// Loading skeleton in the shape of the tab being opened: the real card frames (heights measured at phone
// and desktop width) with their insides drawn as shimmers, so a page opened on ?tab=time doesn't show
// Overview's shape and nothing jumps when the data lands
const S = ({ w = '100%', h = 10, r = 2, cls = '', style }) => <div className={`shimmer shrink-0 ${cls}`} style={{ width: w, height: h, borderRadius: r, ...style }} />;
// ── Data loading ──────────────────────────────────────────────────────────────

async function loadAll() {
    const [raProfile, steamProfile, xboxProfile, steamIndex, xboxIndex, steamWin, xboxWin, ...historyIdx] = await Promise.all([
        fetchJson('../data/ra/profile.json'),
        fetchJson('../data/steam/profile.json'),
        fetchJson('../data/xbox/profile.json'),
        fetchJson('../data/steam/games/index.json'),
        fetchJson('../data/xbox/games/index.json'),
        fetchJson('../data/steam/win-conditions.json'),
        fetchJson('../data/xbox/win-conditions.json'),
        ...PLATFORMS.map(p => fetchJson(`../data/${p}/history/index.json`)),
    ]);
    // RA wide art picked in the admin (hero, else banner), behind the top game card
    const raArt = (await fetchJson('../data/ra/art.json'))?.games ?? {};
    // Idle games (marked in the admin, General → Idle Games): left running, so their playtime isn't play.
    // Ids are "ra:45053" in the file, "ra-45053" here like every other game key
    const idle = new Set(((await fetchJson('../data/hub/idle-games.json'))?.games ?? []).map(id => String(id).replace(':', '-')));
    // Games hidden by hand (General → Hidden Games): left out of everything, like farms
    const hidden = new Set(((await fetchJson('../data/hub/hidden-games.json'))?.games ?? []).map(id => String(id).replace(':', '-')));

    // Unlocks, all years listed in each history index
    const unlockFiles = await Promise.all(PLATFORMS.flatMap((p, i) =>
        Object.keys(historyIdx[i]?.years ?? {}).map(y => fetchJson(`../data/${p}/history/${y}.json`).then(f => ({ p, f })))
    ));
    const unlocks = unlockFiles.flatMap(({ p, f }) => (f?.unlocks ?? []).map(u => ({ ...u, platform: p, ms: Date.parse(u.t) })));

    // Play sessions, every year since logging started
    const thisYear = new Date().getUTCFullYear();
    const years = Array.from({ length: thisYear - PLAYTIME_FIRST_YEAR + 1 }, (_, i) => PLAYTIME_FIRST_YEAR + i);
    const playFiles = await Promise.all(PLAYTIME_PLATFORMS.flatMap(p => years.map(y => fetchJson(`../data/${p}/playtime/${y}.json`).then(f => ({ p, f })))));
    const sessions = playFiles.flatMap(({ p, f }) => (f?.sessions ?? []).map(s => ({
        platform: p, gameId: String(s.gameId), minutes: s.minutes, startMs: Date.parse(s.start), endMs: Date.parse(s.end),
    })));

    // Game names / icons / consoles, keyed platform → id (string)
    const meta = { ra: {}, steam: {}, xbox: {} };
    const put = (p, id, m) => { meta[p][String(id)] = { ...meta[p][String(id)], ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) }; };
    for (const { p, f } of playFiles) for (const [id, g] of Object.entries(f?.games ?? {})) {
        put(p, id, { name: g.name, icon: g.icon ? (p === 'ra' ? `${RA_MEDIA}${g.icon}` : g.icon) : null, console: g.console });
    }
    for (const [id, g] of Object.entries(steamIndex?.achievementProgress ?? {})) put('steam', id, { name: g.gameName, icon: g.iconUrl, header: g.headerUrl, cover: g.coverUrl && !/portrait\.png/.test(g.coverUrl) ? g.coverUrl : null });   // headerUrl: a banner Steam moved
    for (const [id, g] of Object.entries(xboxIndex?.achievementProgress ?? {})) put('xbox', id, { name: g.gameName, icon: xboxImg(g.iconUrl, 64), art: xboxImg(g.heroUrl, 424) });
    const raGames = [...(raProfile?.gameAwardsAndProgress?.results ?? []), ...(raProfile?.recentlyPlayedGames ?? [])];
    for (const g of raGames) put('ra', g.gameId, { name: g.title, icon: g.imageIcon ? `${RA_MEDIA}${g.imageIcon}` : null, console: g.consoleName });
    // RA's placeholder icon → the square picked in the admin (assets/ra-icon.js)
    for (const [id, m] of Object.entries(meta.ra)) m.icon = raIcon(m.icon, id, raArt);

    // Completed games (gold): RA mastery, Steam perfect, Xbox 100%. Beaten is RA-only, used by the funnel.
    const awards = raProfile?.pageAwards?.visibleUserAwards ?? [];
    for (const a of awards) if (a.awardData) put('ra', a.awardData, { name: a.title, console: a.consoleName });
    const completions = [
        ...awards.filter(a => a.awardType === 'Mastery/Completion').map(a => ({ platform: 'ra', gameId: String(a.awardData), ms: Date.parse(a.awardedAt) })),
        ...(steamProfile?.perfectGames ?? []).map(g => ({ platform: 'steam', gameId: String(g.appId), ms: Date.parse(g.completedAt) })),
        ...(xboxProfile?.perfectGames ?? []).map(g => ({ platform: 'xbox', gameId: String(g.titleId), ms: Date.parse(g.completedAt) })),
    ].filter(c => !Number.isNaN(c.ms));

    // Beaten (Steam/Xbox): the game's win condition (ending achievements picked in the admin;
    // "or" = any, "and" = all) is met in the unlock history, or the game is at 100%.
    // Same rule as the Completions page, but checked against history instead of per-game files.
    const unlockedBy = {};
    for (const u of unlocks) (unlockedBy[`${u.platform}-${u.g}`] ??= new Set()).add(String(u.a));
    const beatenCount = (platform, winConditions, perfectIds) => {
        const beaten = new Set(perfectIds.map(String));
        for (const [id, cond] of Object.entries(winConditions ?? {})) {
            const names = (Array.isArray(cond) ? cond : cond.achievements ?? []).map(String);
            const mode = Array.isArray(cond) ? 'or' : (cond.mode || 'or');
            const got = unlockedBy[`${platform}-${id}`] ?? new Set();
            if (names.length && (mode === 'and' ? names.every(n => got.has(n)) : names.some(n => got.has(n)))) beaten.add(String(id));
        }
        return beaten.size;
    };

    const raProgress = raProfile?.gameAwardsAndProgress?.results ?? [];
    const funnel = {
        // RA's progress list only has games with an unlock, so there's no separate "played" stage
        ra: [
            ['Started', raProgress.filter(g => g.numAwarded > 0).length],
            ['Beaten', raProgress.filter(g => g.highestAwardKind).length],
            ['Mastered', raProgress.filter(g => /mastered|completed/.test(g.highestAwardKind ?? '')).length],
        ],
        steam: [
            ['Owned', steamProfile?.stats?.totalGames ?? 0],
            ['Played', steamProfile?.stats?.gamesWithPlaytime ?? 0],
            ['Started', Object.values(steamIndex?.achievementProgress ?? {}).filter(g => g.unlocked > 0).length],
            ['Beaten', beatenCount('steam', steamWin, (steamProfile?.perfectGames ?? []).map(g => g.appId))],
            ['Perfect', steamProfile?.stats?.perfectCount ?? 0],
        ],
        xbox: [
            ['Owned', xboxProfile?.stats?.totalGames ?? 0],
            ['Started', xboxProfile?.stats?.gamesStarted ?? 0],
            ['Beaten', beatenCount('xbox', xboxWin, (xboxProfile?.perfectGames ?? []).map(g => g.titleId))],
            ['Completed', xboxProfile?.stats?.perfectCount ?? 0],
        ],
    };

    // Current progress per game ("platform-id" → { unlocked, total }), for Most progress / Almost complete
    const progress = {};
    for (const [id, g] of Object.entries(steamIndex?.achievementProgress ?? {})) progress[`steam-${id}`] = { unlocked: g.unlocked ?? 0, total: g.total ?? 0 };
    for (const [id, g] of Object.entries(xboxIndex?.achievementProgress ?? {})) progress[`xbox-${id}`] = { unlocked: g.unlocked ?? 0, total: g.total ?? 0 };
    for (const g of raProgress) progress[`ra-${g.gameId}`] = { unlocked: g.numAwarded ?? 0, total: g.maxPossible ?? 0 };

    // Achievement farms: detected on Steam (needs lifetime playtime per game), plus the games marked in the
    // admin (General → Farm Games, any platform), minus the detected ones overruled there
    const farmMarks = (await fetchJson('../data/hub/farm-games.json')) ?? {};
    const notFarm = new Set((farmMarks.notFarms ?? []).map(id => String(id).replace(':', '-')));
    const farms = new Set([
        ...Object.entries(steamIndex?.achievementProgress ?? {})
            .filter(([, g]) => g.unlocked >= FARM_MIN_UNLOCKS && g.playtimeForever != null && g.unlocked / Math.max((g.playtimeForever ?? 0) / 60, 0.1) > FARM_PER_HOUR)
            .map(([id]) => `steam-${id}`).filter(k => !notFarm.has(k)),
        ...(farmMarks.farms ?? []).map(id => String(id).replace(':', '-')),
    ]);

    return { unlocks, sessions, meta, completions, funnel, progress, farms, idle, hidden, raArt };
}

// Session minutes split into local days: [{ key, minutes, s }]
const sessionDays = (sessions) => sessions.flatMap(s => {
    const parts = splitByDay(s.startMs, s.endMs);
    const span = parts.reduce((a, p) => a + p.ms, 0);
    return parts.map(p => ({ key: p.key, minutes: span ? s.minutes * (p.ms / span) : s.minutes, s }));
});

// Session minutes split into local hours of the week: [7][24]
const hourGrid = (sessions) => {
    const grid = Array.from({ length: 7 }, () => Array(24).fill(0));
    for (const s of sessions) {
        const span = s.endMs - s.startMs;
        if (span <= 0) { const d = new Date(s.endMs); grid[(d.getDay() + 6) % 7][d.getHours()] += s.minutes; continue; }
        for (let t = s.startMs; t < s.endMs;) {
            const d = new Date(t);
            const next = Math.min(new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1).getTime(), s.endMs);
            grid[(d.getDay() + 6) % 7][d.getHours()] += s.minutes * ((next - t) / span);
            t = next;
        }
    }
    return grid;
};

const pct = (cur, prev) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);

// ── Pieces ────────────────────────────────────────────────────────────────────
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';
const DESK = '(min-width: 1024px)';
const useDesk = (q = DESK) => {
    const [on, setOn] = useState(() => matchMedia(q).matches);
    useEffect(() => { const m = matchMedia(q), f = () => setOn(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
    return on;
};
// Every game opens its sheet with what the page already knows
const open = (g) => gameProps(g.p, g.id, { title: g.full, icon: g.icon });
const plural = (n, word) => `${fmtNum(n)} ${word}${n === 1 ? '' : 's'}`;

// The first picture of the list that loads
const Img = ({ list, ...rest }) => {
    const l = list.filter(Boolean), [i, setI] = useState(0);
    return l[i] ? <Pic key={l[i]} src={l[i]} onError={() => setI(i + 1)} {...rest} /> : null;
};
// The first picture of the list that loads, else the whole banner on its own blur (as Steam does), never a slice of it
const Cover = ({ list, head }) => {
    const l = list.filter(Boolean), [i, setI] = useState(0);
    return l[i] ? <Pic key={l[i]} className="ar" src={l[i]} onError={() => setI(i + 1)} /> : <><Img className="ar bl vb" list={head} /><Img className="wh" list={head} /></>;
};
// One game's picture filling its box: Steam's and Xbox's own art, RA's picked hero, else the icon sharp on its own blur.
// `wide` for lying boxes, `banner` for the store banner's shape; `whole` keeps a banner uncut where there's no other art
const Art = ({ g, wide, banner, whole, icon = true }) => {
    if (!g) return null;
    const head = [g.header, `${CDN}/${g.id}/header.jpg`];
    if (g.p === 'steam') {
        const list = banner ? [] : wide ? [`${CDN}/${g.id}/library_hero.jpg`] : [g.cover, `${CDN}/${g.id}/library_600x900.jpg`];
        return banner || (wide && !whole) ? <Img className="ar" list={[...list, ...head]} /> : <Cover list={list} head={head} />;
    }
    if (g.p === 'xbox') return <Img className="ar" list={[g.art, g.icon]} />;
    if (wide && g.hero) return <Img className="ar" list={[banner ? g.grid : null, g.hero]} />;
    return <><Img className="ar bl" list={[g.icon]} />{icon && <Img className="ic" list={[g.icon]} />}</>;
};
const Badge = ({ src, big }) => <span className={`bdg ${big ? 'big' : ''}`}>{src && <img src={src} alt="" className="anim-fade" />}</span>;
const Empty = ({ children }) => <div className="an-empty">{children}</div>;
const Switch = ({ items, value, onChange }) => (
    <span className="sw">{items.map(([id, label]) => <button key={id} aria-pressed={id === value} className={id === value ? 'on' : ''} onClick={() => onChange(id)}>{label}</button>)}</span>
);

// The trend as columns: one per week / month / year, as tall as its hours (or unlocks); the picked one is lit and its
// games are listed in ChapterCard
const Shelf = ({ list, cur, onPick, format }) => {
    const H = useDesk() ? 250 : 178, max = Math.max(...list.map(b => b.total)) || 1;
    return (
        <div className="shf anim-fade" style={{ '--h': `${H}px` }}>
            {list.map((b, i) => (
                <button key={b.key} disabled={!b.total} aria-pressed={b.key === cur.key} aria-label={`${b.long}, ${format(b.total)}`} className={`${b.key === cur.key ? 'on' : ''} ${b.total ? '' : 'none'}`} onClick={() => onPick(b.key)}>
                    <span className="shf-c"><i>{b.total > 0 && format(b.total)}</i><span className="shf-b an-grow" style={{ height: b.total ? Math.max(10, b.total / max * H) : 3, '--i': i * 3 }} /></span>
                    <small>{b.short}</small>
                </button>
            ))}
        </div>
    );
};
const ChapterCard = ({ c, metric }) => (
    <div className="chp">
        <div className="chp-h"><b>{c.long}</b><span>{metric === 'hours' ? fmtHours(c.total) : plural(c.total, 'unlock')} · {plural(c.games.length, 'game')}{c.done > 0 && <em> ★ {c.done}</em>}</span></div>
        {c.games.slice(0, 4).map((g, i) => (
            <a key={`${g.p}-${g.id}`} className="chp-g" {...open(g)}>
                <span className="chp-a"><Art g={g} wide banner /></span>
                <span className="chp-t"><span>{g.name}</span><i><u className="an-bfill" style={{ width: `${g.v / c.games[0].v * 100}%`, '--i': i }} /></i></span>
                <b>{metric === 'hours' ? fmtMinutes(g.v) : fmtNum(g.v)}</b>
            </a>
        ))}
    </div>
);

// Squarified treemap: every tile's area is its game's share
const squarify = (items, W, H) => {
    const out = [], tot = items.reduce((a, x) => a + x.v, 0);
    let r = { x: 0, y: 0, w: W, h: H }, left = items.map(x => ({ x, a: x.v / tot * W * H }));
    const sum = (row) => row.reduce((a, n) => a + n.a, 0);
    const worst = (row, s) => { const S = sum(row); return Math.max(...row.map(n => Math.max(s * s * n.a / (S * S), S * S / (s * s * n.a)))); };
    while (left.length) {
        const s = Math.min(r.w, r.h), row = [left[0]];
        while (row.length < left.length && worst([...row, left[row.length]], s) <= worst(row, s)) row.push(left[row.length]);
        const t = sum(row) / s; let o = 0;
        for (const n of row) { const l = n.a / t; out.push({ ...n.x, ...(r.w <= r.h ? { x: r.x + o, y: r.y, w: l, h: t } : { x: r.x, y: r.y + o, w: t, h: l }) }); o += l; }
        r = r.w <= r.h ? { x: r.x, y: r.y + t, w: r.w, h: r.h - t } : { x: r.x + t, y: r.y, w: r.w - t, h: r.h };
        left = left.slice(row.length);
    }
    return out;
};
// The biggest games as tiles (never so many that a name is cut to nothing), edge to edge under the header and the tabs: the areas
// are true below them, and the top row's pictures run on up behind. The other games are a line under it (GamesRest)
const TM_H = [370, 430];
const tmCut = (items, desk) => { const tot = items.reduce((a, x) => a + x.v, 0) || 1; return Math.max(1, items.filter((x, i) => i < (desk ? 11 : 7) && x.v / tot >= (desk ? 0.025 : 0.045)).length); };
const TreeMap = ({ items, format }) => {
    const desk = useDesk(), H = TM_H[+desk], [W, setW] = useState(document.documentElement.clientWidth);
    useEffect(() => { const f = () => setW(document.documentElement.clientWidth); f(); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
    return (
        <section className="tm anim-fade" style={{ height: `calc(var(--top) + ${H}px)` }}>
            {squarify(items.slice(0, tmCut(items, desk)), W, H).map(t => { const up = t.y < 1, h = t.h - (t.y + t.h > H - 1 ? 0 : 3); return (
                <a key={`${t.p}-${t.id}`} className={`tm-t ${t.w < 90 || t.h < 70 ? 's' : ''} ${t.x < 1 ? 'l' : ''}`} {...open(t)}
                    style={{ left: t.x, top: up ? 0 : `calc(var(--top) + ${t.y}px)`, width: t.w - (t.x + t.w > W - 1 ? 0 : 3), height: up ? `calc(var(--top) + ${h}px)` : h }}>
                    <Art g={t} wide={t.w / t.h > 1.15} whole={t.w / t.h < 2.1 && !up} /><span className="tm-n"><b>{format(t.v)}</b><em>{t.name}</em></span>
                </a>); })}
        </section>
    );
};
const GamesRest = ({ items, format }) => {
    const desk = useDesk(), rest = items.slice(tmCut(items, desk)), tot = items.reduce((a, x) => a + x.v, 0) || 1, rv = rest.reduce((a, x) => a + x.v, 0);
    return rest.length > 0 && <div className="tm-r">
        <span><b>{format(rv)}</b><small>{plural(rest.length, 'more game')} · {Math.round(rv / tot * 100)}%</small></span>
        <span className="tm-i">{rest.slice(0, desk ? 10 : 5).map(g => g.icon && <a key={`${g.p}-${g.id}`} aria-label={g.name} title={g.name} {...open(g)}><img src={g.icon} alt="" className={g.p === 'ra' ? 'px' : ''} /></a>)}</span>
    </div>;
};
// A tab's opening: one game's art behind the header and the tabs (the kit's stage), with what the tab has to say over it. The last
// picture stays while the next game's file loads
const Opening = ({ g, cls = '', swipe, children }) => {
    const full = useAsync(g ? `${g.p}-${g.id}` : null, () => pvGame(g.p, g.id, { name: g.full, icon: g.icon })), last = useRef(null);
    if (full) last.current = full;
    return <Stage g={(g && (full ?? last.current)) || undefined} size={SIZE} swipe={swipe} cls={cls}><>{children}</></Stage>;
};
const SIZE = [430, 480];
// "5h 37m" with small units
const Big = ({ min }) => { const h = Math.floor(Math.round(min) / 60), m = Math.round(min) % 60; return <span className="cp-bn">{h > 0 && <>{h}<em>h</em> </>}{(m > 0 || !h) && <>{m}<em>m</em></>}</span>; };

// Shades of play per hour, √ so one long evening doesn't dim the rest (as HEAT_RAMP, darker at the start)
const HEAT = ['#1d2630', '#12324a', '#1a5275', '#2a7bba', '#66c0f4'];
const shadeOf = (v, max) => { if (!v) return HEAT[0]; const r = Math.sqrt(v / max); return r >= 0.75 ? HEAT[4] : r >= 0.5 ? HEAT[3] : r >= 0.25 ? HEAT[2] : HEAT[1]; };
const MiniHeat = ({ grid }) => { const max = Math.max(...grid.flat()) || 1; return <span className="mh">{grid.flat().map((v, i) => <i key={i} style={{ background: shadeOf(v, max) }} />)}</span>; };

const PARTS = [['Night', 0, 5], ['Morning', 5, 12], ['Afternoon', 12, 17], ['Evening', 17, 22], ['', 22, 24]];
// The week as one board of squares: 7 days by 24 hours, or by 12 blocks of two hours on a phone, where 24 squares would
// be 11px wide. Every hour summed on top, the days on the right, the parts of the day under it; the most of each is
// bright. The headline is the busiest two hours; tapping a square (hovering it, or the arrow keys) puts that one there
const WeekBoard = ({ view, hasPlay }) => {
    const [heat, setHeat] = useState(hasPlay ? 'hours' : 'unlocks'), [at, setAt] = useState(null), touch = useRef(false);
    const Z = useDesk('(min-width: 640px)') ? 1 : 2, C = 24 / Z, N = C * 7; // hours in a square, squares in a day, in the week
    useEffect(() => setAt(null), [Z]);
    const un = heat === 'unlocks', grid = un ? view.unlockTotals : view.playGrid, format = un ? fmtNum : fmtMinutes;
    const short = un ? fmtNum : (v) => (v >= 60 ? `${Math.round(v / 60)}h` : `${Math.round(v)}m`);
    const peak = un ? view.unlockPeak : view.peakAt == null ? null : { at: view.peakAt, share: view.peak.share };
    const cells = grid.map(r => Array.from({ length: C }, (_, c) => r.slice(c * Z, c * Z + Z).reduce((a, v) => a + v, 0)));
    const flat = cells.flat(), max = Math.max(...flat) || 1, tot = flat.reduce((a, v) => a + v, 0);
    const hours = Array.from({ length: 24 }, (_, h) => grid.reduce((a, r) => a + r[h], 0)), days = grid.map(r => r.reduce((a, v) => a + v, 0));
    const hm = Math.max(...hours) || 1, dm = Math.max(...days) || 1, share = (a, b) => hours.slice(a, b).reduce((x, v) => x + v, 0) / (tot || 1) * 100;
    const lit = peak ? [peak.at, (peak.at + 1) % 168].map(x => Math.floor(x / Z)) : [], day = at != null ? Math.floor(at / C) : peak ? Math.floor(peak.at / 24) : -1;
    const h0 = at != null ? at % C * Z : 0, now = at != null ? cells[day][at % C] : 0, topDay = Math.max(...days.map(v => short(v).length));
    const parts = PARTS.map(([l, a, b]) => ({ l, span: b - a, v: l === 'Night' ? share(0, 5) + share(22, 24) : l ? share(a, b) : 0 })), topPart = tot ? Math.max(...parts.map(x => x.v)) : -1;
    const cell = (e) => { const v = e.target.dataset?.at; return v == null ? null : +v; };
    const keys = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -C, ArrowDown: C };
    return (
        <div>
            <div className="hd">
                <span className="hd-t" aria-live="polite">
                    <b className="big">{at != null ? `${WEEKDAYS[day]} ${hh(h0)}–${hh(h0 + Z)}` : peak ? `${WEEKDAYS[day]} ${hh(peak.at)}–${hh(peak.at + 2)}` : '–'}</b>
                    <small>{at != null ? `${format(now)} · ${Math.round(now / (tot || 1) * 1000) / 10}%` : peak ? `${peak.share}% of ${un ? 'unlocks' : 'play'}` : un ? 'No unlocks in this period' : 'No play in this period'}</small>
                </span>
                {hasPlay && <Switch items={[['hours', 'Hours'], ['unlocks', 'Unlocks']]} value={heat} onChange={(v) => { setHeat(v); setAt(null); }} />}
            </div>
            <div key={heat} className="hb anim-fade" tabIndex={0} role="group" aria-label={`${un ? 'Unlocks' : 'Hours played'} by weekday and hour, arrow keys read each square`}
                onPointerDown={(e) => { touch.current = e.pointerType !== 'mouse'; }}
                onClick={(e) => { if (touch.current) { const v = cell(e); setAt(v === at ? null : v); } }}
                onPointerMove={(e) => { if (e.pointerType === 'mouse') setAt(cell(e)); }}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setAt(null); }}
                onBlur={() => setAt(null)}
                onKeyDown={(e) => { if (keys[e.key]) { e.preventDefault(); setAt(((at ?? lit[0] ?? 0) + keys[e.key] + N) % N); } else if (e.key === 'Escape') setAt(null); }}>
                <span /><div className="hb-top">{cells[0].map((_, c) => <span key={c}>{hours.slice(c * Z, c * Z + Z).map((v, i) => { const h = c * Z + i; return <i key={h} className={`an-grow ${(at != null ? c === at % C : v && v === hm) ? 'on' : ''}`} style={{ height: `${Math.max(v ? 3 : 0, v / hm * 100)}%`, '--i': h }} />; })}</span>)}</div><span />
                {cells.map((r, d) => (
                    <React.Fragment key={d}>
                        <small className={d === day ? 'on' : ''}>{WEEKDAYS[d]}</small>
                        <div className="hb-r">{r.map((v, h) => { const k = d * C + h; return <i key={h} data-at={k} className={(at != null ? k === at : lit.includes(k)) ? 'pk' : ''} style={{ background: shadeOf(v, max) }} />; })}</div>
                        <div className="hb-d" style={{ '--n': topDay }}><i style={{ '--v': days[d] / dm }} className={days[d] && days[d] === dm ? 'on' : ''} /><b>{short(days[d])}</b></div>
                    </React.Fragment>
                ))}
                <span /><div className="hb-x">{(Z === 1 ? [0, 3, 6, 9, 12, 15, 18, 21] : [0, 4, 8, 12, 16, 20]).map(h => <small key={h}>{hh(h)}</small>)}</div><span />
                <span /><div className="hb-p">{parts.map((x, i) => <span key={i} className={x.v === topPart || (!x.l && parts[0].v === topPart) ? 'on' : ''} style={{ flex: x.span }}>{x.l && <><b>{Math.round(x.v)}%</b><small>{x.l}</small></>}</span>)}</div><span />
            </div>
        </div>
    );
};

// 24-hour ring of play (00 at the top, clockwise), each hour shaded by its minutes; the typical start time in the
// middle with a gold tick on the ring. Unlike the board it runs through midnight in one piece
const PlayClock = ({ byHour, start }) => {
    const max = Math.max(...byHour) || 1, C = 60, R1 = 45, R2 = 57;
    const pt = (r, h) => { const a = (h / 24) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)]; };
    const wedge = (h) => `M${pt(R2, h + 0.06)} A${R2},${R2} 0 0 1 ${pt(R2, h + 0.94)} L${pt(R1, h + 0.94)} A${R1},${R1} 0 0 0 ${pt(R1, h + 0.06)} Z`;
    const s = start != null ? start / 60 : null, [x1, y1] = pt(R1 - 3, s ?? 0), [x2, y2] = pt(R2 + 2.5, s ?? 0);
    return (
        <svg viewBox="0 0 120 120" className="clk" role="img" aria-label={`Play by hour of the day${s != null ? `, typical start ${clockOf(start)}` : ''}`}>
            {byHour.map((v, h) => <ClockWedge key={h} h={h} v={v} d={wedge(h)} fill={shadeOf(v, max)} />)}
            {[0, 6, 12, 18].map(h => { const [x, y] = pt(R1 - 7, h); return <text key={h} x={x} y={y} fontSize="8" fill="#8f98a0" textAnchor="middle" dominantBaseline="central">{hh(h)}</text>; })}
            {s != null && <>
                <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e5b143" strokeWidth="2.2" strokeLinecap="round" />
                <text className="clk-n" x={C} y={C + 2} fontSize="18" fill="#fff" textAnchor="middle">{clockOf(start)}</text>
                <text x={C} y={C + 13} fontSize="8" fill="#a9b6c2" textAnchor="middle">typical start</text>
            </>}
        </svg>
    );
};
const clockOf = (min) => `${hh(Math.floor(min / 60))}:${String(min % 60).padStart(2, '0')}`;
const ClockWedge = ({ h, v, d, fill }) => {
    const tip = useTip(() => ({ title: `${hh(h)}:00–${hh(h + 1)}:00`, rows: [{ value: fmtMinutes(v), label: 'played in total' }] }));
    return <path d={d} fill={fill} className="outline-none hover:brightness-150 focus:brightness-150" {...tip} />;
};

// The busiest day's sessions on a line from midnight to midnight
const DayLine = ({ d }) => <span className="dayl"><span>{d.segs.map((s, i) => <i key={i} style={{ left: `${s.a / 14.4}%`, width: `${Math.max(0.6, (s.b - s.a) / 14.4)}%` }} />)}</span>
    <span className="x">{['00', '06', '12', '18', '24'].map(x => <small key={x}>{x}</small>)}</span></span>;
// Left-aligned bars with their count: session lengths, rarity tiers
const CountBars = ({ rows }) => {
    const max = Math.max(...rows.map(r => r.n)) || 1;
    return <div className="len">{rows.map((r, i) => <div key={r.label}><span>{r.label}</span><i><u className="an-bfill" style={{ width: `${r.n ? Math.max(1.5, r.n / max * 100) : 0}%`, background: r.color, '--i': i }} /></i><b style={{ color: r.color }}>{fmtNum(r.n)}</b></div>)}</div>;
};
// Ranked rows: the game's banner, then the row itself fills behind the name, as far as its value
const RankRows = ({ rows, format, max: fixed, gx }) => {
    const max = fixed ?? Math.max(...rows.map(r => r.value));
    return (
        <div className="rk anim-fade">{rows.map((r, i) => { const g = gx(r.game.p, r.game.id); return (
            <a key={r.key} {...open(g)}>
                <span className="chp-a"><Art g={g} wide banner /></span>
                <span className="rk-b">
                    <u className="an-bfill" style={{ width: `${Math.max(1, r.value / max * 100)}%`, '--i': i }} />
                    <span className="rk-t"><em>{r.label}</em>{r.marks && <span>{r.marks}</span>}</span>
                    <b>{format(r.value)}</b>
                </span>
            </a>); })}
        </div>
    );
};
// New, Comebacks, Dropped: each game's banner with what its own list is about (`big` + `word`, then `fact`). New and
// Dropped are tiles: the achievements so far along the picture's edge, the picture in grey. Comebacks are rows, the
// break drawn as a line between its two days (`ends`). A lone game of any list is such a row too, larger
const Fresh = ({ kind, rows, gx, done }) => {
    const one = rows.length === 1, row = one || kind === 'back';
    return (
        <div className={`fr ${kind} anim-fade ${row ? 'row' : ''} ${one ? 'one' : ''}`}>{rows.map((r, i) => {
            const g = gx(r.game.p, r.game.id), num = <b>{r.big}{r.word && <i> {r.word}</i>}</b>, fill = <u className="an-bfill" style={{ width: `${r.pct}%`, '--i': i }} />;
            return (
                <a key={r.key} {...open(g)} className={done.has(r.key) ? 'g' : ''}>
                    <span className="fr-a"><Art g={g} wide banner />{!row && r.pct > 0 && <span className="fr-e">{fill}</span>}</span>
                    {row ? <span className="fr-o"><em>{r.label}</em><span className="fr-t">{num}{!one && <small>{r.fact}</small>}</span>
                        {kind === 'new' ? <span className="fr-e">{fill}</span> : <span className="fr-l"><i /><u /><i /></span>}
                        <span className="fr-d">{r.ends.map(t => <small key={t}>{t}</small>)}</span>{one && <small className="fr-s">{r.long}</small>}</span>
                        : <><em>{r.label}</em><span className="fr-t">{num}<small>{r.fact}</small></span></>}
                </a>); })}
        </div>
    );
};

// Placeholders in the shape of each tab, while the data loads
const SkStrip = ({ n = 4 }) => <div className="fs">{[...Array(n)].map((_, i) => <span key={i}><S w={48} h={19} /><S w={56} h={9} cls="mt-[8px]" /></span>)}</div>;
const SkTitle = () => <div className="mb-3"><S w={130} h={14} /></div>;
const SkLines = ({ n, h, gap = 11 }) => <div className="grid" style={{ gap }}>{[...Array(n)].map((_, i) => <S key={i} h={h} w={`${100 - i * 9}%`} />)}</div>;
const Skeleton = ({ tab }) => {
    if (tab === 'time') return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <div><div className="hd"><S w={150} h={43} /><span className="ml-auto"><S w={124} h={32} /></span></div><S h={321} cls="lg:!h-[435px]" /></div>
            <div className="two"><div className="dial"><S w={156} h={156} r={999} /><div className="dial-f">{[0, 1, 2].map(i => <span key={i}><S w={64} h={22} /><S w={90} h={9} cls="mt-2" /></span>)}</div></div>
                <div><SkTitle /><SkLines n={6} h={16} gap={7} /></div></div>
        </div>
    );
    if (tab === 'games') return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <div><div className="hd"><S w={150} h={27} /></div><div className="tm-r"><S w={130} h={40} /><S w={224} h={40} /></div></div>
            <div className="two"><div><SkTitle /><div className="rk">{[...Array(6)].map((_, i) => <S key={i} h={48} />)}</div></div><div><SkTitle /><div className="fr">{[...Array(6)].map((_, i) => <div key={i}><S h="auto" style={{ aspectRatio: '460/215' }} /><S w="70%" h={11} cls="mt-[11px]" /><S w="45%" h={11} cls="mt-[9px]" /></div>)}</div></div></div>
        </div>
    );
    if (tab === 'achievements') return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <div><SkTitle /><div className="mini6">{[...Array(5)].map((_, i) => <div key={i} className="grid gap-2 justify-items-center"><S w={52} h={52} /><S w={40} h={12} /><S w="90%" h={20} /></div>)}</div></div>
            <div className="two"><div><SkTitle /><SkLines n={5} h={16} gap={7} /></div><div><SkTitle /><div className="dn">{[...Array(6)].map((_, i) => <S key={i} h="auto" style={{ aspectRatio: '460/260' }} />)}</div></div></div>
            <div className="two"><div><SkTitle /><SkLines n={3} h={40} /></div><div><SkTitle /><SkLines n={4} h={36} gap={6} /></div></div>
        </div>
    );
    return (
        <div className="flex flex-col gap-5" aria-busy="true">
            <div className="ov">
                <div>
                    <div className="flex items-end gap-[5px] h-[222px] lg:h-[294px]">{[40, 62, 30, 78, 55, 100, 70].map((h, i) => <S key={i} cls="flex-1" h={`${h}%`} />)}</div></div>
                <div className="chp"><S h={42} r={0} />{[0, 1, 2, 3].map(i => <div key={i} className="chp-g"><S w={84} h={39} /><div className="flex-1"><S w="60%" h={12} /><S h={3} cls="mt-[9px]" /></div></div>)}</div>
            </div>
            <SkStrip />
            <div className="rec">{[0, 1, 2, 3].map(i => <S key={i} h={138} cls="lg:!h-[180px]" />)}</div>
        </div>
    );
};

// ── App ───────────────────────────────────────────────────────────────────────

const App = () => {
    const [data, setData] = useState(null);
    const [period, setPeriod] = useState(() => {
        const q = new URLSearchParams(location.search).get('period');
        return PERIODS.some(p => p.id === q) ? q : '30d';
    });
    const choosePeriod = (id) => {
        setPeriod(id);
        const url = new URL(location.href);
        if (id === '30d') url.searchParams.delete('period'); else url.searchParams.set('period', id);
        history.replaceState(null, '', url);
    };
    // Hide achievement farms everywhere (default on); ?farms=show turns it off
    const [hideFarms, setHideFarms] = useState(() => new URLSearchParams(location.search).get('farms') !== 'show');
    const toggleFarms = () => {
        const next = !hideFarms;
        setHideFarms(next);
        const url = new URL(location.href);
        if (next) url.searchParams.delete('farms'); else url.searchParams.set('farms', 'show');
        history.replaceState(null, '', url);
    };
    // Hide idle games everywhere (default on); ?idle=show turns it off
    const [hideIdle, setHideIdle] = useState(() => new URLSearchParams(location.search).get('idle') !== 'show');
    const toggleIdle = () => {
        const next = !hideIdle;
        setHideIdle(next);
        const url = new URL(location.href);
        if (next) url.searchParams.delete('idle'); else url.searchParams.set('idle', 'show');
        history.replaceState(null, '', url);
    };
    // Hide the games hidden in the admin everywhere (default on); ?hidden=show turns it off
    const [hideHidden, setHideHidden] = useState(() => new URLSearchParams(location.search).get('hidden') !== 'show');
    const toggleHidden = () => {
        const next = !hideHidden;
        setHideHidden(next);
        const url = new URL(location.href);
        if (next) url.searchParams.delete('hidden'); else url.searchParams.set('hidden', 'show');
        history.replaceState(null, '', url);
    };
    // Platform filter: All or one platform, scopes every section like the farm filter; ?platform=
    const [platform, setPlatform] = useState(() => {
        const q = new URLSearchParams(location.search).get('platform');
        return PLATFORMS.includes(q) ? q : 'all';
    });
    const choosePlatform = (id) => {
        setPlatform(id);
        const url = new URL(location.href);
        if (id === 'all') url.searchParams.delete('platform'); else url.searchParams.set('platform', id);
        history.replaceState(null, '', url);
    };
    // Series shown in the charts: every platform, or the selected one (colors stay fixed per platform)
    const units = platform === 'all' ? PLATFORMS : [platform];
    const plays = PLAYTIME_PLATFORMS.filter(p => units.includes(p));
    // Xbox reports no playtime: its view keeps the achievement sections only
    const hasPlay = plays.length > 0;
    const [tip, setTip] = useState(null);
    const [showScrollTop, setShowScrollTop] = useState(false);

    useEffect(() => { loadAll().then(setData); }, []);
    useEffect(() => {
        const onScroll = () => setShowScrollTop(window.scrollY > 300);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    const tipApi = useMemo(() => ({
        show: (e, content) => setTip({ x: e.clientX, y: e.clientY, ...content }),
        hide: () => setTip(null),
    }), []);

    // Derived once per load
    const base = useMemo(() => {
        if (!data) return null;
        const days = sessionDays(data.sessions);
        const unlocks = data.unlocks.map(u => ({ ...u, key: dayKey(new Date(u.ms)) }));
        const completions = data.completions.map(c => ({ ...c, key: dayKey(new Date(c.ms)) }));
        const firstUnlockKey = unlocks.reduce((m, u) => (u.key < m ? u.key : m), todayKey());
        const trackingKey = days.reduce((m, d) => (d.key < m ? d.key : m), todayKey());
        // First unlock per game (all time), for time-to-complete
        const firstUnlock = {};
        for (const u of data.unlocks) {
            const k = `${u.platform}-${u.g}`;
            if (!(k in firstUnlock) || u.ms < firstUnlock[k]) firstUnlock[k] = u.ms;
        }
        // Per game, all time: first and last activity (a session or an unlock) and minutes played
        const life = {};
        const touch = (k, ms) => {
            const x = (life[k] ??= { first: ms, last: ms, minutes: 0 });
            if (ms < x.first) x.first = ms;
            if (ms > x.last) x.last = ms;
            return x;
        };
        for (const s of data.sessions) touch(`${s.platform}-${s.gameId}`, s.startMs).minutes += s.minutes;
        for (const s of data.sessions) touch(`${s.platform}-${s.gameId}`, s.endMs);
        for (const u of data.unlocks) touch(`${u.platform}-${u.g}`, u.ms);
        // Per game, all time: every session start and unlock time, sorted (for comebacks)
        const acts = {};
        for (const s of data.sessions) (acts[`${s.platform}-${s.gameId}`] ??= []).push(s.startMs);
        for (const u of data.unlocks) (acts[`${u.platform}-${u.g}`] ??= []).push(u.ms);
        for (const a of Object.values(acts)) a.sort((x, y) => x - y);
        return { days, unlocks, completions, firstUnlockKey, trackingKey, firstUnlock, life, acts };
    }, [data]);

    const range = useMemo(() => buildRange(period, base?.firstUnlockKey), [period, base]);
    // Each period's dates for the picker: "1 – 21 Dec"; All time "since 2015"
    const spans = useMemo(() => Object.fromEntries(PERIODS.map(p => {
        if (p.id === 'all') return [p.id, base?.firstUnlockKey ? `since ${base.firstUnlockKey.slice(0, 4)}` : ''];
        const r = buildRange(p.id, base?.firstUnlockKey);
        return [p.id, fmtSpan(r.startKey, r.endKey)];
    })), [base]);

    // Hide menu: farms and idle games named by how much they'd move this period's numbers
    // (playtime, then unlocks: Xbox has no playtime), so the few names shown are the ones that matter
    const hideNames = useMemo(() => {
        if (!base) return null;
        const mins = {}, unl = {};
        for (const x of base.days) if (inRange(x.key, range.startKey, range.endKey)) mins[`${x.s.platform}-${x.s.gameId}`] = (mins[`${x.s.platform}-${x.s.gameId}`] || 0) + x.minutes;
        for (const u of base.unlocks) if (inRange(u.key, range.startKey, range.endKey)) unl[`${u.platform}-${u.g}`] = (unl[`${u.platform}-${u.g}`] || 0) + 1;
        const name = (k) => { const [p, ...id] = k.split('-'); return data.meta[p]?.[id.join('-')]?.name ?? k; };
        const order = (set) => [...set].sort((a, b) => (mins[b] || 0) - (mins[a] || 0) || (unl[b] || 0) - (unl[a] || 0)).map(name);
        return { farms: order(data.farms), idle: order(data.idle), hidden: order(data.hidden) };
    }, [base, range, data]);

    const view = useMemo(() => {
        if (!base) return null;
        const { trackingKey } = base;
        const { startKey, endKey, prevStartKey, prevEndKey } = range;
        const nameOf = (p, id) => data.meta[p][String(id)]?.name ?? `#${id}`;
        // The platform and farm filters scope every section below them
        const keep = (p, id) => (platform === 'all' || p === platform) && (!hideFarms || !data.farms.has(`${p}-${id}`)) && (!hideHidden || !data.hidden.has(`${p}-${id}`));
        // Idle games only lose their playtime (left running isn't play); their unlocks and completions count
        const keepPlay = (p, id) => keep(p, id) && (!hideIdle || !data.idle.has(`${p}-${id}`));
        const days = base.days.filter(x => keepPlay(x.s.platform, x.s.gameId));
        const unlocks = base.unlocks.filter(u => keep(u.platform, u.g));
        const completions = base.completions.filter(c => keep(c.platform, c.gameId));
        const sessions = data.sessions.filter(s => keepPlay(s.platform, s.gameId));

        // ── Totals for a range
        const totals = (a, b) => {
            const d = days.filter(x => inRange(x.key, a, b));
            const sess = sessions.filter(s => inRange(dayKey(new Date(s.endMs)), a, b));
            const u = unlocks.filter(x => inRange(x.key, a, b));
            const active = new Set([...d.filter(x => x.minutes >= 1).map(x => x.key), ...u.map(x => x.key)]);
            return {
                minutes: d.reduce((acc, x) => acc + x.minutes, 0),
                sessions: sess.length,
                avgSession: sess.length ? sess.reduce((acc, s) => acc + s.minutes, 0) / sess.length : 0,
                activeDays: active.size,
                unlocks: u.length,
                raPoints: u.filter(x => x.platform === 'ra').reduce((acc, x) => acc + (x.p || 0), 0),
                gamerscore: u.filter(x => x.platform === 'xbox').reduce((acc, x) => acc + (x.p || 0), 0),
                completions: completions.filter(c => inRange(c.key, a, b)).length,
            };
        };
        const cur = totals(startKey, endKey);
        const prev = prevStartKey ? totals(prevStartKey, prevEndKey) : null;
        // Playtime deltas only when the previous period was fully tracked
        const prevPlayTracked = prev && prevStartKey >= trackingKey;
        const playNote = startKey < trackingKey ? `since ${fmtDayKey(trackingKey)}` : null;

        // ── Trends
        const unit = range.unit;
        const playUnit = unit === 'year' ? 'month' : unit;
        const playBuckets = buildBuckets(playUnit === 'month' && unit === 'year' ? trackingKey : startKey, endKey, playUnit)
            .map(k => ({ key: k, label: bucketLabel(k, playUnit), values: {} }));
        const playIdx = Object.fromEntries(playBuckets.map((b, i) => [b.key, i]));
        for (const x of days) {
            if (!inRange(x.key, startKey, endKey)) continue;
            const b = playBuckets[playIdx[bucketKeyOf(x.key, playUnit)]];
            if (b) b.values[x.s.platform] = (b.values[x.s.platform] || 0) + x.minutes;
        }
        const unlockBuckets = buildBuckets(startKey, endKey, unit).map(k => ({ key: k, label: bucketLabel(k, unit), values: {} }));
        const unlockIdx = Object.fromEntries(unlockBuckets.map((b, i) => [b.key, i]));
        for (const u of unlocks) {
            if (!inRange(u.key, startKey, endKey)) continue;
            const b = unlockBuckets[unlockIdx[bucketKeyOf(u.key, unit)]];
            if (b) b.values[u.platform] = (b.values[u.platform] || 0) + 1;
        }

        // ── When you play
        const periodSessions = sessions.filter(s => inRange(dayKey(new Date(s.endMs)), startKey, endKey));
        const periodUnlocks = unlocks.filter(u => inRange(u.key, startKey, endKey));
        const playGrid = hourGrid(periodSessions);
        // Unlocks by hour: totals, and the average per weekday-hour (÷ how many of that weekday the
        // range has), so values mean the same on every range
        const unlockTotals = Array.from({ length: 7 }, () => Array(24).fill(0));
        for (const u of periodUnlocks) { const d = new Date(u.ms); unlockTotals[(d.getDay() + 6) % 7][d.getHours()]++; }
        const rangeWeekdays = Array(7).fill(0);
        for (let k = startKey; k <= endKey; k = addDays(k, 1)) rangeWeekdays[(keyToDate(k).getDay() + 6) % 7]++;
        const unlockGrid = unlockTotals.map((r, d) => r.map(v => (rangeWeekdays[d] ? v / rangeWeekdays[d] : 0)));

        // Habits, all from the playtime grid (RA + Steam)
        const playTotal = playGrid.flat().reduce((a, v) => a + v, 0);
        const share = (v) => (playTotal ? Math.round((v / playTotal) * 100) : 0);
        // Peak: busiest 2-hour window of the week (wraps across midnight and Sunday → Monday)
        const flat = playGrid.flat();
        let peakAt = 0;
        for (let i = 1; i < 168; i++) if (flat[i] + flat[(i + 1) % 168] > flat[peakAt] + flat[(peakAt + 1) % 168]) peakAt = i;
        const peakMinutes = flat[peakAt] + flat[(peakAt + 1) % 168];
        const peak = peakMinutes ? { label: `${WEEKDAYS[Math.floor(peakAt / 24)]} ${hh(peakAt % 24)}–${hh(peakAt % 24 + 2)}`, share: share(peakMinutes) } : null;
        const weekdayMinutes = playGrid.map(r => r.reduce((a, v) => a + v, 0));
        const favDay = weekdayMinutes.indexOf(Math.max(...weekdayMinutes));
        const weekendShare = share(weekdayMinutes[5] + weekdayMinutes[6]);
        const lateShare = share(playGrid.reduce((a, r) => a + r[0] + r[1] + r[2] + r[3] + r[4], 0));
        // Typical start: median start time, on a clock that starts at 05:00 so after-midnight play counts as late
        const startMins = periodSessions.map(s => { const d = new Date(s.startMs); return (d.getHours() * 60 + d.getMinutes() - 300 + 1440) % 1440; });
        const typicalStart = startMins.length ? Math.round(median(startMins) + 300) % 1440 : null;
        // Busiest single day
        const dayTotals = {};
        for (const x of days) if (inRange(x.key, startKey, endKey)) dayTotals[x.key] = (dayTotals[x.key] || 0) + x.minutes;
        const busiest = Object.entries(dayTotals).reduce((m, e) => (!m || e[1] > m[1] ? e : m), null);
        // Average per weekday: minutes on that weekday ÷ how many of them the tracked part of the period has
        const weekdayCount = Array(7).fill(0);
        for (let k = startKey < trackingKey ? trackingKey : startKey; k <= endKey; k = addDays(k, 1)) weekdayCount[(keyToDate(k).getDay() + 6) % 7]++;
        const platformGrids = Object.fromEntries(PLAYTIME_PLATFORMS.map(p => [p, hourGrid(periodSessions.filter(s => s.platform === p))]));
        // Time of day, overall and per platform
        const partsOf = (grid) => DAY_PARTS.map(p => ({ ...p, minutes: grid.reduce((a, r) => a + p.hours.reduce((b, h) => b + r[h], 0), 0) }));
        const dayParts = [
            { id: 'all', label: 'RA + Steam', parts: partsOf(playGrid) },
            ...PLAYTIME_PLATFORMS.map(p => ({ id: p, label: PLATFORM_LABEL[p], parts: partsOf(platformGrids[p]) })),
        ].map(r => ({ ...r, total: r.parts.reduce((a, x) => a + x.minutes, 0) }))
            .filter(r => r.total > 0 && (platform === 'all' || r.id !== 'all'));
        // Average per hour of the day, weekdays vs weekends: minutes in that hour ÷ tracked days of that kind
        const kindDays = { weekdays: weekdayCount.slice(0, 5).reduce((a, n) => a + n, 0), weekends: weekdayCount[5] + weekdayCount[6] };
        const hourAvg = Array.from({ length: 24 }, (_, h) => ({
            hour: h,
            weekdays: kindDays.weekdays ? [0, 1, 2, 3, 4].reduce((a, d) => a + playGrid[d][h], 0) / kindDays.weekdays : 0,
            weekends: kindDays.weekends ? (playGrid[5][h] + playGrid[6][h]) / kindDays.weekends : 0,
        }));
        const weekdayAvg = WEEKDAYS.map((label, i) => ({
            key: label, label,
            values: Object.fromEntries(PLAYTIME_PLATFORMS.map(p => [p, weekdayCount[i] ? platformGrids[p][i].reduce((a, v) => a + v, 0) / weekdayCount[i] : 0])),
        }));

        // ── Top games
        const perGame = {};
        const g = (p, id) => (perGame[`${p}-${id}`] ??= { platform: p, id: String(id), minutes: 0, unlocks: 0 });
        for (const x of days) if (inRange(x.key, startKey, endKey)) g(x.s.platform, x.s.gameId).minutes += x.minutes;
        for (const u of periodUnlocks) g(u.platform, u.g).unlocks++;
        // Sub line: platform dot + short name (RA: the console), then the list's own fact
        const gameRow = (x, value, sub) => ({
            key: `${x.platform}-${x.id}`,
            label: parseTitle(nameOf(x.platform, x.id)).baseTitle,
            marks: <TitleMarks platform={x.platform} name={nameOf(x.platform, x.id)} />,
            sub: <>
                <i className="an-pdot" style={{ background: PLATFORM_COLOR[x.platform] }} />
                <span className="shrink-0">{x.platform === 'ra' ? (data.meta.ra[x.id]?.console ?? 'RA') : PLATFORM_SHORT[x.platform]}</span>
                {sub != null && sub !== '' && <><span className="text-[#3a5068]">·</span><span className="truncate">{sub}</span></>}
            </>,
            value,
            color: PLATFORM_COLOR[x.platform],
            icon: data.meta[x.platform][x.id]?.icon ?? null,
            game: { p: x.platform, id: x.id, title: nameOf(x.platform, x.id), icon: data.meta[x.platform][x.id]?.icon ?? undefined },
        });
        const games = Object.values(perGame);
        const topHours = games.filter(x => x.minutes >= 1).sort((a, b) => b.minutes - a.minutes).slice(0, 8)
            .map(x => gameRow(x, x.minutes, null));
        // Most progress: share of each game's set earned in the period (sets of 10+), bigger sets first on ties
        const doneInPeriod = new Set(completions.filter(c => inRange(c.key, startKey, endKey)).map(c => `${c.platform}-${c.gameId}`));
        const mostProgress = games
            .map(x => ({ ...x, total: data.progress[`${x.platform}-${x.id}`]?.total ?? 0 }))
            .filter(x => x.unlocks && x.total >= 10)
            .map(x => ({ ...x, pct: Math.min(100, (x.unlocks / x.total) * 100) }))
            .sort((a, b) => b.pct - a.pct || b.total - a.total).slice(0, 8)
            .map(x => gameRow(x, x.pct, <>{x.unlocks} of {x.total}{doneInPeriod.has(`${x.platform}-${x.id}`) && <span className="text-[#e5b143]" title="Completed in this period"> ★</span>}</>));
        // Most days: local days with a session or an unlock in each game, more hours first on ties.
        // A habit vs a binge, which Most played can't show; Xbox counts its unlock days
        const dayCount = {};
        const dayOf = (p, id) => (dayCount[`${p}-${id}`] ??= { platform: p, id: String(id), days: new Set(), playDays: new Set(), minutes: 0, unlocks: 0 });
        for (const x of days) if (inRange(x.key, startKey, endKey) && x.minutes > 0) {
            const g = dayOf(x.s.platform, x.s.gameId);
            g.days.add(x.key); g.playDays.add(x.key); g.minutes += x.minutes;
        }
        for (const u of periodUnlocks) { const g = dayOf(u.platform, u.g); g.days.add(u.key); g.unlocks++; }
        const dayGames = Object.values(dayCount);
        const mostDays = [...dayGames].sort((a, b) => b.days.size - a.days.size || b.minutes - a.minutes).slice(0, 8)
            .map(x => gameRow(x, x.days.size, x.platform === 'xbox' ? `${x.unlocks} unlocks` : `${fmtMinutes(Math.round(x.minutes))} played`));
        // Binged: hours per day played (days with a session), games played on 2+ days and 2h+ in the period
        const binged = dayGames.filter(x => x.playDays.size >= BINGE_MIN_DAYS && x.minutes >= BINGE_MIN_MINUTES)
            .map(x => ({ ...x, perDay: x.minutes / x.playDays.size })).sort((a, b) => b.perDay - a.perDay).slice(0, 8)
            .map(x => gameRow(x, x.perDay, `${x.playDays.size} days · ${fmtMinutes(Math.round(x.minutes))}`));

        // ── Focus
        const topShare = cur.minutes && topHours.length ? Math.round((topHours[0].value / cur.minutes) * 100) : null;
        // Games per week: distinct games played or unlocked in, averaged over the period's weeks
        const perWeek = {};
        for (const x of days) if (inRange(x.key, startKey, endKey)) (perWeek[weekStartKey(x.key)] ??= new Set()).add(`${x.s.platform}-${x.s.gameId}`);
        for (const u of periodUnlocks) (perWeek[weekStartKey(u.key)] ??= new Set()).add(`${u.platform}-${u.g}`);
        const weekKeys = buildBuckets(startKey, endKey, 'week');
        const gamesPerWeek = weekKeys.length ? weekKeys.reduce((a, k) => a + (perWeek[k]?.size ?? 0), 0) / weekKeys.length : 0;
        // New games: first played or unlocked (all time) in the period. Ranked by lifetime play, so idle games stay out
        const newGames = Object.entries(base.life)
            .filter(([k, x]) => { const [p, ...id] = k.split('-'); return keepPlay(p, id.join('-')) && inRange(dayKey(new Date(x.first)), startKey, endKey); })
            .map(([k, x]) => { const [platform, ...id] = k.split('-'); return { platform, id: id.join('-'), key: k, ...x }; });
        const newDone = newGames.filter(x => doneInPeriod.has(x.key)).length;
        const shortDay = (ms) => { const d = new Date(ms); return d.toLocaleDateString('en-GB', d.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' }); };
        const got = (x) => data.progress[`${x.platform}-${x.id}`] ?? { unlocked: 0, total: 0 };
        // Xbox has no playtime, and a play of 5 minutes or less isn't logged: those carry their unlocks
        const playedFor = (x) => (x.minutes >= 1 ? { big: fmtMinutes(x.minutes), word: 'played' } : { big: plural(got(x).unlocked, 'unlock') });
        const newRows = [...newGames].sort((a, b) => b.minutes - a.minutes || b.last - a.last).slice(0, 6).map(x => {
            const { unlocked, total } = got(x), pct = total ? Math.floor(unlocked / total * 100) : 0, from = shortDay(x.first);
            return { ...gameRow(x, x.minutes, null), ...playedFor(x), pct: pct || (unlocked ? 1 : 0), fact: total ? `${from} · ${pct}%` : from,
                ends: total ? [`${unlocked} of ${total} unlocked`, `${pct}%`] : ['No achievements'], long: `Started ${from}` };
        });
        // Tried and dropped: first played in the period (after tracking began), under an hour in total,
        // and untouched for DROPPED_IDLE_DAYS. RA/Steam only: it needs playtime.
        const idleBefore = Date.now() - DROPPED_IDLE_DAYS * 86400000;
        const dropped = newGames
            .filter(x => x.platform !== 'xbox' && dayKey(new Date(x.first)) >= trackingKey && x.minutes < DROPPED_MAX_MINUTES && x.last < idleBefore)
            .sort((a, b) => b.last - a.last);
        const droppedRows = dropped.slice(0, 6).map(x => {
            const idle = `Idle ${plural(Math.floor((Date.now() - x.last) / 86400000), 'day')}`;
            return { ...gameRow(x, x.minutes, null), ...playedFor(x), fact: idle, ends: [`Last ${shortDay(x.last)}`, 'Today'], long: idle };
        });
        // Comebacks: the first session or unlock in the period that follows COMEBACK_GAP_DAYS+ without
        // either in that game (all time), with real play or unlocks since. Before playtime tracking only
        // unlocks are known, so a gap that starts there can hide sessions without unlocks
        const fromMs = keyToDate(startKey).getTime(), toMs = keyToDate(addDays(endKey, 1)).getTime();
        const comebacks = [];
        for (const [k, acts] of Object.entries(base.acts)) {
            const [p, ...rest] = k.split('-'), id = rest.join('-');
            if (!keepPlay(p, id)) continue;
            const i = acts.findIndex((ms, n) => ms >= fromMs && ms < toMs && n > 0 && ms - acts[n - 1] >= COMEBACK_GAP_DAYS * 86400000);
            if (i < 0) continue;
            const backKey = dayKey(new Date(acts[i]));
            const minutes = days.reduce((a, x) => (x.s.platform === p && x.s.gameId === id && x.key >= backKey && inRange(x.key, startKey, endKey) ? a + x.minutes : a), 0);
            const unl = periodUnlocks.reduce((a, u) => (u.platform === p && String(u.g) === id && u.key >= backKey ? a + 1 : a), 0);
            if (minutes < COMEBACK_MIN_MINUTES && unl < COMEBACK_MIN_UNLOCKS) continue;
            comebacks.push({ platform: p, id, minutes, unlocks: unl, gapDays: Math.round((acts[i] - acts[i - 1]) / 86400000), left: acts[i - 1], back: acts[i] });
        }
        comebacks.sort((a, b) => b.gapDays - a.gapDays);   // the longest break first
        const awayFor = d => (d >= 365 ? `${(d / 365).toFixed(1).replace('.0', '')} ${d < 383 ? 'year' : 'years'}` : `${Math.round(d / 30)} months`);
        const comebackRows = comebacks.slice(0, 5).map(x => ({
            ...gameRow(x, x.minutes, null), big: awayFor(x.gapDays), word: 'away',
            fact: x.minutes >= 1 ? `${fmtMinutes(x.minutes)} since` : `+${plural(x.unlocks, 'unlock')}`,
            ends: [shortDay(x.left), shortDay(x.back)],
            long: `${[x.minutes >= 1 && fmtMinutes(x.minutes), x.unlocks > 0 && plural(x.unlocks, 'unlock')].filter(Boolean).join(' · ')} since`,
        }));

        // ── Sessions
        // Sessions of 5 minutes or less aren't logged by the pipelines (launches, not play)
        const LENGTHS = [['<30m', 0, 30], ['30m–1h', 30, 60], ['1–2h', 60, 120], ['2–4h', 120, 240], ['4h+', 240, Infinity]];
        const lengthBuckets = LENGTHS.map(([label]) => ({ key: label, label, values: {} }));
        for (const s of periodSessions) {
            const i = LENGTHS.findIndex(([, lo, hi]) => s.minutes >= lo && s.minutes < hi);
            lengthBuckets[i].values[s.platform] = (lengthBuckets[i].values[s.platform] || 0) + 1;
        }
        const longest = periodSessions.reduce((m, s) => (!m || s.minutes > m.minutes ? s : m), null);

        // ── Rarity
        const rarity = PLATFORMS.map(p => {
            const list = periodUnlocks.filter(u => u.platform === p && u.r != null);
            const counts = Object.fromEntries(RARITY_TIERS.map(t => [t.id, 0]));
            for (const u of list) counts[rarityTier(u.r).id]++;
            return { platform: p, total: list.length, counts };
        }).filter(r => r.total);
        const rarest = periodUnlocks.filter(u => u.r != null).sort((a, b) => a.r - b.r).slice(0, 6);

        // ── Completions & time to complete
        const periodCompletions = completions.filter(c => inRange(c.key, startKey, endKey));
        // The latest completion (any time, same filters), shown when the period has none
        const lastDone = completions.reduce((m, c) => (!m || c.ms > m.ms ? c : m), null);
        const doneCard = (c) => c && ({ key: `${c.platform}-${c.gameId}`, ms: c.ms, platform: c.platform, id: String(c.gameId),
            name: parseTitle(nameOf(c.platform, c.gameId)).baseTitle, icon: data.meta[c.platform][c.gameId]?.icon ?? null });
        const daysToComplete = periodCompletions
            .map(c => { const f = base.firstUnlock[`${c.platform}-${c.gameId}`]; return f != null ? (c.ms - f) / 86400000 : null; })
            .filter(v => v != null && v >= 0);

        // ── RA by console
        const byConsole = {};
        const con = (id) => data.meta.ra[String(id)]?.console ?? 'Unknown';
        for (const x of days) if (x.s.platform === 'ra' && inRange(x.key, startKey, endKey)) (byConsole[con(x.s.gameId)] ??= { minutes: 0, unlocks: 0 }).minutes += x.minutes;
        for (const u of periodUnlocks) if (u.platform === 'ra') (byConsole[con(u.g)] ??= { minutes: 0, unlocks: 0 }).unlocks++;
        const consoleRows = (field) => Object.entries(byConsole).filter(([, v]) => v[field] >= 1)
            .sort(([, a], [, b]) => b[field] - a[field]).slice(0, 8)
            .map(([name, v]) => ({ key: name, label: name, value: v[field], color: PLATFORM_COLOR.ra }));

        // ── Highlights: wide art for the top game, play per hour of the day (all days), icons of new games
        const artOf = (p, id) => (p === 'steam' ? [`${STEAM_CDN}/${id}/library_hero.jpg`, data.meta.steam[id]?.header ?? `${STEAM_CDN}/${id}/header.jpg`]
            : p === 'ra' ? [data.raArt[id]?.hero?.thumb, data.raArt[id]?.grid?.thumb] : [data.meta.xbox[id]?.art]);
        const topGameFull = topHours[0] ? { ...topHours[0], platform: topHours[0].key.split('-')[0], id: topHours[0].key.split('-').slice(1).join('-') } : null;
        // ── Games with their art, the shelf's columns, the records
        const gx = (p, id) => { id = String(id); const m = data.meta[p][id] ?? {}; return { p, id, full: nameOf(p, id), name: parseTitle(nameOf(p, id)).baseTitle, icon: m.icon ?? null, header: m.header, cover: m.cover, art: m.art, hero: data.raArt[id]?.hero?.thumb, grid: data.raArt[id]?.grid?.thumb }; };
        const rank = (o) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => { const [p, ...r] = k.split('-'); return { ...gx(p, r.join('-')), v }; });
        const chap = (what) => {
            const u = period === '30d' || period === 'month' || period === '3m' ? 'week' : period === 'all' && what === 'unlocks' ? 'year' : 'month';
            const from = period === 'all' && what === 'hours' ? trackingKey : startKey, o = {}, dn = {};
            const src = what === 'hours' ? days.filter(x => inRange(x.key, startKey, endKey)).map(x => [x.key, `${x.s.platform}-${x.s.gameId}`, x.minutes]) : periodUnlocks.map(x => [x.key, `${x.platform}-${x.g}`, 1]);
            for (const [k, g, v] of src) { const b = (o[bucketKeyOf(k, u)] ??= {}); b[g] = (b[g] || 0) + v; }
            for (const c of completions) if (inRange(c.key, startKey, endKey)) dn[bucketKeyOf(c.key, u)] = (dn[bucketKeyOf(c.key, u)] || 0) + 1;
            return buildBuckets(from, endKey, u).map(k => { const games = rank(o[k] ?? {}), dt = u === 'month' ? keyToDate(`${k}-01`) : u === 'week' ? keyToDate(k < from ? from : k) : null;
                return { key: k, games, total: games.reduce((a, g) => a + g.v, 0), done: dn[k] || 0,
                    short: u === 'year' ? `’${k.slice(2)}` : u === 'month' ? dt.toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3) : String(dt.getDate()),
                    long: u === 'year' ? k : u === 'month' ? dt.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : fmtSpan(k < from ? from : k, addDays(k, 6) > endKey ? endKey : addDays(k, 6)) }; });
        };
        const chapters = { hours: chap('hours'), unlocks: chap('unlocks') };
        const byMetric = { hours: rank(Object.fromEntries(Object.entries(perGame).map(([k, x]) => [k, x.minutes >= 1 ? x.minutes : 0]))), unlocks: rank(Object.fromEntries(Object.entries(perGame).map(([k, x]) => [k, x.unlocks]))) };
        const played = byMetric.hours;
        const busiestDay = busiest && (() => { const o = {}, segs = []; for (const x of days) if (x.key === busiest[0]) { const k = `${x.s.platform}-${x.s.gameId}`; o[k] = (o[k] || 0) + x.minutes; }
            const t0 = keyToDate(busiest[0]).getTime(); for (const s of sessions) { const a = (s.startMs - t0) / 60000, b = (s.endMs - t0) / 60000; if (b > 0 && a < 1440) segs.push({ a: Math.max(0, a), b: Math.min(1440, b) }); }
            const g = rank(o); return { key: busiest[0], minutes: busiest[1], games: g, top: g[0], segs }; })();
        const uf = unlockTotals.flat(), ut = uf.reduce((a, v) => a + v, 0); let ui = 0; for (let i = 1; i < 168; i++) if (uf[i] + uf[(i + 1) % 168] > uf[ui] + uf[(ui + 1) % 168]) ui = i;
        const unlockPeak = ut ? { at: ui, label: `${WEEKDAY_NAMES[Math.floor(ui / 24)]} ${hh(ui % 24)}–${hh(ui % 24 + 2)}`, share: Math.round((uf[ui] + uf[(ui + 1) % 168]) / ut * 100) } : null;
        const seenG = new Set(), rarestEach = periodUnlocks.filter(u => u.r != null).sort((a, b) => a.r - b.r).filter(u => !seenG.has(`${u.platform}-${u.g}`) && seenG.add(`${u.platform}-${u.g}`)).slice(0, 6);
        const hourAll = Array.from({ length: 24 }, (_, h) => playGrid.reduce((a, r) => a + r[h], 0));
        const newIcons = [...newGames].sort((a, b) => b.minutes - a.minutes || b.last - a.last).slice(0, 5)
            .map(x => ({ key: x.key, icon: data.meta[x.platform][x.id]?.icon ?? null }));

        // ── Share card (assets/share.js): the period by the same rules as the page. 30 days, 3 months, 12 months and
        // this year have their own card (Thirty, Season, Year); every period, All time too, gets the period cards of
        // assets/share-period.js (Clock, Week, Lead, Bands, Rarest) from `rhythm`, `games` and `rare` below
        const shareRecap = (() => {
            const dayMin = {}, dayUn = {}, dayGame = {};
            for (const x of days) if (inRange(x.key, startKey, endKey)) {
                dayMin[x.key] = (dayMin[x.key] || 0) + x.minutes;
                const gk = `${x.s.platform}-${x.s.gameId}`;
                (dayGame[x.key] ??= {})[gk] = (dayGame[x.key][gk] || 0) + x.minutes;
            }
            for (const u of periodUnlocks) dayUn[u.key] = (dayUn[u.key] || 0) + 1;
            const keys = [];
            for (let k = startKey; k <= endKey; k = addDays(k, 1)) keys.push(k);
            const gameOf = (gk, m) => { const [p, ...rest] = gk.split('-'); const id = rest.join('-');
                return { p, id, name: nameOf(p, id), icon: data.meta[p][id]?.icon ?? null, m: Math.round(m) }; };   // the full RA title: the card shows its subset and tags
            const span = ks => { const per = {}; let m = 0, u = 0, act = 0;
                for (const k of ks) { m += dayMin[k] || 0; u += dayUn[k] || 0; if ((dayMin[k] || 0) >= 1 || dayUn[k]) act++;
                    for (const [gk, v] of Object.entries(dayGame[k] || {})) per[gk] = (per[gk] || 0) + v; }
                const top = Object.entries(per).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([gk, v]) => gameOf(gk, v));
                return { minutes: Math.round(m), unlocks: u, active: act, games: Object.keys(per).length, top }; };
            const all = span(keys);
            const dMin = prev && prevPlayTracked ? pct(cur.minutes, prev.minutes) : null;
            const label = PERIODS.find(p => p.id === period).label;
            // Rhythm: the playtime grid of the page (RA + Steam, sessions split across local hours)
            const rhythm = !playTotal ? null : {
                total: Math.round(playTotal), grid: playGrid.map(r => r.map(v => Math.round(v))), hours: hourAll.map(v => Math.round(v)),
                peak: { day: Math.floor(peakAt / 24), hour: peakAt % 24, share: share(peakMinutes) },
                weekdays: weekdayMinutes.map(v => Math.round(v)), fav: favDay, favShare: share(weekdayMinutes[favDay]),
                weekend: weekendShare, late: lateShare, start: typicalStart,
                parts: DAY_PARTS.map(p => ({ name: p.label, range: p.range, share: share(playGrid.reduce((a, r) => a + p.hours.reduce((b, h) => b + r[h], 0), 0)) })),
            };
            // Top games: Most played, with the days played, unlocks in the period and ★ when completed in it
            const gameDays = {};
            for (const x of days) if (x.minutes > 0 && inRange(x.key, startKey, endKey)) (gameDays[`${x.s.platform}-${x.s.gameId}`] ??= new Set()).add(x.key);
            const played = games.filter(x => x.minutes >= 1).sort((a, b) => b.minutes - a.minutes);
            const playMin = played.reduce((a, x) => a + x.minutes, 0);
            const top = played.slice(0, 5).map(x => ({ p: x.platform, id: x.id, name: nameOf(x.platform, x.id), console: data.meta[x.platform][x.id]?.console,
                icon: data.meta[x.platform][x.id]?.icon ?? null, m: Math.round(x.minutes), share: playMin ? x.minutes / playMin * 100 : 0,
                days: gameDays[`${x.platform}-${x.id}`]?.size ?? 0, unlocks: x.unlocks, done: doneInPeriod.has(`${x.platform}-${x.id}`) }));
            // Rarest finds: one unlock per game (a game can fill the page's list on its own), and the tier counts
            const rated = periodUnlocks.filter(u => u.r != null), tiers = RARITY_TIERS.map(() => 0), seen = new Set();
            for (const u of rated) tiers[RARITY_TIERS.indexOf(rarityTier(u.r))]++;
            const rareList = [...rated].sort((a, b) => a.r - b.r).filter(u => !seen.has(`${u.platform}-${u.g}`) && seen.add(`${u.platform}-${u.g}`)).slice(0, 5)
                .map(u => ({ p: u.platform, id: String(u.g), a: String(u.a), n: u.n, r: u.r, game: nameOf(u.platform, u.g), console: data.meta[u.platform][String(u.g)]?.console, icon: data.meta[u.platform][String(u.g)]?.icon ?? null }));
            const since = startKey < trackingKey ? keyToDate(trackingKey).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(period === 'all' ? { year: 'numeric' } : {}) }) : null;
            const base = { kind: period, label: period === '30d' ? 'Last 30 days' : label, from: startKey, to: endKey, ...all, sessions: cur.sessions, dMin,
                platform, since, rhythm, played: { count: played.length, top },
                // Mosaic (assets/share-art.js): every game by play time
                wall: played.map(x => ({ p: x.platform, id: x.id, name: nameOf(x.platform, x.id), icon: data.meta[x.platform][x.id]?.icon ?? null, m: x.minutes })), rare: { list: rareList, tiers, rated: rated.length } };
            if (period === 'all') return base;
            const bars = () => keys.map(k => ({ k, m: Math.round(dayMin[k] || 0), u: dayUn[k] || 0 }));
            if (period === '30d') return { ...base, bars: bars() };
            // This month: the Thirty card with the month's days and its own words
            if (period === 'month') { const d = keyToDate(endKey), last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() === d.getDate();
                return { ...base, bars: bars(), lab: `${d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}${last ? '' : ' so far'}`, vs: range.prevLabel }; }
            if (period === '3m') {
                const months = [0, 1, 2].map(i => { const a = monthStartKey(startKey, -i), ks = keys.filter(k => k.slice(0, 7) === a.slice(0, 7));
                    return { name: keyToDate(a).toLocaleDateString('en-GB', { month: 'long' }), partial: i === 2, ...span(ks) }; });
                const weeks = [];
                for (let i = 0; i < keys.length; i += 7) weeks.push({ m: keys.slice(i, i + 7).reduce((n, k) => n + (dayMin[k] || 0), 0) });
                return { ...base, months, weeks, year: keyToDate(endKey).getFullYear() };
            }
            // 12 months / this year: unlocks per month; this year shows the months still to come as empty
            const first = keyToDate(startKey), y = keyToDate(endKey).getFullYear();
            const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(first.getFullYear(), first.getMonth() + i, 1), mk = dayKey(d).slice(0, 7);
                return { l: d.toLocaleDateString('en-GB', { month: 'narrow' }), u: keys.filter(k => k.startsWith(mk)).reduce((n, k) => n + (dayUn[k] || 0), 0), future: mk > endKey.slice(0, 7) }; });
            return { ...base, months, finished: cur.completions, title: period === 'year' ? `${y}${endKey.endsWith('-12-31') ? '' : ' so far'}` : 'Last 12 months' };
        })();

        return {
            shareRecap, gx, chapters, byMetric, played, busiestDay, playGrid, unlockPeak, rarestEach, doneSet: doneInPeriod,
            artOf, topGameFull, hourAll, newIcons, weekdayMinutes, peakAt: peakMinutes ? peakAt : null,
            cur, prev, prevPlayTracked, playNote,
            playBuckets, unlockBuckets, playUnit, unit,
            unlockGrid, unlockTotals, topHours,
            mostProgress, mostDays, binged,
            peak, favDay: weekdayMinutes[favDay] ? favDay : null, favDayShare: share(weekdayMinutes[favDay]), weekendShare, lateShare,
            typicalStart, busiest, dayParts, playTotal, weekdayAvg, hourAvg, kindDays,
            hourMax: niceMax(Math.max(0, ...hourAvg.flatMap(r => [r.weekdays, r.weekends]))),
            topShare, topGame: topHours[0] ?? null, gamesPerWeek, newCount: newGames.length, newDone, newRows,
            droppedCount: dropped.length, droppedRows, comebackCount: comebacks.length, comebackRows,
            farmsHidden: hideFarms ? [...data.farms].filter(k => platform === 'all' || k.startsWith(`${platform}-`)).length : 0,
            lengthBuckets, longest, sessionCount: periodSessions.length,
            medianSession: median(periodSessions.map(s => s.minutes)),
            rarity, rarest, periodCompletions, daysToComplete,
            lastDone: doneCard(lastDone), doneGames: [...periodCompletions].sort((a, b) => b.ms - a.ms).slice(0, 6).map(doneCard),
            consoleHours: consoleRows('minutes'), consoleUnlocks: consoleRows('unlocks'),
            nameOf,
        };
    }, [base, range, data, hideFarms, hideIdle, hideHidden, period, platform]);

    const d = (k, play) => (view?.prev && (!play || view.prevPlayTracked) ? pct(view.cur[k], view.prev[k]) : null);

    // Tabs (assets/tabs.js): sticky bar, swipe on phones, kept in the URL as ?tab= (absent = overview)
    const TABS = [
        { id: 'overview', label: 'Overview', color: '#66c0f4' },
        { id: 'time',     label: 'Time', color: '#66c0f4' },
        { id: 'games',    label: 'Games', color: '#66c0f4' },
        { id: 'achievements', label: 'Achievements', color: '#e5b143' },
    ];
    const [tab, setTabState] = useState(() => {
        const q = new URLSearchParams(location.search).get('tab');
        return TABS.some(t => t.id === q) ? q : 'overview';
    });
    const headRef = useRef(null), stuck = useStuck(headRef);
    const tabContentRef = useRef(null);
    const setTab = (id) => {
        setTabState(id);
        const url = new URL(location.href);
        if (id === 'overview') url.searchParams.delete('tab'); else url.searchParams.set('tab', id);
        history.replaceState(null, '', url);
        window.scrollTo(0, 0);   // every tab opens on its stage
    };
    const tabPeeks = {
        overview: ['stage', 'chips', 'heatmap'],
        time: ['stage', 'chips', 'heatmap'],
        games: ['stage', 'chips', 'list'],
        achievements: ['stage', 'chips', 'list'],
    };
    const [swipeDir, setSwipeDir] = useSwipeTabs(tabContentRef, TABS.map(t => t.id), tab, setTab, !!view, tabPeeks);
    const pickTab = (id) => { setSwipeDir(null); setTab(id); };

    // Badge pictures of the rarest unlocks: only the games' own files have them
    const [badges, setBadges] = useState({});
    useEffect(() => {
        if (!view) return;
        let live = true;
        const want = [view.rarest[0], ...view.rarestEach].filter(Boolean), fileOf = (u) => `${u.platform}/games/${u.g}`;
        Promise.all([...new Set(want.map(fileOf))].map(f => fetchJson(`../data/${f}.json`).then(j => [f, Object.values(j?.achievements ?? {})]))).then(files => {
            if (!live) return;
            const by = Object.fromEntries(files), out = {};
            for (const u of want) {
                const a = by[fileOf(u)].find(x => String(x.id ?? x.apiName) === String(u.a));
                if (!a) continue;
                out[badgeKey(u)] = u.platform === 'ra' ? `${RA_MEDIA}/Badge/${a.badgeName}.png`
                    : /^http/.test(a.iconUrl) ? xboxImg(a.iconUrl, 128) : `https://shared.akamai.steamstatic.com/community_assets/images/apps/${u.g}/${a.iconUrl}`;
            }
            setBadges(out);
        });
        return () => { live = false; };
    }, [view]);
    const badgeKey = (u) => `${u.platform}-${u.g}-${u.a}`;

    // The Overview's metric (the two big numbers switch the shelf under them), its picked column and the lists' switches
    const [metricPick, setMetric] = useState('hours');
    const metric = hasPlay ? metricPick : 'unlocks';
    const [pick, setPick] = useState(null);
    const [topList, setTopList] = useState('days');
    const [newList, setNewList] = useState('new');
    const [consoleList, setConsoleList] = useState('hours');
    const fmtShort = (v) => (v >= 60 ? `${Math.round(v / 60)}h` : `${Math.round(v)}m`);

    // ── Tab bodies (render functions, called only once `view` exists) ──
    const topNumbers = () => (
        <div className={`ov-n ${hasPlay ? '' : 'one'}`} role="tablist">
            {hasPlay && <button role="tab" aria-selected={metric === 'hours'} className={metric === 'hours' ? 'on' : ''} onClick={() => setMetric('hours')}>
                <Roll id="an:minutes" value={view.cur.minutes} fmt={fmtHours} className="v" /><span className="l">Hours played</span><span className="s"><Delta v={d('minutes', true)} />{view.playNote || (d('minutes', true) != null && `vs ${range.prevLabel}`)}</span>
            </button>}
            <button role="tab" aria-selected={metric === 'unlocks'} className={metric === 'unlocks' ? 'on' : ''} onClick={() => setMetric('unlocks')}>
                <Roll id="an:unlocks" value={view.cur.unlocks} fmt={fmtNum} className="v" /><span className="l">Unlocks</span><span className="s"><Delta v={d('unlocks')} />{d('unlocks') != null && `vs ${range.prevLabel}`}</span>
            </button>
        </div>
    );
    const factStrip = () => {
        const c = view.cur, facts = [
            ['Active days', fmtNum(c.activeDays)],
            hasPlay && ['Sessions', fmtNum(c.sessions)],
            hasPlay && ['Avg session', fmtMinutes(c.avgSession)],
            units.includes('ra') && c.raPoints > 0 && ['RA points', fmtNum(c.raPoints)],
            platform === 'xbox' && c.gamerscore > 0 && ['Gamerscore', fmtNum(c.gamerscore)],
            c.completions > 0 && ['Completed', fmtNum(c.completions), true],
        ].filter(Boolean);
        return <div className={`fs ${facts.length > 4 ? 'five' : ''}`}>{facts.map(([l, v, gold]) => <span key={l}><b className={gold ? 'gold' : ''}>{v}</b><small>{l}</small></span>)}</div>;
    };
    // The period's records, each opening its game or the tab with the detail
    const records = () => {
        const r = view.rarest[0], lg = view.longest, bd = view.busiestDay;
        const lgg = lg && view.gx(lg.platform, lg.gameId), rc = r && rarityTier(r.r).color;
        return (
            <div className="rec">
                {r && <button className="rc rare" style={{ '--c': rc }} onClick={() => pickTab('achievements')}><Art g={view.gx(r.platform, r.g)} wide icon={false} /><Badge src={badges[badgeKey(r)]} /><span className="rc-t"><small>Rarest unlock</small><b style={{ color: rc }}>{r.r}%</b><em>{r.n}</em></span></button>}
                {lgg && <a className="rc" {...open(lgg)}><Art g={lgg} wide /><span className="rc-t"><small>Longest session</small><b>{fmtMinutes(lg.minutes)}</b><em>{lgg.name}</em></span></a>}
                {bd && <button className="rc" onClick={() => pickTab('time')}><Art g={bd.top} wide /><span className="rc-t"><small>Busiest day</small><b>{fmtMinutes(bd.minutes)}</b><em>{fmtDayKey(bd.key)}</em></span></button>}
                {view.peak && <button className="rc flat" onClick={() => pickTab('time')}><MiniHeat grid={view.playGrid} /><span className="rc-t"><small>Peak time</small><b>{view.peak.label}</b><em>{view.peak.share}% of play</em></span></button>}
            </div>
        );
    };
    // What each tab opens on
    const openings = {
        overview: () => { const g = view.byMetric[metric][0]; return <Opening g={g} swipe={swipeDir === 'swipe'}>
            <span className="cp-k">{PERIODS.find(p => p.id === period).label} · {fmtSpan(range.startKey, range.endKey, true)}</span>
            {topNumbers()}
            {g ? <a className="cp-l2" {...open(g)}>{metric === 'hours' ? 'Most played' : 'Most unlocks'} <b>{g.name}</b>, {metric === 'hours' ? fmtMinutes(g.v) : fmtNum(g.v)}</a> : <span className="cp-l2">Nothing in this period</span>}</Opening>; },
        time: () => { const b = view.busiestDay, u = view.unlockPeak;
            if (b) return <Opening g={b.top} swipe={swipeDir === 'swipe'}><span className="cp-k">Busiest day · {fmtDayKey(b.key)}</span><Big min={b.minutes} />
                <span className="cp-l2">{b.games.slice(0, 2).map((g, i) => <React.Fragment key={`${g.p}-${g.id}`}>{i > 0 && ', '}<a {...open(g)}><b>{g.name}</b></a></React.Fragment>)}{b.games.length > 2 && ` and ${b.games.length - 2} more`}</span><DayLine d={b} /></Opening>;
            return u && !hasPlay ? <Opening g={view.byMetric.unlocks[0]} swipe={swipeDir === 'swipe'}><span className="cp-k">Peak time</span><span className="cp-bn">{u.label.replace(/^(\w{3})\w*/, '$1')}</span><span className="cp-l2"><b>{u.share}%</b> of unlocks</span></Opening>
                : <NoStage size={SIZE} text={hasPlay ? 'Nothing played in this period' : 'No unlocks in this period'} />; },
        games: () => { const items = view.byMetric[hasPlay ? 'hours' : 'unlocks']; return items.length > 0 ? <TreeMap key={`${period}-${platform}`} items={items} format={hasPlay ? fmtMinutes : fmtNum} /> : <NoStage size={SIZE} text={hasPlay ? 'Nothing played in this period' : 'No unlocks in this period'} />; },
        achievements: () => { const u = view.rarestEach[0], g = u && view.gx(u.platform, u.g); return !u ? <NoStage size={SIZE} text="No unlocks in this period" />
            : <Opening g={g} swipe={swipeDir === 'swipe'}><span className="cp-k">Rarest unlock</span><a className="an-ul" style={{ '--c': rarityTier(u.r).color }} {...open(g)}><Badge src={badges[badgeKey(u)]} big /><span><b>{u.r}%</b><strong>{u.n}</strong><em>{g.name}</em></span></a></Opening>; },
    };
    const unlocksOnly = !hasPlay && <Crits items={[{ icon: Gamepad2, text: 'Unlocks only: Xbox reports no playtime' }]} />;
    const overview = () => {
        const list = view.chapters[metric], cur = list.find(b => b.key === pick && b.total) ?? [...list].reverse().find(b => b.total > 0);
        return (
            <div className="flex flex-col gap-5">
                {unlocksOnly}
                <div className={cur ? 'ov' : ''}>
                    <div>
                        {cur ? <Shelf key={metric} list={list} cur={cur} onPick={setPick} format={metric === 'hours' ? fmtShort : fmtNum} />
                            : <Empty>{metric === 'hours' ? 'No play in this period.' : 'No unlocks in this period.'}</Empty>}
                    </div>
                    {cur && <ChapterCard key={`${metric}-${cur.key}`} c={cur} metric={metric} />}
                </div>
                {view.cur.activeDays > 0 && factStrip()}
                {records()}
            </div>
        );
    };

    const timeTab = () => {
        const lengths = view.lengthBuckets.map(b => ({ label: b.label, n: plays.reduce((a, p) => a + (b.values[p] || 0), 0) }));
        return (
            <div className="flex flex-col gap-5">
                <WeekBoard view={view} hasPlay={hasPlay} />
                {unlocksOnly}
                {hasPlay && view.sessionCount > 0 && <div className="two mid">
                    <div className="dial">
                        <PlayClock byHour={view.hourAll} start={view.typicalStart} />
                        <div className="dial-f">
                            <span><b>{view.weekendShare}%</b><small>On weekends</small></span>
                            <span><b>{view.lateShare}%</b><small>After midnight</small></span>
                            <span><b>{fmtMinutes(view.medianSession)}</b><small>Median session</small></span>
                        </div>
                    </div>
                    <div><h3 className="sh">Session length <i>{plural(view.sessionCount, 'session')}</i></h3><CountBars rows={lengths} /></div>
                </div>}
            </div>
        );
    };

    const Tabs2 = (items, value, onChange) => <div className="tabs2">{items.map(([id, label, n]) => <button key={id} aria-pressed={id === value} className={id === value ? 'on' : ''} onClick={() => onChange(id)}>{label}{n != null && <i> {n}</i>}</button>)}</div>;
    const gamesTab = () => {
        const lists = [
            { id: 'days', label: 'Most days', rows: view.mostDays, format: v => plural(v, 'day') },
            { id: 'progress', label: 'Progress', rows: view.mostProgress, format: v => `${Math.round(v)}%`, max: 100, none: 'No game with a set of 10+ moved on in this period.' },
            hasPlay && { id: 'binged', label: 'Binged', rows: view.binged, format: v => `${fmtMinutes(Math.round(v))} a day`, none: 'None yet: a game needs 2 days and 2 hours.' },
        ].filter(Boolean);
        const news = [
            { id: 'new', label: 'New', n: view.newCount, rows: view.newRows, none: 'No new games in this period.' },
            { id: 'back', label: 'Comebacks', n: view.comebackCount, rows: view.comebackRows, none: 'No game picked up again after 60+ days.' },
            hasPlay && { id: 'dropped', label: 'Dropped', n: view.droppedCount, rows: view.droppedRows, none: 'None yet: a game needs 30 idle days to count.' },
        ].filter(Boolean);
        const list = lists.find(l => l.id === topList) ?? lists[0], fresh = news.find(l => l.id === newList) ?? news[0];
        const items = view.byMetric[hasPlay ? 'hours' : 'unlocks'];
        return (
            <div className="flex flex-col gap-5">
                {items.length > 0 && <div>
                    <div className="hd"><b className="big">{hasPlay ? fmtHours(view.cur.minutes) : fmtNum(view.cur.unlocks)}</b><small>{hasPlay ? '' : 'unlocks '}in {plural(items.length, 'game')}</small><small className="ml-auto">{(hasPlay && view.playNote) || fmtSpan(range.startKey, range.endKey, true)}</small></div>
                    <GamesRest items={items} format={hasPlay ? fmtMinutes : fmtNum} />
                </div>}
                <div className="two">
                    <div>
                        {Tabs2(lists.map(l => [l.id, l.label]), list.id, setTopList)}
                        {list.rows.length > 0 ? <RankRows key={list.id} rows={list.rows.slice(0, 6)} format={list.format} max={list.max} gx={view.gx} /> : <Empty>{list.none ?? 'Nothing in this period.'}</Empty>}
                    </div>
                    <div>
                        {Tabs2(news.map(l => [l.id, l.label, l.n]), fresh.id, setNewList)}
                        {fresh.rows.length > 0 ? <Fresh key={fresh.id} kind={fresh.id} rows={fresh.rows} gx={view.gx} done={view.doneSet} /> : <Empty>{fresh.none}</Empty>}
                    </div>
                </div>
            </div>
        );
    };

    const achievementsTab = () => {
        const rest = view.rarestEach.slice(1), days = view.daysToComplete, last = view.lastDone;
        const tiers = RARITY_TIERS.map(t => ({ label: t.label, color: t.color, n: view.rarity.reduce((a, r) => a + r.counts[t.id], 0) }));
        const byHours = consoleList === 'hours' && view.consoleHours.length > 0, consoles = byHours ? view.consoleHours : view.consoleUnlocks;
        const libs = units.filter(p => data.funnel[p].some(([, n]) => n > 0));   // a platform with no games has no row
        const done = (c, label) => { const g = view.gx(c.platform, c.id); return <a key={c.key} {...open(g)} aria-label={g.name}><span className="gf"><Art g={g} wide banner /></span><small>{label}</small></a>; };
        return (
            <div className="flex flex-col gap-5">
                {rest.length > 0 && <div><h3 className="sh gold">Next rarest</h3>
                    <div className="mini6">{rest.map(u => <a key={badgeKey(u)} style={{ '--c': rarityTier(u.r).color }} {...open(view.gx(u.platform, u.g))}><Badge src={badges[badgeKey(u)]} /><b>{u.r}%</b><small>{u.n}</small></a>)}</div></div>}
                <div className="two">
                    {view.cur.unlocks > 0 && <div><h3 className="sh">Rarity <i>{plural(view.cur.unlocks, 'unlock')}</i></h3><CountBars rows={tiers} /></div>}
                    <div><h3 className="sh gold">Completed {days.length > 0 && <i>median {plural(Math.round(median(days)), 'day')}</i>}</h3>
                        {view.doneGames.length > 0 ? <div className="dn">{view.doneGames.map(c => done(c, period === 'all' ? fmtDayKey(dayKey(new Date(c.ms))) : fmtDayKey(dayKey(new Date(c.ms))).replace(/ \d{4}$/, '')))}</div>
                            : last ? <div className="dn">{done(last, `Last one, ${agoLabel(last.ms)}`)}</div> : <Empty>No completed game yet.</Empty>}</div>
                </div>
                <div className="two">
                    <div><h3 className="sh">Library <i>all time</i></h3>
                        {!libs.length && <Empty>No games yet.</Empty>}
                        <div className="lib">{libs.map(p => { const s = data.funnel[p], first = s[0][1] || 1; return (
                            <div key={p}><img src={`../assets/icon-${p}.png`} alt={PLATFORM_LABEL[p]} /><div className="lib-s">{s.map(([l, n], i) => <span key={l} style={{ '--o': 1 - i * 0.17, '--w': `${Math.max(2, n / first * 100)}%`, '--c': PLATFORM_COLOR[p] }}><b>{fmtNum(n)}</b><small>{l}</small></span>)}</div></div>); })}</div></div>
                    {units.includes('ra') && view.consoleUnlocks.length > 0 && <div>
                        <h3 className="sh">RA by console {view.consoleHours.length > 0 && <Switch items={[['hours', 'Hours'], ['unlocks', 'Unlocks']]} value={byHours ? 'hours' : 'unlocks'} onChange={setConsoleList} />}</h3>
                        <div key={byHours} className="con anim-fade">{consoles.slice(0, 8).map((c, i) => <div key={c.key}><u className="an-bfill" style={{ width: `${c.value / consoles[0].value * 100}%`, '--i': i }} /><span>{c.label}</span><b>{byHours ? fmtMinutes(c.value) : fmtNum(c.value)}</b></div>)}</div></div>}
                </div>
            </div>
        );
    };

    // One row: the period (a picker below 1024px, inline from there), the platforms as logos, Hide; they scope every tab
    const filterRow = <div className="frow">
        <PeriodMenu period={period} spans={spans} onPick={choosePeriod} />
        <PeriodSeg period={period} spans={spans} onPick={choosePeriod} />
        <span className="fsep" />
        <span className="contents" role="group" aria-label="Platform">
            <button onClick={() => choosePlatform('all')} aria-pressed={platform === 'all'} className={`fchip ${platform === 'all' ? 'on' : ''}`}>All</button>
            {PLATFORMS.map(p => (
                <button key={p} onClick={() => choosePlatform(p)} aria-pressed={platform === p} aria-label={PLATFORM_SHORT[p]} title={PLATFORM_SHORT[p]}
                    className={`fchip plat ${platform === p ? 'on' : ''}`}><img src={`../assets/icon-${p}.png`} alt="" /></button>
            ))}
        </span>
        <span className="fsep" />
            <HideMenu options={[
                { id: 'farms', label: 'Achievement farms', on: hideFarms, toggle: toggleFarms, count: data?.farms.size, names: hideNames?.farms },
                { id: 'idle',  label: 'Idle games’ playtime', on: hideIdle,  toggle: toggleIdle,  count: data?.idle.size,  names: hideNames?.idle },
                { id: 'hidden', label: 'Hidden games',     on: hideHidden, toggle: toggleHidden, count: data?.hidden.size, names: hideNames?.hidden },
            ]} />
    </div>;

    return (
        <TipContext.Provider value={tipApi}>
        <div className="bg-[#171a21] text-[#c6d4df] min-h-screen flex flex-col font-sans selection:bg-[#66c0f4] selection:text-[#171a21]">

            {/* Topbar */}
            <div className="page-topbar sticky top-0 z-50 bg-[#131a22] border-b border-[#101214] px-4 md:px-8 py-1.5 flex items-center gap-2 text-[10px]">
                <a href="../" className="sp-brand"><img src="../assets/favicon.svg" alt="" />Savepoint</a>
                <span className="text-[#2a475e]">›</span>
                <a href="../" data-site-user="" className="text-[#546270] font-bold tracking-[0.15em] uppercase hover:text-[#8f98a0] transition-colors"></a>
                <span className="text-[#2a475e]">›</span>
                <span className="text-[#c6d4df]">Analytics</span>
            </div>

            <div className="cp">
                <TitleHead t="Analytics" headRef={headRef}>
                    {view?.shareRecap && <button className="share-btn anim-fade" aria-label="Share this period" title="Share this period"
                        onClick={() => import('../assets/share.js').then(m => m.openShare({ kind: 'recap', recap: view.shareRecap }))}><Share2 size={14} /></button>}
                </TitleHead>
                <div className="ptabs-anchor" />
                <div className={`cp-tabs ${stuck ? 'stuck' : ''}`}><TabBar active={tab} onChange={pickTab} tabs={TABS} /></div>
                {/* The swipe listener sits on the stable wrapper. The stage changes with the tab, and in place with the filters; the body
                    is replaced on every tab, period, platform or list change, so each fades in */}
                <div className="cp-clip"><main ref={tabContentRef} className="cp-content">
                    <div key={`s-${tab}`}>{view ? openings[tab]() : <NoStage size={tab === 'games' ? TM_H.map((h, i) => h + [106, 122][i]) : SIZE} />}</div>
                    <div className="cp-body an" title={`Days and hours are shown in your timezone (${TZ})`}>
                        {filterRow}
                        {!view ? <Skeleton tab={tab} /> : (
                            <div key={`${tab}-${period}-${platform}-${hideFarms}-${hideIdle}-${hideHidden}`} className={swipeDir === 'swipe' ? '' : 'anim-in'}>
                                {tab === 'overview' && overview()}
                                {tab === 'time' && timeTab()}
                                {tab === 'games' && gamesTab()}
                                {tab === 'achievements' && achievementsTab()}
                            </div>
                        )}
                    </div>
                </main></div>
            </div>

            {/* Footer */}
            <footer className="bg-[#1b2838] border-t-2 border-[#2a475e] px-4 md:px-8 py-2.5 flex items-center gap-3 mt-auto">
                <div className="w-[3px] h-[18px] rounded-[1px] bg-[#66c0f4] opacity-50 shrink-0" />
                <p className="text-[10px] text-[#546270]">Savepoint · Analytics</p>
                <a href="../" className="ml-auto text-[10px] text-[#546270] hover:text-[#66c0f4] transition-colors">← Back to hub</a>
            </footer>

            {showScrollTop && (
                <button
                    onClick={() => window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
                    className="scroll-top-btn anim-fade fixed bottom-14 right-4 z-50 w-10 h-10 bg-[#131a22] border border-[#2a475e] hover:border-[#66c0f4] hover:text-[#66c0f4] text-[#8f98a0] rounded-full flex items-center justify-center shadow-lg transition-all duration-200 active:scale-90"
                    title="Scroll to top"
                >
                    <ChevronDown size={16} className="rotate-180" />
                </button>
            )}

            <Tooltip tip={tip} />
        </div>
        </TipContext.Provider>
    );
};

// The page shows this build or the stable one, whichever the switch says (anBuild, index.html)
window.anBuild('preview', el => { const root = createRoot(el); root.render(<App />); return root; });
