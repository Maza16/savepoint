import React, { useState, useMemo, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { Star, Gem, ChevronDown, Flame, Feather, Check, Plus, Medal, Clock, Share2, FlaskConical } from 'lucide-react';
import { TZ, fmtDate, monthKey, yearOf, keyToDate, dayKey, toMs, splitByDay } from '../assets/time.js';
import { raIcon } from '../assets/ra-icon.js';
import { gameProps } from '../assets/game-sheet.js';
import { Roll } from '../assets/roll.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

const RA_MEDIA  = 'https://media.retroachievements.org';
const achIconUrl = (appId, hash) => hash ? `https://shared.akamai.steamstatic.com/community_assets/images/apps/${appId}/${hash}` : null;

const formatPlaytime = mins => {
    if (!mins) return null;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return h > 0 ? `${h.toLocaleString()}h${m > 0 ? ` ${m}m` : ''}` : `${m}m`;
};

// Dates, month groups and the dedupe year all use the viewer's timezone (assets/time.js)

// The site's rarity tiers (same as Analytics / Activity / Series)
const rarityLabel = pct => pct < 5 ? 'Ultra rare' : pct < 10 ? 'Very rare' : pct < 25 ? 'Rare' : pct < 50 ? 'Uncommon' : 'Common';
const rarityColor = pct => pct < 5 ? '#e5b143' : pct < 10 ? '#c8901a' : pct < 25 ? '#66c0f4' : pct < 50 ? '#8f98a0' : '#546270';

const parseTitle = title => {
    if (!title) return { baseTitle: title, subsetName: null, isSubset: false, tags: [] };
    const tags = [];
    const withoutTags = title.replace(/~([^~]+)~\s*/g, (_, tag) => { tags.push(tag); return ''; }).trim();
    const subsetMatch = withoutTags.match(/^(.+?)\s*\[Subset\s*[-–]\s*(.+?)\]$/);
    if (subsetMatch) return { baseTitle: subsetMatch[1].trim(), subsetName: subsetMatch[2].trim(), isSubset: true, tags };
    return { baseTitle: withoutTags, subsetName: null, isSubset: false, tags };
};

const TILDE_TAG_COLORS = {
    'Homebrew':  { bg: 'rgba(102,192,244,0.08)', border: 'rgba(102,192,244,0.3)',  color: '#66c0f4' },
    'Demo':      { bg: 'rgba(87,203,222,0.08)',  border: 'rgba(87,203,222,0.3)',   color: '#57cbde' },
    'Prototype': { bg: 'rgba(143,152,160,0.08)', border: 'rgba(143,152,160,0.3)',  color: '#8f98a0' },
    'Hack':      { bg: 'rgba(255,107,107,0.08)', border: 'rgba(255,107,107,0.3)',  color: '#ff6b6b' },
};

const TildeTags = ({ tags }) => tags.map(tag => {
    const s = TILDE_TAG_COLORS[tag] || TILDE_TAG_COLORS['Prototype'];
    return (
        <span key={tag} className="text-[7px] font-bold uppercase tracking-[0.07em] px-1 py-[1px] rounded-[2px] shrink-0"
            style={{ background: s.bg, border: `1px solid ${s.border}`, color: s.color }}>
            {tag}
        </span>
    );
});

// ── Normalizers ───────────────────────────────────────────────────────────────

// RA's "no image" placeholder (standalone games) counts as no screenshot
const RA_NO_IMAGE = '/Images/000002.png';
const raShotUrl = path => path && !path.endsWith(RA_NO_IMAGE) ? `${RA_MEDIA}${path}` : null;
// headerUrl: the store banner's real address when Steam moved it (newer games, saved by the pipeline)
const steamHeader = (appId, headerUrl) => headerUrl ?? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;

const normalizeRA = (awards, showBeaten, totals = {}) =>
    awards
        .filter(a => {
            if (a.awardType === 'Mastery/Completion') return true;
            if (showBeaten && a.awardType === 'Game Beaten' && a.awardDataExtra === 1) return true;
            return false;
        })
        .map(a => ({
            platform: 'ra',
            type: a.awardType === 'Mastery/Completion' ? 'mastered' : 'beaten',
            completedAt: a.awardedAt,
            gameId: a.awardData,
            gameName: a.title,
            ...parseTitle(a.title),
            iconUrl: `${RA_MEDIA}${a.imageIcon}`,
            rawIcon: `${RA_MEDIA}${a.imageIcon}`,   // RA's own icon even after raIcon() swaps in a pick (share cards: picks have no CORS)
            artUrl: raShotUrl(a.imageIngame),
            hardcore: a.awardDataExtra === 1,
            total: totals[a.awardData] ?? null,
            console: a.consoleName,
            playtime: a.playtime,
            rarest: a.rarest ? { r: a.rarest.pct, n: a.rarest.name, hc: a.awardDataExtra === 1, icon: a.rarest.badge ? `${RA_MEDIA}/Badge/${a.rarest.badge}.png` : null } : null,
            lastAchName: a.winCondition?.name ?? null,   // beaten: the win condition (RA pipeline)
            lastAchGlobalPct: a.winCondition?.pct ?? null,
        }));

const normalizeSteam = perfectGames =>
    perfectGames.map(g => ({
        platform: 'steam',
        type: 'perfect',
        completedAt: g.completedAt,
        gameId: g.appId,
        gameName: g.gameName,
        iconUrl: g.lastAchIconUrl || g.iconUrl,
        artUrl: steamHeader(g.appId, g.headerUrl),
        coverUrl: g.coverUrl ?? null,
        total: g.total,
        lastAchName: g.lastAchName,
        lastAchGlobalPct: g.lastAchGlobalPct,
        playtime: g.playtimeForever,
    }));

const normalizeSteamBeaten = beatenGames =>
    beatenGames.map(g => ({
        platform: 'steam',
        type: 'beaten',
        completedAt: g.beatenAt,
        gameId: g.appId,
        gameName: g.gameName,
        iconUrl: achIconUrl(g.appId, g.winCondIconHash) || g.iconUrl,
        artUrl: steamHeader(g.appId, g.headerUrl),
        coverUrl: g.coverUrl ?? null,
        total: g.total,
        lastAchName: g.winConditionName,
        lastAchGlobalPct: g.winCondGlobalPct,
        playtime: g.playtimeForever,
    }));

const EDS_WIDTHS = [64, 128, 150, 200, 208, 300, 424];
// Xbox images are full-size originals; resize on request (images-eds only accepts certain widths)
const xboxImg = (url, width) => {
    if (!url) return url;
    if (url.includes('store-images.s-microsoft.com')) return `${url}${url.includes('?') ? '&' : '?'}w=${width}`;
    if (url.includes('images-eds')) return `${url}&w=${EDS_WIDTHS.find(w => w >= width) ?? 424}`;
    return url;
};


const normalizeXbox = completedGames =>
    completedGames.map(g => ({
        platform: 'xbox',
        type: 'completed',
        completedAt: g.completedAt,
        gameId: g.titleId,
        gameName: g.gameName,
        iconUrl: xboxImg(g.iconUrl, 128),   // square box art, like RA (Steam uses achievement art: no square game art)
        artUrl: g.heroUrl ? xboxImg(g.heroUrl, 640) : null,
        xIcon: g.iconUrl, xHero: g.heroUrl ?? null,   // full size, for the share cards (they resize themselves)
        total: g.total,
        lastAchName: g.lastAchName,
        lastAchGlobalPct: g.lastAchGlobalPct,
    }));

const normalizeXboxBeaten = beatenGames =>
    beatenGames.map(g => ({
        platform: 'xbox',
        type: 'beaten',
        completedAt: g.beatenAt,
        gameId: g.titleId,
        gameName: g.gameName,
        iconUrl: xboxImg(g.iconUrl, 128),
        artUrl: g.heroUrl ? xboxImg(g.heroUrl, 640) : null,
        xIcon: g.iconUrl, xHero: g.heroUrl ?? null,
        total: g.total,
        lastAchName: g.winConditionName,
        lastAchGlobalPct: g.winCondGlobalPct,
    }));

// Games beaten via win conditions (hand-picked "ending" achievements in the admin), worked out at
// deploy by scripts/build-beaten.js: every beaten game, newest first, perfect / completed ones too
const loadBeaten = platform =>
    fetch(`../data/${platform}/beaten.json`).then(r => r.ok ? r.json() : null).then(d => d?.games ?? []).catch(() => []);

// ── Dedupe ────────────────────────────────────────────────────────────────────

// One mastered/perfect entry per game. A beaten entry is dropped only when the
// same game was mastered/perfected in the same calendar year — beaten one year
// and completed in a later year are kept as two separate milestones.
const dedupeCompletions = entries => {
    const keyOf = e => `${e.platform}-${e.gameId}`;
    const completed = new Map();
    for (const e of entries) {
        if (e.type === 'beaten') continue;
        if (!completed.has(keyOf(e))) completed.set(keyOf(e), e);
    }
    const beaten = entries.filter(e => {
        if (e.type !== 'beaten') return false;
        const done = completed.get(keyOf(e));
        if (!done) return true;
        const doneYear = yearOf(done.completedAt);
        // Unknown completion date: keep the previous behaviour and hide beaten
        return doneYear !== null && doneYear !== yearOf(e.completedAt);
    });
    const seenBeaten = new Set();
    return [
        ...completed.values(),
        ...beaten.filter(e => !seenBeaten.has(keyOf(e)) && seenBeaten.add(keyOf(e))),
    ];
};

// ── Group by month ────────────────────────────────────────────────────────────

const groupByMonth = completions => {
    const map = {};
    completions.forEach(c => {
        const key = monthKey(c.completedAt);
        if (!map[key]) map[key] = [];
        map[key].push(c);
    });
    return Object.entries(map).sort(([a], [b]) => b.localeCompare(a));
};

// ── Pieces ────────────────────────────────────────────────────────────────────

const isComplete = item => item.type !== 'beaten';
const STATUS_LABEL = { mastered: 'Mastered', perfect: 'Perfect', completed: 'Completed' };
const PLATFORM_CHIP = {
    ra:    { label: 'RA',    color: '#e5b143', border: 'rgba(229,177,67,0.4)'  },
    steam: { label: 'Steam', color: '#66c0f4', border: 'rgba(102,192,244,0.4)' },
    xbox:  { label: 'Xbox',  color: '#52b043', border: 'rgba(82,176,67,0.45)'  },
};
const fmtDayMonth = v => fmtDate(v, { day: 'numeric', month: 'short' });
// Right padding minus the letter spacing the browser adds after the last letter, so the word sits centred
const chipCls = 'text-[10px] font-bold uppercase tracking-[0.06em] pl-1.5 pr-[calc(0.375rem-0.06em)] py-[1px] rounded-[2px] border shrink-0 inline-flex items-center gap-1';

const PlatformChip = ({ platform }) => {
    const c = PLATFORM_CHIP[platform];
    return <span className={chipCls} style={{ color: c.color, borderColor: c.border, background: 'rgba(16,18,20,0.75)' }}>{c.label}</span>;
};
const BeatenChip = () => (
    <span className={chipCls} style={{ color: '#c6d4df', borderColor: 'rgba(184,196,206,0.35)', background: '#2a3440' }}><Medal size={10} />Beaten</span>
);
const CompletedChip = ({ type }) => (
    <span className={chipCls} style={{ background: '#e5b143', borderColor: '#e5b143', color: '#101214' }}><Star size={10} fill="currentColor" />{STATUS_LABEL[type]}</span>
);
// Hardcore: the flame alone (the same red flame as the hardcore unlock rates), so beaten rows keep room for the console
const HardcoreChip = () => (
    <span className={`${chipCls} !px-1 !gap-0 justify-center`} title="Hardcore" aria-label="Hardcore" style={{ color: '#ff6b6b', borderColor: 'rgba(255,107,107,0.45)', background: 'rgba(16,18,20,0.75)' }}><Flame size={10} />{'\u200b'}</span>
);

// Rarest achievement: its icon, unlock rate (RA: hardcore red / softcore grey, like the modal;
// Steam / Xbox: rarity tier colour) and name; "rarest" is in the tooltip, the icon + rate say it
const RarestCell = ({ item, rare }) => {
    if (!rare) return (
        <div className="flex flex-col items-center justify-center gap-px px-2 py-1.5 min-w-0">
            <b className="text-[12px] font-semibold text-[#323f4c]">–</b>
            <span className="text-[11px] text-[#8f98a0]">Rarest</span>
        </div>
    );
    const isRA = item.platform === 'ra';
    const color = isRA ? (rare.hc ? '#ff6b6b' : '#8f98a0') : rarityColor(rare.r);
    return (
        <div className="flex items-center gap-2 px-3 py-1.5 min-w-0" title={`Rarest achievement: ${rare.n} · ${rare.r}%${isRA ? '' : ` (${rarityLabel(rare.r)})`}`}>
            {rare.icon
                ? <img src={rare.icon} alt="" loading="lazy" className="w-7 h-7 rounded-[2px] border border-[#2a475e] shrink-0 object-cover bg-[#101214]" />
                : <span className="w-7 h-7 rounded-[2px] border border-[#2a475e] bg-[#101214] shrink-0 grid place-items-center" style={{ color }}>{isRA ? (rare.hc ? <Flame size={12} /> : <Feather size={12} />) : <Gem size={12} />}</span>}
            <div className="flex flex-col gap-px min-w-0">
                <b className="text-[12px] font-semibold tabular-nums whitespace-nowrap flex items-center gap-1" style={{ color }}>
                    {isRA ? (rare.hc ? <Flame size={10} /> : <Feather size={10} />) : <Gem size={10} />}{rare.r}%
                </b>
                <span className="text-[11px] text-[#8f98a0] leading-tight line-clamp-2 break-words">{rare.n}</span>
            </div>
        </div>
    );
};

// Art banner of a highlight: Steam store banner uncropped; RA screenshot with the icon over
// it (or the icon zoomed and blurred when there's no screenshot); Xbox hero with its icon
// Art fades in once it has loaded instead of painting in line by line (.img-in, assets/ui.css)
const fadeIn = { onLoad: e => e.currentTarget.classList.add('ok'), ref: el => { if (el?.complete && el.naturalWidth) el.classList.add('ok'); } };
const HighlightArt = ({ item }) => {
    // RA game with wide art (data/ra/art.json): its banner, like a Steam store banner
    if (item.wideUrl) {
        return <img src={item.wideUrl} alt="" loading="lazy" {...fadeIn} className="img-in absolute inset-0 w-full h-full object-cover"
            onError={e => { e.target.style.display = 'none'; }} />;
    }
    if (item.platform === 'steam') {
        return <img src={item.artUrl} alt="" loading="lazy" {...fadeIn} className="img-in absolute inset-0 w-full h-full object-cover" />;
    }
    const pixel = item.platform === 'ra' ? 'px' : '';
    return (
        <>
            {item.artUrl
                ? <img src={item.artUrl} alt="" loading="lazy" {...fadeIn} className={`img-in absolute inset-0 w-full h-full object-cover ${pixel}`} />
                : <img src={item.iconUrl} alt="" loading="lazy" className={`absolute w-[140%] max-w-none h-[220%] left-[-20%] top-[-60%] object-cover blur-[12px] saturate-[1.3] brightness-[0.7] ${pixel}`} />}
            <img src={item.iconUrl} alt="" loading="lazy"
                className={`absolute left-3 bottom-3 h-[38%] aspect-square rounded-[3px] border-2 border-white/20 shadow-[0_6px_16px_rgba(0,0,0,0.6)] object-cover bg-[#101214] ${pixel}`} />
        </>
    );
};

// A completed game (★ Mastered / Perfect / Completed): art banner, status, title, console,
// achievements, time played and the rarest achievement
const Highlight = ({ item, rare }) => (
    <a {...gameProps(item.platform, item.gameId, { title: item.gameName, icon: item.iconUrl })}
        className="press flex flex-col bg-[#1b2838] border border-[#2a475e] border-l-[3px] rounded-[3px] overflow-hidden"
        style={{ borderLeftColor: '#e5b143' }}>
        <div className="relative aspect-[460/215] overflow-hidden bg-[#101214]">
            <HighlightArt item={item} />
            <div className="absolute top-2 left-2 flex items-center gap-1.5">
                <PlatformChip platform={item.platform} />
                {item.platform === 'ra' && item.hardcore && <HardcoreChip />}
            </div>
            <span className="absolute top-2 right-2 text-[11px] font-semibold text-white bg-[#101214]/85 px-1.5 py-[1px] rounded-[2px]">{fmtDayMonth(item.completedAt)}</span>
        </div>
        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 px-3 py-2 min-w-0">
            <CompletedChip type={item.type} />
            <span className="text-[13px] font-semibold text-white truncate min-w-0 max-w-full">{item.baseTitle || item.gameName}</span>
            {item.tags?.length > 0 && <TildeTags tags={item.tags} />}
            {item.console && <span className="text-[11px] text-[#8f98a0] truncate min-w-0">{item.console}</span>}
        </div>
        {/* Stats band, in the Playing tile's style: darker strip, value above a small label */}
        <div className="mt-auto grid border-t border-[#1a2535] bg-[#172333] divide-x divide-[#1a2535]"
            style={{ gridTemplateColumns: item.playtime > 0 ? 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.8fr)' : 'minmax(0, 1fr) minmax(0, 1.8fr)' }}>
            <div className="flex flex-col items-center justify-center gap-px px-3 py-1.5">
                <b className="text-[12px] font-semibold text-[#e5b143] tabular-nums whitespace-nowrap">{item.total != null ? `${item.total}/${item.total}` : '–'}</b>
                <span className="text-[11px] text-[#8f98a0]">Achievements</span>
            </div>
            {item.playtime > 0 && (
                <div className="flex flex-col items-center justify-center gap-px px-3 py-1.5">
                    <b className="text-[12px] font-semibold text-[#c6d4df] tabular-nums whitespace-nowrap">{formatPlaytime(item.playtime)}</b>
                    <span className="text-[11px] text-[#8f98a0]">Played</span>
                </div>
            )}
            <RarestCell item={item} rare={rare} />
        </div>
    </a>
);

// A beaten game: compact silver row with its art faded behind (row styles in assets/ui.css);
// every row shows the achievement that beat the game (RA: its win condition)
const BeatenRow = ({ item }) => (
    <a {...gameProps(item.platform, item.gameId, { title: item.gameName, icon: item.iconUrl })} className="grow" style={{ background: '#1b2838', borderColor: '#2a475e', borderLeftColor: '#b8c4ce' }}>
        {/* RA with wide art: its hero (else banner) faded behind, as on the RA profile rows */}
        {item.wideArt
            ? <div className="grow-art"><img src={item.wideArt} alt="" loading="lazy" onError={e => { e.target.style.display = 'none'; }} /></div>
            : (item.artUrl || item.platform === 'ra') && (
            <div className="grow-art"><img src={item.artUrl || item.iconUrl} alt="" loading="lazy" className={`${item.platform === 'ra' ? 'px' : ''} ${item.artUrl ? '' : 'art-icon'}`} /></div>
        )}
        {item.platform === 'steam'
            ? <img src={item.artUrl} alt="" loading="lazy" className="grow-banner" />
            : <img src={item.iconUrl} alt="" loading="lazy" className={`grow-icon ${item.platform === 'ra' ? 'px' : ''}`} />}
        <div className="grow-main">
            <span className="grow-title" title={item.gameName}>{item.baseTitle || item.gameName}</span>
            <div className="grow-sub">
                <BeatenChip />
                <PlatformChip platform={item.platform} />
                {item.platform === 'ra' && item.hardcore && <HardcoreChip />}
                {item.tags?.length > 0 && <TildeTags tags={item.tags} />}
                {item.console && <span className="shrink">{item.console}</span>}
            </div>
            {item.lastAchName && (
                <div className="grow-sub" title={item.lastAchName}>
                    <span className="text-[#e5b143] shrink">{item.lastAchName}</span>
                    {item.lastAchGlobalPct != null && (item.platform === 'ra' ? (
                        // RA: unlock rate among players of the same mode, as in the achievement modal
                        <span className="flex items-center gap-1" style={{ color: item.hardcore ? '#ff6b6b' : '#8f98a0' }}>
                            {item.hardcore ? <Flame size={10} /> : <Feather size={10} />}{item.lastAchGlobalPct}%
                        </span>
                    ) : (
                        <span className="flex items-center gap-1" style={{ color: rarityColor(item.lastAchGlobalPct) }} title={rarityLabel(item.lastAchGlobalPct)}>
                            <Gem size={10} />{item.lastAchGlobalPct}%
                        </span>
                    ))}
                </div>
            )}
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0 text-[11px] text-[#8f98a0] tabular-nums" style={{ textShadow: '0 1px 4px rgba(0,0,0,0.9)' }}>
            <span>{fmtDayMonth(item.completedAt)}</span>
            {item.playtime > 0 && <span className="flex items-center gap-1"><Clock size={10} />{formatPlaytime(item.playtime)}</span>}
        </div>
    </a>
);

// Timeline group: a ring on the line, label and count, then its entries
const TimelineGroup = ({ label, icon, count, children }) => (
    <div className="relative pl-6">
        <span className="absolute left-[7px] top-[18px] bottom-[-20px] w-px bg-[#22344a]" />
        <span className="absolute left-0 top-[2px] w-[15px] h-[15px] rounded-full border-2 border-[#2a475e] bg-[#171a21]" />
        <div className="text-[12px] font-semibold text-[#8f98a0] mb-2 flex items-center gap-1">{icon}{label} <span className="text-[#546270] font-normal ml-1">{count}</span></div>
        {children}
    </div>
);

// Hours played in a year come from the play log (data/{ra,steam}/playtime/{YYYY}.json), which starts when the site began
// syncing: never a finished game's lifetime playtime (Terraria's 506h are years of play). A session over New Year counts
// on each side by its share. Returns { from: first logged day, years: { YYYY: { 'steam-413150': minutes } } }
const LOG_FIRST_YEAR = 2026;      // no play log exists before the template did
async function loadLogged(years) {
    const out = { from: null, years: {} };
    const files = years.filter(y => y >= LOG_FIRST_YEAR).flatMap(y => ['ra', 'steam'].map(p => [p, y]));
    await Promise.all(files.map(([p, y]) => fetch(`../data/${p}/playtime/${y}.json`).then(r => r.ok ? r.json() : null).catch(() => null).then(f => {
        for (const s of f?.sessions ?? []) {
            const a = toMs(s.start), b = toMs(s.end), key = `${p}-${s.gameId}`, from = dayKey(a);
            if (!out.from || from < out.from) out.from = from;
            const parts = splitByDay(a, b), span = parts.reduce((n, x) => n + x.ms, 0);
            for (const x of parts) { const yr = (out.years[x.key.slice(0, 4)] ??= {}); yr[key] = (yr[key] ?? 0) + (span ? s.minutes * x.ms / span : s.minutes); }
        }
    })));
    return out;
}
// Minutes the year's finished games were played in that year, and from which day the log covers it (null: the whole year)
const yearHours = (logged, year, items) => {
    if (!logged?.from || +logged.from.slice(0, 4) > +year) return null;
    const yr = logged.years[year] ?? {};
    return { mins: items.reduce((n, i) => n + (yr[`${i.platform}-${i.gameId}`] ?? 0), 0), since: logged.from > `${year}-01-01` ? logged.from : null };
};
const sinceLabel = key => keyToDate(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const YearSummary = ({ items, year, logged }) => {
    const done = items.filter(isComplete).length;
    const beaten = items.length - done;
    const yh = yearHours(logged, year, items), mins = yh?.mins ?? 0;
    const parts = [];
    // Same marks as a closed year's line: ★ completed (gold), medal beaten (silver), clock played
    if (done) parts.push(<span key="d" className="inline-flex items-center gap-1"><Star size={11} fill="currentColor" className="text-[#e5b143]" /><Roll id={`cmp:${year}:done`} value={done} className="text-[#e5b143] font-semibold tabular-nums" /> completed</span>);
    if (beaten) parts.push(<span key="b" className="inline-flex items-center gap-1"><Medal size={12} className="text-[#b8c4ce]" /><Roll id={`cmp:${year}:beaten`} value={beaten} className="text-[#b8c4ce] font-semibold tabular-nums" /> beaten</span>);
    if (mins >= 60) parts.push(<span key="h" className="inline-flex items-center gap-1"><Clock size={11} /><b className="text-[#c6d4df] font-semibold">{Math.round(mins / 60).toLocaleString()}h</b>{yh.since ? <span className="cpill ml-1">since {sinceLabel(yh.since)}</span> : ' played'}</span>);
    // Hours with a scope ("since 17 Nov") don't fit beside the counts at 450px: they take their own line, no dot before it
    const own = yh?.since && mins >= 60 && parts.length > 1;
    const dotted = own ? parts.slice(0, -1) : parts;
    return <span className="text-[12px] text-[#8f98a0] inline-flex flex-wrap items-center gap-y-1">{dotted.flatMap((p, i) => i ? [<span key={`s${i}`} className="mx-1.5 text-[#546270]">·</span>, p] : [p])}{own && <span className="basis-full h-0" />}{own && parts[parts.length - 1]}</span>;
};

// An open year. Phone: month timeline, highlights and rows in date order. Desktop: completed
// games three across, then beaten rows three across.
// Phone timeline of a big year: the newest whole months up to FOLD_AT games, then "Show all N" (never cut a
// month in two, never fold away fewer than FOLD_MIN_HIDDEN games). 10 games in 2026 were three phone screens.
const FOLD_AT = 6, FOLD_MIN_HIDDEN = 3;
const foldMonths = months => {
    let n = 0, cut = months.length;
    for (let i = 0; i < months.length; i++) { n += months[i][1].length; if (n >= FOLD_AT) { cut = i + 1; break; } }
    const hidden = months.slice(cut).reduce((a, [, l]) => a + l.length, 0);
    return hidden >= FOLD_MIN_HIDDEN ? cut : months.length;
};

const YearOpen = ({ year, items, rarest, logged, onToggle, onShare }) => {
    const months = groupByMonth(items);
    const [unfolded, setUnfolded] = useState(false);
    const cut = foldMonths(months);
    const month = ([key, list], cls = '') => (
        <TimelineGroup key={key} label={keyToDate(`${key}-01`).toLocaleDateString('en-GB', { month: 'long' })} count={list.length}>
            <div className={`flex flex-col gap-2.5 ${cls}`}>
                {list.map((item, i) => isComplete(item)
                    ? <Highlight key={`${item.platform}-${item.gameId}-${i}`} item={item} rare={rare(item)} />
                    : <BeatenRow key={`${item.platform}-${item.gameId}-${i}`} item={item} />)}
            </div>
        </TimelineGroup>
    );
    const done = items.filter(isComplete);
    const beaten = items.filter(i => !isComplete(i));
    const rare = item => item.rarest ?? rarest[`${item.platform}-${item.gameId}`];
    return (
        <section className="flex flex-col gap-4">
            {/* The year line folds the year; its share button (a sibling: no button inside a button) opens the share sheet on this year */}
            <div className="flex items-center gap-2">
                <button onClick={onToggle} className="flex-1 min-w-0 flex items-baseline gap-3 text-left group outline-none">
                    <span className="text-[22px] font-semibold text-white leading-none">{year}</span>
                    <YearSummary items={items} year={year} logged={logged} />
                </button>
                {onShare && (
                    <button className="share-btn shrink-0 anim-fade" onClick={onShare} aria-label={`Share ${year}`} title={`Share ${year}`}><Share2 size={14} /></button>
                )}
                <button onClick={onToggle} aria-label={`Fold ${year}`} className="shrink-0 p-1 -m-1 outline-none text-[#546270] hover:text-[#c6d4df] transition-colors">
                    <ChevronDown size={14} className="rotate-180" />
                </button>
            </div>

            <div className="flex flex-col gap-5 md:hidden">
                {months.slice(0, cut).map(m => month(m))}
                {cut < months.length && !unfolded && (
                    <button className="sx-all" onClick={() => setUnfolded(true)}>
                        Show all {items.length}<span className="text-[#546270] ml-1">· {months.length - cut} more {months.length - cut === 1 ? 'month' : 'months'}</span><ChevronDown size={13} />
                    </button>
                )}
                {unfolded && cut < months.length && <div className="flex flex-col gap-5 anim-fade">{months.slice(cut).map(m => month(m))}</div>}
            </div>

            <div className="hidden md:flex flex-col gap-5">
                {done.length > 0 && (
                    <TimelineGroup label="Completed" icon={<Star size={11} fill="currentColor" className="text-[#e5b143]" />} count={done.length}>
                        <div className="grid grid-cols-3 gap-3">
                            {done.map((item, i) => <Highlight key={`${item.platform}-${item.gameId}-${i}`} item={item} rare={rare(item)} />)}
                        </div>
                    </TimelineGroup>
                )}
                {beaten.length > 0 && (
                    <TimelineGroup label="Beaten" icon={<Medal size={12} className="text-[#b8c4ce]" />} count={beaten.length}>
                        <div className="grid grid-cols-3 gap-3">
                            {beaten.map((item, i) => <BeatenRow key={`${item.platform}-${item.gameId}-${i}`} item={item} />)}
                        </div>
                    </TimelineGroup>
                )}
            </div>
        </section>
    );
};

// A closed year: one line with its counts (★ completed, medal beaten) and its covers (★ on
// completed ones). The covers scroll sideways on phone; a tap anywhere opens the year.
const YearClosed = ({ year, items, onToggle }) => {
    const done = items.filter(isComplete).length;
    const beaten = items.length - done;
    return (
        <div role="button" tabIndex={0} onClick={onToggle} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}
            aria-label={`${year}: ${done} completed, ${beaten} beaten. Show`}
            className="w-full flex items-center gap-3 py-1.5 border-t border-[#22344a] text-left group outline-none cursor-pointer min-w-0 focus-visible:bg-[#1b2838]">
            <span className="text-[15px] font-semibold text-white w-11 shrink-0">{year}</span>
            {/* Two fixed slots (complete, beaten), kept even when empty, so every strip starts at the same x */}
            <span className="grid grid-cols-[34px_34px] gap-1.5 text-[12px] shrink-0 tabular-nums">
                <span className="flex items-center gap-1 text-[#e5b143] font-semibold" title={done ? `${done} completed` : undefined}>{done > 0 && <><Star size={11} fill="currentColor" />{done}</>}</span>
                <span className="flex items-center gap-1 text-[#b8c4ce] font-semibold" title={beaten ? `${beaten} beaten` : undefined}>{beaten > 0 && <><Medal size={12} />{beaten}</>}</span>
            </span>
            <span className="frow flex-1 min-w-0 gap-1.5 py-1.5 pr-1.5">
                {items.map((item, i) => (
                    <span key={i} className="relative shrink-0">
                        <img src={item.platform === 'steam' ? item.artUrl : item.iconUrl} alt="" title={item.gameName} loading="lazy"
                            className={`block h-6 rounded-[2px] border border-[#101214] bg-[#2a475e] object-cover ${item.platform === 'steam' ? 'w-[51px]' : 'w-6'} ${item.platform === 'ra' ? 'px' : ''}`} />
                        {isComplete(item) && <span className="absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-[#e5b143] text-[#101214] grid place-items-center"><Star size={7} fill="currentColor" /></span>}
                    </span>
                ))}
            </span>
            <ChevronDown size={14} className="shrink-0 text-[#546270] group-hover:text-[#c6d4df] transition-colors" />
        </div>
    );
};

// Rarest achievement of completed games that don't carry it yet: Steam / Xbox from the game's
// own file (icon + global rate), RA from the unlock history (no icon) until the RA pipeline
// has written `rarest` on the award. Keys are `${platform}-${gameId}`.
let raHistory = null;
const loadRarest = async items => {
    const out = {};
    await Promise.all(items.map(async item => {
        const key = `${item.platform}-${item.gameId}`;
        try {
            if (item.platform === 'ra') {
                raHistory ??= (async () => {
                    const idx = await fetch('../data/ra/history/index.json').then(r => r.json());
                    const files = await Promise.all(Object.keys(idx.years || {}).map(y =>
                        fetch(`../data/ra/history/${y}.json`).then(r => r.json()).catch(() => ({ unlocks: [] }))));
                    const best = {};
                    for (const f of files) for (const u of f.unlocks || []) {
                        if (u.r == null) continue;
                        if (!best[u.g] || u.r < best[u.g].r) best[u.g] = { r: u.r, n: u.n, hc: u.hc };
                    }
                    return best;
                })();
                const hit = (await raHistory)[item.gameId];
                if (hit) out[key] = hit;
                return;
            }
            const game = await fetch(`../data/${item.platform}/games/${item.gameId}.json`).then(r => r.json());
            let best = null;
            for (const a of game.achievements || []) {
                if (!a.unlocked || a.globalPct == null) continue;
                if (!best || a.globalPct < best.globalPct) best = a;
            }
            if (best) out[key] = {
                r: best.globalPct, n: best.displayName,
                icon: item.platform === 'steam' ? achIconUrl(item.gameId, best.iconUrl) : xboxImg(best.iconUrl, 64),
            };
        } catch { /* no data: the cell shows – */ }
    }));
    return out;
};

// ── App ───────────────────────────────────────────────────────────────────────

const App = () => {
    const currentYear = String(new Date().getFullYear());

    const [raProfile,        setRaProfile]        = useState(null);
    const [raArt,            setRaArt]            = useState({});   // data/ra/art.json games: wide art for highlights
    const [steamProfile,     setSteamProfile]     = useState(null);
    const [beatenSteamGames, setBeatenSteamGames] = useState(null);
    const [xboxProfile,      setXboxProfile]      = useState(null);
    const [beatenXboxGames,  setBeatenXboxGames]  = useState(null);
    const [platform,         setPlatform]         = useState('all');
    const [showBeaten,       setShowBeaten]       = useState(true);
    const [hiddenTags,       setHiddenTags]       = useState(new Set(['Hack', 'Homebrew', 'Prototype']));
    // Open years are remembered on this device (gh:cmpYears) for the running year; a new year starts over
    // with only itself open
    const [expandedYears,    setExpandedYears]    = useState(() => {
        try {
            const v = JSON.parse(localStorage.getItem('gh:cmpYears') || 'null');
            if (v && v.y === currentYear && Array.isArray(v.open)) return new Set(v.open);
        } catch { /* default */ }
        return new Set([currentYear]);
    });

    const toggleYear = year =>
        setExpandedYears(prev => {
            const next = new Set(prev);
            next.has(year) ? next.delete(year) : next.add(year);
            try { localStorage.setItem('gh:cmpYears', JSON.stringify({ y: currentYear, open: [...next] })); } catch { /* private mode */ }
            return next;
        });

    useEffect(() => {
        fetch('../data/ra/profile.json')
            .then(r => r.json()).then(setRaProfile).catch(() => setRaProfile({}));
        fetch('../data/ra/art.json')
            .then(r => r.ok ? r.json() : {}).then(d => setRaArt(d?.games ?? {})).catch(() => {});
        fetch('../data/steam/profile.json')
            .then(r => r.json()).then(setSteamProfile).catch(() => setSteamProfile({}));
        fetch('../data/xbox/profile.json')
            .then(r => r.json()).then(setXboxProfile).catch(() => setXboxProfile({}));
        loadBeaten('xbox').then(setBeatenXboxGames);
        loadBeaten('steam').then(setBeatenSteamGames);
    }, []);
    const [logged, setLogged] = useState(null);

    const pool = useMemo(() => {
        const raTotals     = Object.fromEntries((raProfile?.gameAwardsAndProgress?.results ?? []).map(g => [g.gameId, g.maxPossible]));
        const ra           = normalizeRA(raProfile?.pageAwards?.visibleUserAwards ?? [], showBeaten, raTotals)
            .map(c => { const a = raArt[c.gameId]; return a?.grid ? { ...c, wideUrl: a.grid.thumb, wideArt: a.hero?.thumb ?? a.grid.thumb } : c; })
            .map(c => c.platform === 'ra' ? { ...c, iconUrl: raIcon(c.iconUrl, c.gameId, raArt) } : c);   // RA placeholder → picked icon
        const steamPerfect = normalizeSteam(steamProfile?.perfectGames ?? []);
        const steamBeaten  = showBeaten ? normalizeSteamBeaten(beatenSteamGames ?? []) : [];
        const xboxDone     = normalizeXbox(xboxProfile?.perfectGames ?? []);
        const xboxBeaten   = showBeaten ? normalizeXboxBeaten(beatenXboxGames ?? []) : [];
        let all = dedupeCompletions([...ra, ...steamPerfect, ...steamBeaten, ...xboxDone, ...xboxBeaten]);
        if (hiddenTags.size > 0)  all = all.filter(c => !c.tags?.some(t => hiddenTags.has(t)));
        return all.sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt));
    }, [raProfile, raArt, steamProfile, beatenSteamGames, xboxProfile, beatenXboxGames, showBeaten, hiddenTags]);
    const completions = useMemo(() => platform === 'all' ? pool : pool.filter(c => c.platform === platform), [pool, platform]);
    // The play log of every year with a finished game (from LOG_FIRST_YEAR), for hours played in the year
    const poolYears = useMemo(() => [...new Set(pool.map(c => +dayKey(c.completedAt).slice(0, 4)))].sort().join(), [pool]);
    useEffect(() => { if (poolYears) loadLogged([...new Set([...poolYears.split(',').map(Number), new Date().getFullYear()])]).then(setLogged); }, [poolYears]);
    const platformCounts = useMemo(() => {
        const n = { all: pool.length, ra: 0, steam: 0, xbox: 0 };
        pool.forEach(c => { n[c.platform] += 1; });
        return n;
    }, [pool]);

    const groups  = useMemo(() => groupByMonth(completions), [completions]);
    const loading = raProfile === null || steamProfile === null || beatenSteamGames === null
        || xboxProfile === null || beatenXboxGames === null;
    // Group months under years for rendering
    const byYear = useMemo(() => {
        const map = {};
        groups.forEach(([key, items]) => {
            const year = key.split('-')[0];
            if (!map[year]) map[year] = [];
            map[year].push([key, items]);
        });
        return Object.entries(map).sort(([a], [b]) => +b - +a);
    }, [groups]);

    // Rarest achievements of the completed games on screen that don't carry one (see loadRarest)
    const [rarest, setRarest] = useState({});
    const rarestRequested = React.useRef(new Set());
    useEffect(() => {
        const todo = [];
        byYear.forEach(([year, monthGroups]) => {
            if (!expandedYears.has(year)) return;
            monthGroups.forEach(([, items]) => items.forEach(i => {
                const key = `${i.platform}-${i.gameId}`;
                if (isComplete(i) && !i.rarest && !rarestRequested.current.has(key)) { rarestRequested.current.add(key); todo.push(i); }
            }));
        });
        if (todo.length) loadRarest(todo).then(r => setRarest(prev => ({ ...prev, ...r })));
    }, [byYear, expandedYears]);

    // Share cards (assets/share.js): every game the filters show, in the shape the timeline cards (share-done.js) and the Shelf
    // read; the sheet cuts it to a year. Days, months and years in the viewer's timezone, as the page groups them. The fact: the
    // rarest unlock of a completed game (when known; share.js looks up the rest for a small year), the win condition of a beaten one
    const shareShelf = useMemo(() => loading || !completions.length ? null : {
        kind: 'shelf', label: 'Finished games', plat: platform, platName: { ra: 'RetroAchievements', steam: 'Steam', xbox: 'Xbox' }[platform],
        items: completions.map(c => {
            const d = dayKey(c.completedAt), top = isComplete(c), rare = top ? c.rarest ?? rarest[`${c.platform}-${c.gameId}`] : null;
            return { p: c.platform, id: String(c.gameId), top, at: toMs(c.completedAt), y: +d.slice(0, 4), mo: +d.slice(5, 7) - 1, day: +d.slice(8, 10),
                name: c.gameName, console: c.console ?? null, pt: c.playtime || 0, ym: logged?.years[d.slice(0, 4)]?.[`${c.platform}-${c.gameId}`] ?? 0,
                fact: top ? (rare ? { n: rare.n, r: rare.r } : null) : c.lastAchName ? { n: c.lastAchName, r: c.lastAchGlobalPct ?? null } : null,
                icon: c.platform === 'ra' ? c.rawIcon : c.platform === 'xbox' ? c.xIcon : c.iconUrl,
                shot: c.platform === 'ra' ? c.artUrl : null, headerUrl: c.platform === 'steam' ? c.artUrl : null, coverUrl: c.coverUrl ?? null, hero: c.platform === 'xbox' ? c.xHero : null };
        }),
        loggedFrom: logged?.from ?? null,
    }, [completions, loading, platform, rarest, logged]);
    const openShareFor = year => shareShelf && import('../assets/share.js').then(m => m.openShare({ kind: 'recap', recap: shareShelf, year }));

    return (
        <div className="bg-[#171a21] text-[#c6d4df] min-h-screen flex flex-col font-sans selection:bg-[#66c0f4] selection:text-[#171a21]">

            {/* Topbar */}
            <div className="page-topbar sticky top-0 z-50 bg-[#131a22] border-b border-[#101214] px-4 md:px-8 py-1.5 flex items-center gap-2 text-[10px]">
                <a href="../" className="sp-brand"><img src="../assets/favicon.svg" alt="" />Savepoint</a>
                <span className="text-[#2a475e]">›</span>
                <a href="../" data-site-user="" className="text-[#546270] font-bold tracking-[0.15em] uppercase hover:text-[#8f98a0] transition-colors"></a>
                <span className="text-[#2a475e]">›</span>
                <span className="text-[#c6d4df]">Completions</span>
            </div>

            {/* Header */}
            <header className="bg-[#1b2838] border-b border-[#2a475e] px-4 md:px-8 pt-8 pb-5 md:pt-5 shadow-md">
                <div className="max-w-5xl mx-auto">
                    <div className="flex items-center gap-3">
                        <span className="w-[3px] h-6 bg-[#e5b143] rounded-[1px] shrink-0" />
                        <h1 className="text-2xl md:text-[26px] text-white font-medium tracking-wide leading-none flex items-center gap-3">
                            <Star size={22} fill="currentColor" className="text-[#e5b143]" /> Completions
                        </h1>
                        {!loading && (
                            <span className="ml-1 hidden min-[400px]:inline whitespace-nowrap text-[12px] text-[#8f98a0] anim-fade"><Roll id="cmp:total" value={completions.length} className="text-[#c6d4df] font-semibold tabular-nums" /> total</span>
                        )}
                        <span className="ml-auto text-[10px] text-[#546270]" title="Dates are shown in your timezone"><span className="hidden sm:inline">{TZ}</span></span>
                        {/* Swaps in the page's next design (preview.js) */}
                        {!loading && <button className="share-btn bld anim-fade" role="switch" aria-checked="false" title="Preview build: try the next design" onClick={() => window.cmpSwitch()}><FlaskConical size={14} />Preview</button>}
                        {shareShelf && (
                            <button className="share-btn anim-fade" aria-label="Share these games" title="Share these games"
                                onClick={() => openShareFor(null)}>
                                <Share2 size={14} />
                            </button>
                        )}
                    </div>
                </div>
            </header>

            <main className="max-w-5xl mx-auto px-4 md:px-8 py-6 flex-1 w-full">

                {/* Filters: platform, then what to include; one row that scrolls sideways (styles in assets/ui.css) */}
                <div className="frow mb-6" role="group" aria-label="Filter completions">
                    {[
                        { value: 'all',   label: 'All'   },
                        { value: 'ra',    label: 'RA'    },
                        { value: 'steam', label: 'Steam' },
                        { value: 'xbox',  label: 'Xbox'  },
                    ].map(opt => (
                        <button key={opt.value} onClick={() => setPlatform(opt.value)} aria-pressed={platform === opt.value}
                            className={`fchip ${platform === opt.value ? 'on' : ''}`}>{opt.label}{!loading && <span className="n">{platformCounts[opt.value]}</span>}</button>
                    ))}
                    <span className="fsep" />
                    <button onClick={() => setShowBeaten(v => !v)} aria-pressed={showBeaten} title="Include beaten games"
                        className={`fchip ${showBeaten ? 'on' : ''}`}>
                        {showBeaten ? <Check size={12} /> : <Plus size={12} />}Beaten
                    </button>
                    {[['Hack', 'Hacks'], ['Homebrew', 'Homebrew'], ['Prototype', 'Prototypes']].map(([tag, label]) => {
                        const shown = !hiddenTags.has(tag);
                        return (
                            <button key={tag} aria-pressed={shown} title={`Include ${label.toLowerCase()}`}
                                onClick={() => setHiddenTags(prev => {
                                    const next = new Set(prev);
                                    next.has(tag) ? next.delete(tag) : next.add(tag);
                                    return next;
                                })}
                                className={`fchip ${shown ? 'on' : ''}`}>
                                {shown ? <Check size={12} /> : <Plus size={12} />}{label}
                            </button>
                        );
                    })}
                </div>

                {/* Content */}
                {loading ? (
                    <div className="flex flex-col gap-4" aria-busy="true">
                        <div className="flex items-center gap-3"><div className="shimmer h-5 w-14 rounded-[2px]" /><div className="shimmer h-3 w-48 rounded-[2px]" /></div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pl-6">
                            {[...Array(3)].map((_, i) => (
                                <div key={i} className="bg-[#1b2838] border border-[#1e2d3a] rounded-[3px] overflow-hidden">
                                    <div className="shimmer aspect-[460/215]" />
                                    <div className="p-3 flex flex-col gap-2"><div className="shimmer h-3 w-2/3 rounded-[2px]" /><div className="shimmer h-2.5 w-1/2 rounded-[2px]" /></div>
                                </div>
                            ))}
                        </div>
                        <div className="flex flex-col gap-2 pl-6">
                            {[...Array(3)].map((_, i) => (
                                <div key={i} className="flex items-center gap-3 bg-[#1b2838] border border-[#1e2d3a] rounded-[3px] p-2.5">
                                    <div className="shimmer w-11 h-11 rounded-[2px] shrink-0" />
                                    <div className="flex-1 flex flex-col gap-2"><div className="shimmer h-3 rounded-[2px]" style={{ width: `${45 + i * 12}%` }} /><div className="shimmer h-2.5 w-28 rounded-[2px]" /></div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : completions.length === 0 ? (
                    <div className="text-center py-16 text-[#546270] text-[11px] anim-fade">No completions found.</div>
                ) : (
                    // Fades in over the skeleton, and again when a filter changes the list.
                    // Years stay in order: an open year in full, each run of closed years as one line each (two columns on desktop).
                    <div key={`${platform}-${showBeaten}-${[...hiddenTags].sort().join(',')}`} className="flex flex-col gap-8 anim-in">
                        {byYear.reduce((segs, [year, monthGroups]) => {
                            const items = monthGroups.flatMap(([, list]) => list);
                            if (expandedYears.has(year)) segs.push({ open: true, year, items });
                            else if (segs.length && !segs[segs.length - 1].open) segs[segs.length - 1].years.push({ year, items });
                            else segs.push({ open: false, years: [{ year, items }] });
                            return segs;
                        }, []).map(seg => seg.open ? (
                            <div key={seg.year} className="anim-fade">
                                <YearOpen year={seg.year} items={seg.items} rarest={rarest} logged={logged} onToggle={() => toggleYear(seg.year)} onShare={shareShelf ? () => openShareFor(+seg.year) : null} />
                            </div>
                        ) : (
                            <div key={`closed-${seg.years[0].year}`} className="grid grid-cols-1 md:grid-cols-2 md:gap-x-8 border-b border-[#22344a]">
                                {seg.years.map(({ year, items }) => (
                                    <YearClosed key={year} year={year} items={items} onToggle={() => toggleYear(year)} />
                                ))}
                            </div>
                        ))}
                    </div>
                )}
            </main>

            {/* Footer */}
            <footer className="bg-[#1b2838] border-t-2 border-[#2a475e] px-4 md:px-8 py-2.5 flex items-center gap-3 mt-auto">
                <div className="w-[3px] h-[18px] rounded-[1px] bg-[#e5b143] opacity-50 shrink-0" />
                <p className="text-[10px] text-[#546270]">Savepoint · Completions</p>
                <a href="../" className="ml-auto text-[10px] text-[#546270] hover:text-[#66c0f4] transition-colors">← Back to hub</a>
            </footer>

        </div>
    );
};

// The page shows this build or the preview, whichever the switch says (cmpBuild, index.html)
window.cmpBuild('stable', el => { const root = createRoot(el); root.render(<App />); return root; });
