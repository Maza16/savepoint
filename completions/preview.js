// The Completions page's preview build, shown while the Preview switch is on (gh:profPreview, one for the whole app; see CLAUDE.md here).
// The header, the phone's stage and the logos come from ../assets/preview-kit.js (styles in preview.css), the rest is in index.html
import React, { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Star, Gem, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Flame, Feather, Check, Plus, Medal, Clock, Share2 } from 'lucide-react';
import { TZ, fmtDate, yearOf, keyToDate, dayKey, toMs, splitByDay } from '../assets/time.js';
import { raIcon } from '../assets/ra-icon.js';
import { steamPick, steamArtReady } from '../assets/steam-art.js';
import { gameProps, openGame } from '../assets/game-sheet.js';
import { Roll } from '../assets/roll.js';
import { TitleHead, NoStage, Stage as KitStage, pvGame, useAsync, useLogo } from '../assets/preview-kit.js';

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
            lastAchIcon: a.winCondition?.badge ? `${RA_MEDIA}/Badge/${a.winCondition.badge}.png` : null,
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
        lastAchIcon: achIconUrl(g.appId, g.winCondIconHash),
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
        poster: xboxImg(g.posterUrl, 300) ?? null, gamerscore: g.totalGamerscore ?? null,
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
        poster: xboxImg(g.posterUrl, 300) ?? null, unlocked: g.unlocked ?? null, gamerscore: g.gamerscore ?? null,
        total: g.total,
        lastAchName: g.winConditionName,
        lastAchGlobalPct: g.winCondGlobalPct,
        lastAchIcon: g.winCondIconUrl ? xboxImg(g.winCondIconUrl, 64) : null,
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

// ── Group by year ─────────────────────────────────────────────────────────────

const groupByYear = completions => {
    const map = {};
    completions.forEach(c => { (map[yearOf(c.completedAt) ?? 'Unknown'] ??= []).push(c); });
    return Object.entries(map).sort(([a], [b]) => +b - +a).map(([year, items]) => ({ year, items }));
};

// ── Pieces ────────────────────────────────────────────────────────────────────

const isComplete = item => item.type !== 'beaten';
const STATUS_LABEL = { mastered: 'Mastered', perfect: 'Perfect', completed: 'Completed' };
const PLATFORM_LABEL = { ra: 'RetroAchievements', steam: 'Steam', xbox: 'Xbox' };
const keyOf = item => `${item.platform}-${item.gameId}`;
const nameOf = item => item.baseTitle || item.gameName;
const linkOf = item => gameProps(item.platform, item.gameId, { title: item.gameName, icon: item.iconUrl });
const steamArt = (item, file) => `https://cdn.akamai.steamstatic.com/steam/apps/${item.gameId}/${file}`;
// The box art, or the one picked in the admin (`size`: thumb is 267px wide, url the original). Looked up here, never written on the
// item: the share cards read its coverUrl and can't use a pick
const steamCover = (item, size = 'thumb') => steamPick(item.gameId)?.cover?.[size] ?? (item.coverUrl || steamArt(item, 'library_600x900.jpg'));
const smooth = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
const fmtDayMonth = v => fmtDate(v, { day: 'numeric', month: 'short' });

const useMedia = query => {
    const [on, setOn] = useState(() => matchMedia(query).matches);
    useEffect(() => {
        const m = matchMedia(query), f = () => setOn(m.matches);
        f(); m.addEventListener('change', f);
        return () => m.removeEventListener('change', f);
    }, [query]);
    return on;
};
// An element's width, known before the first paint (a ResizeObserver alone only reports in a visible tab)
const useWidth = () => {
    const ref = useRef(null), [w, setW] = useState(0);
    useLayoutEffect(() => {
        const f = () => ref.current && setW(ref.current.clientWidth);
        f();
        let t = 0;
        const ro = new ResizeObserver(() => { cancelAnimationFrame(t); t = requestAnimationFrame(f); });
        ro.observe(ref.current);
        return () => { cancelAnimationFrame(t); ro.disconnect(); };
    }, []);
    return [ref, w];
};

// Art fades in once it has loaded instead of painting in line by line (.img-in, assets/ui.css)
const fadeIn = { onLoad: e => e.currentTarget.classList.add('ok'), ref: el => { if (el?.complete && el.naturalWidth) el.classList.add('ok'); } };
// The first of `src` that loads; with none left, `none`
const Img = ({ src, cls = '', none = null, eager, onReady }) => {
    const list = src.filter(Boolean), key = list.join();
    const [k, setK] = useState(0);
    useEffect(() => setK(0), [key]);
    if (!list[k]) return none;
    return <img key={list[k]} src={list[k]} alt="" loading={eager ? 'eager' : 'lazy'} className={`img-in ${cls}`} ref={fadeIn.ref}
        onLoad={e => { fadeIn.onLoad(e); e.currentTarget.classList.toggle('wd', e.currentTarget.naturalWidth > e.currentTarget.naturalHeight * 1.5); onReady?.(e); }} onError={() => setK(n => n + 1)} />;
};
// Lying down: the store banner (Steam, RA with a picked one, Xbox's wide art); an RA game without one shows its icon on its own
// blurred screenshot
const Banner = ({ item }) => {
    const ra = item.platform === 'ra' && !item.wideUrl;
    return <span className="bnr">{ra
        ? <><Img src={[item.artUrl]} cls="blur" none={<img src={item.iconUrl} alt="" className="art-icon" />} /><Img src={[item.iconUrl]} cls="px mid" /></>
        : <Img src={[item.wideUrl, item.artUrl]} cls="full" none={<img src={item.iconUrl} alt="" className="art-icon" />} />}</span>;
};
// Standing up: the portrait box art; without one, the square icon or banner on its own blurred art
const Case = ({ item }) => {
    const src = item.platform === 'steam' ? steamCover(item) : item.poster;
    const own = item.platform === 'steam' ? item.artUrl : item.iconUrl;
    return <span className="case"><Img src={[src]} cls="full" none={<>
        <Img src={[item.wideArt, item.artUrl, own]} cls="blur" /><Img src={[own]} cls={`mid ${item.platform === 'ra' ? 'px' : ''}`} /><span className="nm">{nameOf(item)}</span></>} /></span>;
};
const Mini = ({ item }) => <Img src={[item.platform === 'steam' ? steamCover(item) : item.poster, item.platform === 'steam' ? item.artUrl : item.iconUrl]}
    cls={`${isComplete(item) ? 'top' : ''} ${item.platform === 'ra' ? 'px' : ''}`} />;

