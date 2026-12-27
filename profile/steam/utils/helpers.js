import { steamHero } from '../../../assets/steam-art.js';


export const formatPlaytime = (minutes) => {
    if (!minutes) return '0m';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    if (h === 0) return `${m}m`;
    return m > 0 ? `${h.toLocaleString()}h ${m}m` : `${h.toLocaleString()}h`;
};

export const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const formatTimeAgo = (dateStr) => {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    const hrs  = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (hrs < 1)    return 'Just now';
    if (hrs < 24)   return `${hrs}h ago`;
    if (days === 1) return 'Yesterday';
    if (days < 7)   return `${days}d ago`;
    if (days < 30)  return `${Math.floor(days / 7)}w ago`;
    if (days < 90)  return `${Math.floor(days / 30)}mo ago`;
    return formatDate(dateStr);
};

export const fmtDay = (dateStr) => {
    const d         = new Date(dateStr + 'T00:00:00');
    const today     = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (d.toDateString() === today.toDateString())     return 'Today';
    if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
    return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
};

export const fmtTime = (str) =>
    str ? new Date(str).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';

export const achIconUrl = (appId, hash) =>
    hash ? `https://shared.akamai.steamstatic.com/community_assets/images/apps/${appId}/${hash}` : null;

export const capsuleUrl = (appId) =>
    `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/capsule_sm_120.jpg`;

// Store banner. Newer games keep it under a hashed path only; the pipeline saves that as the
// index's `headerUrl`, registered here when the games index loads (setMovedHeaders)
const MOVED_HEADERS = new Map();
export const setMovedHeaders = (progress) => {
    for (const [id, d] of Object.entries(progress ?? {})) if (d.headerUrl) MOVED_HEADERS.set(String(id), d.headerUrl);
};
export const headerUrl = (appId) =>
    MOVED_HEADERS.get(String(appId)) ?? `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;
// <img onError> for a banner: try the hero art once, then hide
export const bannerError = (appId) => (e) => {
    const img = e.currentTarget, hero = heroUrl(appId);
    if (img.src !== hero) img.src = hero; else img.style.visibility = 'hidden';
};

export const libraryPortraitUrl = (appId) =>
    `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`;

// The five rarity tiers used everywhere (assets/sheet-extras.js TIERS, analytics/utils.js RARITY_TIERS)
export const rarityLabel = (globalPct) => {
    if (globalPct == null) return 'Common';
    if (globalPct < 5)  return 'Ultra rare';
    if (globalPct < 10) return 'Very rare';
    if (globalPct < 25) return 'Rare';
    if (globalPct < 50) return 'Uncommon';
    return 'Common';
};

export const rarityBorderColor = (globalPct) => {
    if (globalPct == null) return '#546270';
    if (globalPct < 5)  return '#e5b143'; // Ultra rare — gold
    if (globalPct < 10) return '#c8901a'; // Very rare  — dark gold
    if (globalPct < 25) return '#66c0f4'; // Rare       — blue
    if (globalPct < 50) return '#8f98a0'; // Uncommon   — grey
    return '#546270';                     // Common     — muted
};

// Store hero art (wide, no logo); not every game has one, so fall back to headerUrl
// (or the one picked in the admin; heroUrl(id, true): the original, where it stands large and sharp)
export const heroUrl = steamHero;