const Name = ({ item }) => <b className="gn">{nameOf(item)}{item.subsetName && <span className="ss">{item.subsetName}</span>}{item.tags?.length > 0 && <span className="tg"><TildeTags tags={item.tags} /></span>}</b>;
const Tier = ({ item }) => isComplete(item)
    ? <span className="tier top"><Star size={11} fill="currentColor" />{STATUS_LABEL[item.type]}</span>
    : <span className="tier"><Medal size={12} />Beaten</span>;
// The platform's icon and the hours played, kept on one line together
const Played = ({ item }) => <span className="pt"><img src={`../assets/icon-${item.platform}.png`} alt={PLATFORM_LABEL[item.platform]} />{item.playtime > 0 && <small>{formatPlaytime(item.playtime)}</small>}</span>;
const Counts = ({ items }) => {
    const done = items.filter(isComplete).length, beaten = items.length - done;
    return <span className="cts">
        {done > 0 && <span className="g" title={`${done} completed`}><Star size={11} fill="currentColor" />{done}</span>}
        {beaten > 0 && <span className="s" title={`${beaten} beaten`}><Medal size={12} />{beaten}</span>}
    </span>;
};

// The achievement worth naming: the rarest of a completed game, the one that beat a beaten game. `rare`: undefined while it loads
const factOf = (item, rare) => isComplete(item)
    ? rare && { n: rare.n, r: rare.r, hc: rare.hc, icon: rare.icon, k: 'Rarest achievement' }
    : item.lastAchName && { n: item.lastAchName, r: item.lastAchGlobalPct, hc: item.hardcore, icon: item.lastAchIcon, k: 'Beaten with' };
// Under a game's name on the phone: decoration, so tiny (the owner's call)
const Ach = ({ item, rare }) => {
    const f = factOf(item, rare), ra = item.platform === 'ra', I = ra ? (f?.hc ? Flame : Feather) : Gem;
    if (!f) return isComplete(item) && rare === undefined ? <span className="ach"><span className="shimmer h-[11px] w-20" /></span> : null;
    return <span className="ach" title={`${f.k}: ${f.n}`}>{f.icon && <img src={f.icon} alt="" loading="lazy" />}
        <span>{f.n}{f.r != null && <b style={{ color: ra ? (f.hc ? '#ff6b6b' : '#8f98a0') : rarityColor(f.r) }}><I size={8} />{f.r}%</b>}</span></span>;
};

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
const YearHours = ({ logged, year, items }) => {
    const h = yearHours(logged, year, items);
    return h?.mins >= 60 && <span className="yh anim-fade"><Clock size={12} /><b>{Math.round(h.mins / 60).toLocaleString('en-US')}h</b> played{h.since && ` since ${sinceLabel(h.since)}`}</span>;
};

// ── Desktop: the stage ────────────────────────────────────────────────────────
// Like a console's home screen: the picked game's art fills it, its year stands along the bottom

// Some Steam hero art is a blank colour, or has everything on the side the text covers (Hook, VOI, Hexcells, Tales of Vesperia).
// Counts how much changes from one spot to the next in the part that stays in sight; those four score under 0.04, the next
// lowest of 36 is 0.21 (checked 2026-12-25). Steam's images may be read (CORS)
const isPlain = img => {
    try {
        const W = 96, H = 31, c = document.createElement('canvas'); c.width = W; c.height = H;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, W, H);
        const d = x.getImageData(0, 0, W, H).data; let busy = 0, all = 0;
        for (let r = 0; r < H - 1; r++) for (let q = 46; q < 84; q++) {
            const i = (r * W + q) * 4; let m = 0;
            for (let k = 0; k < 3; k++) m = Math.max(m, Math.abs(d[i + k] - d[i + 4 + k]), Math.abs(d[i + k] - d[i + W * 4 + k]));
            all++; if (m > 12) busy++;
        }
        return busy / all < 0.1;
    } catch { return false; }
};
// One game's art. Wide art without a logo (Steam, RA with a picked one) fills the stage. Xbox's has the logo in it, so the whole
// picture stands on the right, over a blurred copy of itself. Without usable wide art: the box art or RA icon, large, over a blur (`flat`, the phone's panel: Steam's
// store banner instead, which has the panel's shape)
const ArtLayer = ({ item, onReady, flat }) => {
    const p = item.platform, pick = p === 'steam' ? steamPick(item.gameId)?.hero : null, hero = pick ? pick.url : p === 'steam' ? steamArt(item, 'library_hero.jpg') : p === 'ra' ? item.heroArt : null;
    const [soft, setSoft] = useState(!hero && !item.xHero), [on, setOn] = useState(false), seen = useRef(false);
    const ready = () => { if (!seen.current) { seen.current = true; setOn(true); onReady(); } };
    const own = p === 'steam' ? flat ? [item.artUrl] : [steamCover(item, 'url'), item.artUrl] : [item.poster, item.iconUrl];
    return <div className={`stg-l ${on ? 'on' : ''} ${soft ? 'soft' : item.xHero ? 'xb' : ''}`}>{soft
        ? <><Img src={[item.artUrl, ...own]} cls="b" eager none={<img src={item.iconUrl} alt="" className="art-icon" />} /><Img src={own} cls={`i ${p === 'ra' ? 'px' : ''}`} eager onReady={ready} /></>
        : item.xHero ? <><img src={xboxImg(item.xHero, 320)} alt="" className="b" /><img src={xboxImg(item.xHero, 1600)} alt="" className="f" onLoad={ready} onError={() => setSoft(true)} /></>
        : p === 'ra' || pick ? <><img src={pick ? pick.thumb : item.wideArt} alt="" className="h" onLoad={ready} /><Img src={[hero]} cls="h" eager onReady={ready} none={<Nothing then={() => seen.current || setSoft(true)} />} /></>
        : <img src={hero} alt="" crossOrigin="anonymous" className="h" onLoad={e => (isPlain(e.currentTarget) ? setSoft(true) : ready())} onError={() => setSoft(true)} />}</div>;
};
const Nothing = ({ then }) => { useEffect(() => { then(); }, []); return null; };
// The last picture stays until the next one has loaded and faded in over it
let layerId = 0;
const StageArt = ({ item }) => {
    const [layers, setLayers] = useState(() => [{ id: ++layerId, item }]), ready = useRef(new Set());
    useEffect(() => setLayers(l => keyOf(l.at(-1).item) === keyOf(item) ? l : [...l.filter(x => ready.current.has(x.id)).slice(-1), { id: ++layerId, item }]), [item]);
    const done = id => { ready.current.add(id); setTimeout(() => setLayers(l => { const i = l.findIndex(x => x.id === id); return i > 0 ? l.slice(i) : l; }), 340); };
    return <div className="stg-bg" aria-hidden="true">{layers.map(l => <ArtLayer key={l.id} item={l.item} onReady={() => done(l.id)} />)}</div>;
};

const stageName = item => nameOf(item).replace(/[®™©]/g, '').replace(/\s+(for|-|–)\s+Xbox.*$/i, '').trim();
// The game in the shape the kit's stage reads (its own file: moved art and logo addresses)
const useGame = item => useAsync(item ? keyOf(item) : null, async () => ({ ...await pvGame(item.platform, item.gameId, { name: item.gameName, icon: item.iconUrl }), name: stageName(item) }));
// A game's own logo (Steam's, or picked in the admin); its name when it has none, or when the logo takes longer than 1.5 s. Decided once (useLogo): a written
// name never turns into a logo in front of you
const Title = ({ item }) => {
    const want = item.platform !== 'xbox', g = useGame(want ? item : null), logo = useLogo(keyOf(item), want, !!g, g, 1500), name = stageName(item);
    return <div className="stg-h">{logo ? <img src={logo.src} alt={name} className="cp-logo anim-fade" /> : logo === undefined ? <span className="shimmer h-[56px] w-64" aria-label={name} /> : <h2 className={`anim-fade${name.length > 34 ? ' long' : ''}`}>{name}</h2>}</div>;
};
const StageInfo = ({ item, rare }) => {
    const top = isComplete(item), f = factOf(item, rare), xb = item.platform === 'xbox';
    const facts = [
        item.playtime > 0 && [formatPlaytime(item.playtime), 'Played'],
        top && item.total != null && [item.total, 'Achievements'],
        !top && item.unlocked != null && [<>{item.unlocked}<i>/{item.total}</i></>, 'Achievements'],
        xb && item.gamerscore != null && [<>{item.gamerscore.toLocaleString('en-US')}<i>G</i></>, 'Gamerscore'],
        item.console ? [item.console, 'Console'] : [PLATFORM_LABEL[item.platform], 'Platform'],
    ].filter(Boolean);
    return <div className="stg-m">
        <p className={`stg-k ${top ? 'top' : ''}`}>{top ? <Star size={14} fill="currentColor" /> : <Medal size={15} />}{top ? STATUS_LABEL[item.type] : 'Beaten'}
            {item.platform === 'ra' && item.hardcore && <Flame size={14} color="#ff6b6b" aria-label="Hardcore" />}<i>{fmtDate(item.completedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</i></p>
        <Title item={item} />
        {(item.subsetName || item.tags?.length > 0) && <p className="stg-s">{item.subsetName}<TildeTags tags={item.tags ?? []} /></p>}
        <div className="stg-f">{facts.map(([v, l]) => <span key={l}><b>{v}</b>{l}</span>)}</div>
        {f ? <div className={`stg-a ${top ? 'anim-fade' : ''}`}>{f.icon && <img src={f.icon} alt="" />}<span><small>{f.k}</small><b>{f.n}</b></span>
            {f.r != null && <em style={{ color: rarityColor(f.r) }}>{f.r}%</em>}</div>
            : top && rare === undefined && <div className="stg-a"><span className="shimmer h-[42px] w-[42px]" /><span><span className="shimmer h-[13px] w-24" /><span className="shimmer h-[15px] w-36" /></span></div>}
        <a {...linkOf(item)} className="press stg-go">All achievements</a>
    </div>;
};

// The year's games. Completed ones lie wide, beaten ones stand: gold and silver differ in shape too. All one height: as tall as
// lets the year fit, and when that would get too small the row slides instead, with arrows at its ends. Under each its date and hours
// on a line, so a year can be read without picking
const WIDE = 460 / 215, TALL = 2 / 3, GAP = 10, H_MAX = 160, H_MIN = 136, H_SLIDE = 150;
const StageRow = ({ items, item, pick }) => {
    const [ref, W] = useWidth(), [ends, setEnds] = useState([false, false]);
    const n = items.filter(isComplete).length;
    const fit = (W - 6 - GAP * (items.length - 1)) / (n * WIDE + (items.length - n) * TALL), h = Math.floor(fit < H_MIN ? H_SLIDE : Math.min(H_MAX, fit));
    const look = () => { const e = ref.current; if (e) setEnds([e.scrollLeft > 4, e.scrollLeft + e.clientWidth < e.scrollWidth - 4]); };
    useLayoutEffect(look, [W, h, items]);
    const at = items.indexOf(item);
    // The picked game comes into view; one that already is stays put, so a second click still lands on it
    useEffect(() => {
        const e = ref.current, c = e?.children[at];
        if (!c) return;
        const l = c.offsetLeft - 3, r = l + c.offsetWidth + 6, peek = 60;
        if (l < e.scrollLeft) e.scrollTo({ left: l - peek, behavior: smooth() });
        else if (r > e.scrollLeft + e.clientWidth) e.scrollTo({ left: r - e.clientWidth + peek, behavior: smooth() });
    }, [at]);
    const step = d => ref.current.scrollBy({ left: d * ref.current.clientWidth * .8, behavior: smooth() });
    const onKeyDown = e => {
        const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: items.length - 1 }[e.key];
        if (to === undefined || !items[to]) return;
        e.preventDefault(); pick(items[to]); ref.current.children[to].focus({ preventScroll: true });
    };
    return <div className="stg-w" style={{ '--h': `${h}px` }}>
        <div className="stg-r" ref={ref} onScroll={look} onKeyDown={onKeyDown} role="group" aria-label="Games of the year" style={{ visibility: W ? undefined : 'hidden' }}>
            {items.map(i => <button key={keyOf(i)} className={`${isComplete(i) ? 'w' : 't'} ${i === item ? 'on' : ''}`} aria-pressed={i === item} tabIndex={i === item ? 0 : -1}
                title={i.gameName} aria-label={`${i.gameName}, ${isComplete(i) ? STATUS_LABEL[i.type] : 'Beaten'}, ${fmtDayMonth(i.completedAt)}`}
                onClick={() => (i === item ? openGame({ p: i.platform, id: String(i.gameId), title: i.gameName, icon: i.iconUrl }) : pick(i))}>
                {isComplete(i) ? <Banner item={i} /> : <Case item={i} />}
                <span className="lb"><b>{fmtDayMonth(i.completedAt)}</b>{i.playtime > 0 && <small>{formatPlaytime(i.playtime)}</small>}</span></button>)}
        </div>
        {ends[0] && <button className="stg-n l anim-fade" onClick={() => step(-1)} aria-label="Newer games"><ChevronLeft size={20} /></button>}
        {ends[1] && <button className="stg-n r anim-fade" onClick={() => step(1)} aria-label="Older games"><ChevronRight size={20} /></button>}
    </div>;
};
// A year's finished games as a small bar, gold over silver, against the busiest year
const YearBar = ({ items, max }) => { const d = items.filter(isComplete).length; return <span className="yb"><i className="s pv-y" style={{ height: (items.length - d) / max * 26 }} /><i className="g pv-y" style={{ height: d / max * 26 }} /></span>; };
const Stage = ({ years, rare, ask, logged, onShare, chips }) => {
    const [y, setY] = useState(null), [k, setK] = useState(null);
    const cur = years.find(a => a.year === y) ?? years[0], item = cur.items.find(i => keyOf(i) === k) ?? cur.items[0];
    const max = Math.max(...years.map(a => a.items.length));
    useEffect(() => { ask([item]); }, [item]);
    return <div className="stg"><StageArt item={item} />
        <div className="stg-in">{chips}
            <StageInfo key={keyOf(item)} item={item} rare={rare(item)} />
            <div className="stg-y"><nav aria-label="Years">{years.map(a => <button key={a.year} className={a.year === cur.year ? 'on' : ''} aria-pressed={a.year === cur.year} onClick={() => { setY(a.year); setK(null); }}><YearBar items={a.items} max={max} /><b>{a.year}</b>{a.year === cur.year && <Counts items={a.items} />}</button>)}</nav>
                <YearHours logged={logged} year={cur.year} items={cur.items} />
                <button className="share-btn" aria-label={`Share ${cur.year}`} title={`Share ${cur.year}`} onClick={() => onShare(+cur.year)}><Share2 size={14} /></button></div>
            <StageRow key={`${cur.year}-${cur.items.length}`} items={cur.items} item={item} pick={i => setK(keyOf(i))} />
        </div></div>;
};

// ── Phones and tablets: the timeline ──────────────────────────────────────────
// A spine down the page, newest year first, with a date block per game. Completed games lie across the page in gold frames on their
// wide art, beaten ones stand beside the spine. A tap opens a game in place: one big panel at a time, its button leads to the sheet

const NODE = 38, GUTTER = 58;
// A frame's art: wide art without a logo; without usable art Steam's store banner (the frame's shape), else the icon beside the name
const FrameArt = ({ item }) => {
    const p = item.platform, pick = p === 'steam' ? steamPick(item.gameId)?.hero : null, own = p === 'steam' && !pick;   // own: Steam's file, readable (a pick isn't)
    const wideSrc = pick ? pick.thumb : own ? steamArt(item, 'library_hero.jpg') : p === 'ra' ? item.heroArt && item.wideArt : item.xHero && xboxImg(item.xHero, 960);
    const [plain, setPlain] = useState(!wideSrc);
    if (!plain) return <img src={wideSrc} alt="" loading="lazy" className="img-in full" ref={fadeIn.ref} crossOrigin={own ? 'anonymous' : undefined}
        onLoad={e => (own && isPlain(e.currentTarget) ? setPlain(true) : fadeIn.onLoad(e))} onError={() => setPlain(true)} />;
    return p === 'steam' ? <Img src={[item.artUrl]} cls="full bn" />
        : <><Img src={[item.artUrl]} cls="blur" none={<img src={item.iconUrl} alt="" className="art-icon" />} /><Img src={[item.iconUrl]} cls={`ic ${p === 'ra' ? 'px' : ''}`} /></>;
};
const Frame = ({ item, rare, onOpen }) => <button className="press frame" onClick={onOpen} aria-expanded="false"><span className="fa"><FrameArt item={item} />
    <span className="fx"><Name item={item} /><span className="ln"><Tier item={item} /><Played item={item} /><Ach item={item} rare={rare} /></span></span></span></button>;
const Beat = ({ item, onOpen }) => <button className="press beat" onClick={onOpen} aria-expanded="false"><Case item={item} />
    <span className="tx"><Name item={item} /><span className="ln"><Tier item={item} /><Played item={item} /></span><Ach item={item} /></span></button>;
// The newest finish's own place on the spine: its art already opens the page, so just its words
const Slim = ({ item, onOpen }) => <button className="press beat slim" onClick={onOpen} aria-expanded="false"><span className="tx"><Name item={item} /><span className="ln"><Tier item={item} /><Played item={item} /></span></span></button>;
const Panel = ({ item, rare, onFold }) => <div className="pan"><div className="stg-bg" aria-hidden="true"><ArtLayer item={item} flat onReady={() => {}} /></div>
    <button className="pan-x" onClick={onFold} aria-expanded="true" aria-label={`Fold ${nameOf(item)}`}><ChevronUp size={18} /></button><StageInfo item={item} rare={rare} /></div>;

// The years as a small bar chart that stays in view: lights the year on screen, a tap goes there
const Ruler = ({ years, on, go }) => {
    const first = +years.at(-1).year, by = Object.fromEntries(years.map(y => [y.year, y.items])), max = Math.max(...years.map(y => y.items.length));
    return <nav className="ruler" aria-label="Years">{Array.from({ length: +years[0].year - first + 1 }, (_, i) => String(first + i)).map(y => {
        const it = by[y] ?? [], d = it.filter(isComplete).length;
        return <button key={y} disabled={!it.length} onClick={() => go(y)} className={on === y ? 'on' : ''} aria-label={`${y}: ${it.length} finished`}>
            <span className="bars pv-y"><i className="s" style={{ height: `${(it.length - d) / max * 100}%` }} /><i className="g" style={{ height: `${d / max * 100}%` }} /></span><b>{y.slice(2)}</b></button>;
    })}</nav>;
};
// One open year: drawn once to measure the cards (names wrap, so heights differ), then each placed in date order. Beaten games
// alternate sides within a run, whatever is open, so opening one never moves its neighbours across the spine
const Sides = ({ items, side, rare, big, onBig, first }) => {
    const box = useRef(null), [pos, setPos] = useState(null);
    const slim = i => first && i === items[0], lies = i => isComplete(i) && !slim(i);
    const lefts = useMemo(() => { let n = 0; return items.map(i => (lies(i) ? (n = 0, true) : n++ % 2 === 0)); }, [items]);
    const key = items.map(i => rare(i)?.n ?? '').join();
    useLayoutEffect(() => {
        let l = 0, r = 0, last = -NODE - 8;
        const at = [...box.current.children].map((el, k) => {
            const h = el.lastElementChild.offsetHeight, open = keyOf(items[k]) === big;
            if (open || lies(items[k])) { const y = Math.max(last + NODE + 10, l, r); l = r = y + (open ? 19 : 26) + h + 18; last = y; return y; }
            const y = Math.max(last + NODE + 8, lefts[k] ? l : r);
            if (lefts[k]) l = y + h + 16; else r = y + h + 16;
            return last = y;
        });
        setPos({ at, h: Math.max(l, r, last + NODE + 22) });
    }, [items, side, big, key]);
    return <div className="sides" ref={box} style={{ height: pos?.h, visibility: pos ? undefined : 'hidden' }}>{items.map((item, k) => {
        const id = keyOf(item), top = isComplete(item), wide = lies(item), open = id === big;
        return <div key={id} data-g={id} className={`ti ${open ? 'open' : wide ? 'wide' : lefts[k] ? 'l' : 'r'} ${top ? 'top' : ''}`} style={{ top: pos?.at[k] ?? 0 }}>
            <span className="node"><b>{fmtDate(item.completedAt, { day: 'numeric' })}</b><small>{fmtDate(item.completedAt, { month: 'short' }).slice(0, 3)}</small></span>{!open && !wide && <i className="arm" />}
            <div className="body" style={{ width: open || wide ? undefined : side }}>{open ? <Panel item={item} rare={rare(item)} onFold={e => onBig(id, false, e)} />
                : slim(item) ? <Slim item={item} onOpen={e => onBig(id, true, e)} /> : top ? <Frame item={item} rare={rare(item)} onOpen={e => onBig(id, true, e)} /> : <Beat item={item} onOpen={e => onBig(id, true, e)} />}</div></div>;
    })}</div>;
};
// A closed year's covers beside its number: up to four, then +N
const Minis = ({ items }) => <>{items.slice(0, items.length > 5 ? 4 : 5).map(i => <Mini key={keyOf(i)} item={i} />)}{items.length > 5 && <em>+{items.length - 4}</em>}</>;

const Timeline = ({ years, open, setOpen, rare, ask, logged, onShare }) => {
    const [ref, W] = useWidth(), side = Math.floor(Math.min(320, (W - GUTTER) / 2));
    const [on, setOn] = useState(years[0].year), want = useRef(null), tapped = useRef(new Set());
    useEffect(() => { ask(years.filter(y => open.has(y.year)).flatMap(y => y.items)); }, [years, open]);
    // The game open as the big panel: none at first (the page opens on the newest one). An opened one glides up to sit right under the years bar; a folded one
    // stays where it is. The page jumps to its new place at once and every part in sight glides there from its old one
    const [big, setBig] = useState(null);
    const onBig = (id, to, e) => {
        const parts = () => [...document.querySelectorAll('.cp-stage, .cp-nums, .frow, .ruler, .ti, .yr, .stop, .gap, .end, .spine .yh')], top = e => e.getBoundingClientRect().top;
        const from = new Map(parts().map(e => [e, top(e)])), me = ref.current.querySelector(`[data-g="${id}"]`), at = top(me);
        setBig(to ? id : null);
        if (to) want.current = years.find(y => y.items.some(i => keyOf(i) === id)).year;   // lit even where the page ends too soon to bring it up
        requestAnimationFrame(() => {
            const bar = document.querySelector('.ruler'), under = bar ? parseFloat(getComputedStyle(bar).top) + bar.offsetHeight : 54;
            scrollBy({ top: top(me) - (to ? under + 10 : at), behavior: 'instant' });
            if (!e.detail) me.querySelector('.pan-x, .frame, .beat')?.focus({ preventScroll: true });   // from the keyboard: keep its place
            if (smooth() === 'auto') return;
            const seen = y => y > -700 && y < innerHeight + 100;
            for (const [e, now] of parts().map(e => [e, top(e)])) {
                const was = from.get(e) ?? now;
                if (Math.abs(was - now) > 1 && (seen(was) || seen(now))) e.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
            }
            setTimeout(() => dispatchEvent(new Event('scroll')), 360);   // the years bar reads positions: once more when all stand still
        });
    };
    const set = (y, to) => { tapped.current.add(y); const next = new Set(open); to ? next.add(y) : next.delete(y); setOpen(next); };
    const el = y => ref.current?.querySelector(`[data-y="${y}"]`);
    // A tapped year stays lit even when the page ends before it reaches the top; scrolling by hand lets go of it
    useEffect(() => {
        const look = () => {
            if (want.current && innerHeight + scrollY >= document.documentElement.scrollHeight - 4) return setOn(want.current);
            const past = [...(ref.current?.querySelectorAll('[data-y]') ?? [])].filter(e => e.getBoundingClientRect().top < 260);
            setOn(past.at(-1)?.dataset.y ?? years[0].year);
        };
        const free = () => { want.current = null; };
        look();
        addEventListener('scroll', look, { passive: true }); addEventListener('touchmove', free, { passive: true }); addEventListener('wheel', free, { passive: true });
        return () => { removeEventListener('scroll', look); removeEventListener('touchmove', free); removeEventListener('wheel', free); };
    }, [years, W]);
    const go = y => { want.current = y; if (!open.has(y)) set(y, true); requestAnimationFrame(() => requestAnimationFrame(() => el(y)?.scrollIntoView({ behavior: smooth(), block: 'start' }))); };
    return <>{years.length > 1 && <Ruler years={years} on={on} go={go} />}
        <div className={`spine ${W >= 700 ? 'big' : ''}`} ref={ref}>{W > 0 && years.map(({ year, items }, k) => {
            const gap = k ? +years[k - 1].year - +year - 1 : 0, top = items.filter(isComplete), rest = items.filter(i => !isComplete(i));
            return <section key={year}>
                {gap > 0 && <div className="gap">{Array.from({ length: gap }, (_, i) => <span key={i}>{+year + gap - i}</span>)}</div>}
                {!open.has(year)
                    ? <button className={`stop ${tapped.current.has(year) ? 'anim-fade' : ''}`} data-y={year} onClick={() => set(year, true)} aria-expanded="false" aria-label={`${year}: ${top.length} completed, ${rest.length} beaten. Show`}>
                        <span className="l"><Minis items={top} /></span><b>{year}</b><span className="r"><Minis items={rest} /></span></button>
                    : <div className={tapped.current.has(year) ? 'anim-fade' : ''}>
                        <div className="yr" data-y={year}><span className="g">{top.length > 0 && <><Star size={13} fill="currentColor" />{top.length} completed</>}</span>
                            <h2><button onClick={() => set(year, false)} aria-expanded="true" aria-label={`${year}. Hide`}>{year}<ChevronDown size={14} /></button></h2>
                            <span className="s">{rest.length > 0 && <><Medal size={13} />{rest.length} beaten</>}</span>
                            <button className="yr-s" onClick={() => onShare(+year)} aria-label={`Share ${year}`}><Share2 size={14} /></button></div>
                        <YearHours logged={logged} year={year} items={items} />
                        <Sides items={items} side={side} rare={rare} big={big} onBig={onBig} first={k === 0} /></div>}
            </section>;
        })}<div className="end">First finish</div></div></>;
};

// ── Loading ───────────────────────────────────────────────────────────────────

// The phone's stage: the newest finish, its achievement as a line of its own
const Opening = ({ item, rare }) => {
    const g = useGame(item), top = isComplete(item), f = factOf(item, rare), open = () => openGame({ p: item.platform, id: String(item.gameId), title: item.gameName, icon: item.iconUrl });
    if (!g) return <NoStage big size={SIZE} />;
    return <KitStage g={g} big size={SIZE} open={open} kicker={<span className={`cmp-k ${top ? 'top' : ''}`}>{top ? <Star size={13} fill="currentColor" /> : <Medal size={14} />}{top ? STATUS_LABEL[item.type] : 'Beaten'}<i>{fmtDate(item.completedAt, { day: 'numeric', month: 'long', year: 'numeric' })}</i></span>}
        facts={[item.playtime > 0 && [formatPlaytime(item.playtime), 'Played'], g.n > 0 && [top || !g.e ? g.n : <>{g.e}<i> / {g.n}</i></>, 'Achievements'], item.platform === 'xbox' && item.gamerscore > 0 && [item.gamerscore.toLocaleString('en-US'), 'Gamerscore'], item.console && [item.console, 'Console']]}
        foot={<button className="cmp-f" onClick={open}>{f ? <>{f.icon && <img src={f.icon} alt="" className="anim-fade" />}<span className="anim-fade"><small>{f.k}</small><b>{f.n}</b></span>{f.r != null && <em style={{ color: rarityColor(f.r) }}>{f.r}%</em>}</>
            : top && rare === undefined ? <><span className="shimmer h-[44px] w-[44px]" /><span><span className="shimmer block h-[12px] w-24" /><span className="shimmer block h-[15px] w-40 mt-1" /></span></> : null}</button>} />;
};
const SIZE = [470, 500];

const StageSkeleton = ({ chips }) => <div className="stg" aria-busy="true"><div className="stg-in">{chips}
    <div className="stg-m"><div className="shimmer h-[14px] w-48" /><div className="shimmer h-[84px] w-80 mt-5 mb-[22px]" /><div className="flex gap-7">{[60, 74, 90].map(w => <div key={w} className="shimmer h-[42px]" style={{ width: w }} />)}</div>
        <div className="shimmer h-[62px] w-72 mt-5" /><div className="shimmer h-[38px] w-36 mt-[18px]" /></div>
    <div className="stg-y"><div className="flex gap-3">{[...Array(6)].map((_, i) => <div key={i} className="shimmer h-[22px] w-14" />)}</div></div>
    <div className="stg-w"><div className="flex gap-[10px] overflow-hidden">{[1, 0, 0, 1, 0, 1].map((w, i) => <div key={i} className="shimmer shrink-0 h-[150px]" style={{ width: w ? 321 : 100 }} />)}</div></div>
</div></div>;
const TimelineSkeleton = () => <div aria-busy="true"><div className="shimmer h-[56px]" /><div className="spine">
    <div className="yr"><span className="g"><span className="shimmer h-[14px] w-20" /></span><h2><span className="shimmer block h-[40px] w-24" /></h2><span className="s"><span className="shimmer h-[14px] w-16" /></span></div>
    <div className="sides" style={{ height: 960 }}>{[['l', 0, 60], ['r', 46, 110], ['wide', 180, 180], ['l', 404, 110], ['r', 450, 110]].map(([c, y, h], i) => <div key={i} className={`ti ${c}`} style={{ top: y }}>
        <span className="node shimmer" /><div className="body" style={{ width: c.length < 2 ? 'calc(50% - 29px)' : undefined }}><div className="shimmer" style={{ height: h }} /></div></div>)}</div></div></div>;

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
    const [raArt,            setRaArt]            = useState(null);   // data/ra/art.json games: picked wide art
    const [steamProfile,     setSteamProfile]     = useState(null);
    const [beatenSteamGames, setBeatenSteamGames] = useState(null);
    const [xboxProfile,      setXboxProfile]      = useState(null);
    const [beatenXboxGames,  setBeatenXboxGames]  = useState(null);
    const [platform,         setPlatform]         = useState('all');
    const [showBeaten,       setShowBeaten]       = useState(true);
    const [hiddenTags,       setHiddenTags]       = useState(new Set(['Hack', 'Homebrew', 'Prototype']));
    // Open years on phones and tablets, remembered on this device (gh:cmpYears) for the running year; until one is opened or
    // closed by hand, the newest year with a finished game is open
    const [openYears,        setOpenYears]        = useState(() => {
        try {
            const v = JSON.parse(localStorage.getItem('gh:cmpYears') || 'null');
            if (v && v.y === currentYear && Array.isArray(v.open)) return new Set(v.open);
        } catch { /* default */ }
        return null;
    });
    const saveOpen = next => {
        setOpenYears(next);
        try { localStorage.setItem('gh:cmpYears', JSON.stringify({ y: currentYear, open: [...next] })); } catch { /* private mode */ }
    };
    const wide = useMedia('(min-width: 1024px)');

    useEffect(() => {
        fetch('../data/ra/profile.json')
            .then(r => r.json()).then(setRaProfile).catch(() => setRaProfile({}));
        fetch('../data/ra/art.json')
            .then(r => r.ok ? r.json() : {}).then(d => setRaArt(d?.games ?? {})).catch(() => setRaArt({}));
        fetch('../data/steam/profile.json')
            .then(r => r.json()).then(d => steamArtReady.then(() => setSteamProfile(d))).catch(() => setSteamProfile({}));
        fetch('../data/xbox/profile.json')
            .then(r => r.json()).then(setXboxProfile).catch(() => setXboxProfile({}));
        loadBeaten('xbox').then(setBeatenXboxGames);
        loadBeaten('steam').then(setBeatenSteamGames);
    }, []);
    const [logged, setLogged] = useState(null);

    const pool = useMemo(() => {
        const raTotals     = Object.fromEntries((raProfile?.gameAwardsAndProgress?.results ?? []).map(g => [g.gameId, g.maxPossible]));
        const ra           = normalizeRA(raProfile?.pageAwards?.visibleUserAwards ?? [], showBeaten, raTotals)
            .map(c => { const a = raArt?.[c.gameId]; return a ? { ...c, wideUrl: a.grid?.thumb ?? null, wideArt: a.hero?.thumb ?? a.grid?.thumb ?? null, heroArt: a.hero?.url ?? null } : c; })
            .map(c => c.platform === 'ra' ? { ...c, iconUrl: raIcon(c.iconUrl, c.gameId, raArt ?? {}) } : c);   // RA placeholder → picked icon
        const steamPerfect = normalizeSteam(steamProfile?.perfectGames ?? []);
        const steamBeaten  = showBeaten ? normalizeSteamBeaten(beatenSteamGames ?? []) : [];
        const xboxDone     = normalizeXbox(xboxProfile?.perfectGames ?? []);
        const xboxBeaten   = showBeaten ? normalizeXboxBeaten(beatenXboxGames ?? []) : [];
        let all = dedupeCompletions([...ra, ...steamPerfect, ...steamBeaten, ...xboxDone, ...xboxBeaten]);
        if (hiddenTags.size > 0)  all = all.filter(c => !c.tags?.some(t => hiddenTags.has(t)));
        all = all.filter(c => toMs(c.completedAt));   // no date: nowhere on a timeline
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

    const loading = raProfile === null || raArt === null || steamProfile === null || beatenSteamGames === null
        || xboxProfile === null || beatenXboxGames === null;
    const years = useMemo(() => groupByYear(completions), [completions]);
    const open = useMemo(() => openYears ?? new Set(years[0] ? [years[0].year] : []), [openYears, years]);

    // Rarest achievements of completed games that don't carry one (see loadRarest), asked for as they come on screen: the open years'
    // on the phone, the picked game's on desktop. undefined while loading, null when there is none
    const [rarest, setRarest] = useState({});
    const asked = useRef(new Set());
    const ask = items => {
        const todo = items.filter(i => isComplete(i) && !i.rarest && !asked.current.has(keyOf(i)));
        if (!todo.length) return;
        todo.forEach(i => asked.current.add(keyOf(i)));
        loadRarest(todo).then(r => setRarest(prev => ({ ...prev, ...Object.fromEntries(todo.map(i => [keyOf(i), r[keyOf(i)] ?? null])) })));
    };
    const rare = item => (item.rarest ?? rarest[keyOf(item)]);

    // Share cards (assets/share.js): every game the filters show, in the shape the timeline cards (share-done.js) and the Shelf
    // read; the sheet cuts it to a year. Days, months and years in the viewer's timezone, as the page groups them. The fact: the
    // rarest unlock of a completed game (when known; share.js looks up the rest for a small year), the win condition of a beaten one
    const shareShelf = useMemo(() => loading || !completions.length ? null : {
        kind: 'shelf', label: 'Finished games', plat: platform, platName: { ra: 'RetroAchievements', steam: 'Steam', xbox: 'Xbox' }[platform],
        items: completions.map(c => {
            const d = dayKey(c.completedAt), top = isComplete(c), rare = top ? c.rarest ?? rarest[keyOf(c)] : null;
            return { p: c.platform, id: String(c.gameId), top, at: toMs(c.completedAt), y: +d.slice(0, 4), mo: +d.slice(5, 7) - 1, day: +d.slice(8, 10),
                name: c.gameName, console: c.console ?? null, pt: c.playtime || 0, ym: logged?.years[d.slice(0, 4)]?.[`${c.platform}-${c.gameId}`] ?? 0,
                fact: top ? (rare ? { n: rare.n, r: rare.r } : null) : c.lastAchName ? { n: c.lastAchName, r: c.lastAchGlobalPct ?? null } : null,
                icon: c.platform === 'ra' ? c.rawIcon : c.platform === 'xbox' ? c.xIcon : c.iconUrl,
                shot: c.platform === 'ra' ? c.artUrl : null, headerUrl: c.platform === 'steam' ? c.artUrl : null, coverUrl: c.coverUrl ?? null, hero: c.platform === 'xbox' ? c.xHero : null };
        }),
        loggedFrom: logged?.from ?? null,
    }, [completions, loading, platform, rarest, logged]);
    const openShareFor = year => shareShelf && import('../assets/share.js').then(m => m.openShare({ kind: 'recap', recap: shareShelf, year }));

    // The three totals: in the header on desktop, over the chips below it
    const totals = <div className="cp-nums" title={`Dates are in your timezone (${TZ})`}>
        {[['Finished', completions.length, '#fff'], ['Completed', completions.filter(isComplete).length, '#e5b143'], ['Beaten', completions.filter(c => !isComplete(c)).length, '#b8c4ce']].map(([l, v, c]) => (
            <div key={l}>{loading ? <span className="shimmer block h-[22px] w-10" /> : <b className="anim-fade" style={{ color: c }}><Roll id={`cmp:${l}`} value={v} /></b>}<small>{l}</small></div>
        ))}
    </div>;
    // Filters: platform, then what to include; one row that scrolls sideways (styles in assets/ui.css)
    const chips = (
        <div className="frow" role="group" aria-label="Filter completions">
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
    );
    const newest = completions[0];
    useEffect(() => { if (newest && !wide) ask([newest]); }, [newest, wide]);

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

            <div className="cp notabs">
                <TitleHead t="Completions">
                    {wide && totals}
                    {shareShelf && <button className="share-btn anim-fade" aria-label="Share these games" title="Share these games" onClick={() => openShareFor(null)}><Share2 size={14} /></button>}
                </TitleHead>
                <main className="cp-content">{wide
                    ? loading ? <StageSkeleton chips={chips} /> : !newest ? <div className="stg none"><div className="stg-in">{chips}<p className="stg-none">No finished games here</p></div></div>
                        : <Stage years={years} rare={rare} ask={ask} logged={logged} onShare={openShareFor} chips={chips} />
                    : <>
                        {loading ? <NoStage big size={SIZE} /> : newest ? <Opening key={keyOf(newest)} item={newest} rare={rare(newest)} /> : <NoStage size={[300, 300]} text="No finished games here" />}
                        <div className="cp-body lib">{totals}{chips}
                            {loading ? <TimelineSkeleton /> : newest && <div key={`${platform}-${showBeaten}-${[...hiddenTags].sort().join(',')}`} className="anim-fade">
                                <Timeline years={years} open={open} setOpen={saveOpen} rare={rare} ask={ask} logged={logged} onShare={openShareFor} /></div>}
                        </div></>}
                </main>
            </div>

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
window.cmpBuild('preview', el => { const root = createRoot(el); root.render(<App />); return root; });
