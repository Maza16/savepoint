// The preview build's navigation → data/hub/nav.json: the game played last on each platform (the console menu's
// rows: title, when, art) and how many shared series there are (no Series link in the top bar without any).
// Every page has the bar, so this is a small file of its own instead of three profile.json files.
//   node scripts/build-nav.js [siteRoot]     (default: the repo; deploy.yml passes _site)
// Runs in deploy.yml after build-series.js and in `npm run data:pull`. Hidden games are left out here: Analytics
// doesn't load assets/hidden.js, and the bar is on that page too.
const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
const read = (rel, fallback = null) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; } };

const RA_MEDIA = 'https://media.retroachievements.org';
const STEAM_CDN = 'https://cdn.akamai.steamstatic.com/steam/apps';
const ms = s => !s ? 0 : Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z') || 0;
const hidden = new Set(read('data/hub/hidden-games.json', {}).games ?? []);

// The newest of a platform's games that isn't hidden
const latest = (p, list) => list.filter(g => g.id && g.at && !hidden.has(`${p}:${g.id}`)).sort((a, b) => b.at - a.at)[0];
const PLACEHOLDER = ['/Images/000001.png', '/Images/000002.png'];
const media = u => u && !PLACEHOLDER.includes(u) ? RA_MEDIA + u : null;

function ra() {
    const g = latest('ra', (read('data/ra/profile.json', {}).recentlyPlayedGames ?? []).map(x => ({ ...x, id: x.gameId, at: ms(x.lastPlayed) })));
    if (!g) return null;
    const pick = (read('data/ra/art.json', {}).games ?? {})[g.id] ?? {};
    const title = g.title.replace(/~[^~]+~\s*/g, '').replace(/\s*\[Subset - .+?\]\s*$/, '').trim() || g.title;
    // A picked hero carries the row; else the game's icon on its blurred screenshot, as on the share cards
    if (pick.hero) return { id: g.id, title, at: g.at, art: [pick.hero.thumb ?? pick.hero.url], focus: pick.hero.focus };
    return { id: g.id, title, at: g.at, art: [media(g.imageIngame) ?? media(g.imageTitle)].filter(Boolean), icon: media(g.imageIcon) ?? pick.icon?.thumb };
}

function steam() {
    const index = read('data/steam/games/index.json', {}).achievementProgress ?? {}, d = read('data/steam/profile.json', {});
    const g = latest('steam', [...(d.recentlyPlayed ?? []), ...(d.mostRecentGame ? [d.mostRecentGame] : []), ...Object.values(index)]
        .map(x => ({ id: x.appId, title: x.name ?? x.gameName, headerUrl: x.headerUrl, at: ms(x.lastPlayedTs ?? x.lastPlayed) })));
    if (!g) return null;
    const own = read(`data/steam/games/${g.id}.json`) ?? index[g.id] ?? {}, pick = read('data/steam/art.json', {}).games?.[g.id]?.hero;   // picked in the admin
    return { id: g.id, title: g.title, at: g.at, ...(pick ? { focus: pick.focus } : {}), art: [pick?.thumb ?? own.heroUrl ?? `${STEAM_CDN}/${g.id}/library_hero.jpg`, own.headerUrl ?? g.headerUrl ?? `${STEAM_CDN}/${g.id}/header.jpg`] };
}

function xbox() {
    const d = read('data/xbox/profile.json', {});
    const g = latest('xbox', [...(d.recentlyPlayed ?? []), ...(d.mostRecentGame ? [d.mostRecentGame] : [])].map(x => ({ ...x, id: x.titleId, at: ms(x.lastPlayedTs) })));
    return g ? { id: g.id, title: g.name, at: g.at, art: [g.heroUrl, g.iconUrl].filter(Boolean).map(u => u + (u.includes('?') ? '&' : '?') + 'w=800') } : null;
}

// What the refresh (assets/pull-refresh.js) compares: when the data last changed, how many unlocks and minutes played there are,
// and the game of the newest of each, so it can say what came in ("+2 unlocks · Tetris")
function now() {
    const clean = t => (t ?? '').replace(/~[^~]+~\s*/g, '').replace(/\s*\[Subset - .+?\]\s*$/, '').trim();
    const nameOf = (p, id) => { const d = read(`data/${p}/games/index.json`, {}), g = (d.games ?? d.achievementProgress ?? {})[id] ?? {}; return clean(g.title ?? g.name ?? g.gameName); };
    let at = 0, un = 0, min = 0, u = null, s = null;
    for (const p of ['ra', 'steam', 'xbox']) {
        at = Math.max(at, Date.parse(read(`data/${p}/profile.json`, {}).metadata?.extractionTimestamp) || 0);
        for (const y of Object.keys(read(`data/${p}/history/index.json`, {}).years ?? {})) for (const x of read(`data/${p}/history/${y}.json`, {}).unlocks ?? []) {
            if (hidden.has(`${p}:${x.g}`)) continue;
            un++; if (!u || x.t > u.t) u = { t: x.t, p, id: x.g };
        }
        if (p !== 'xbox') for (let y = 2026; y <= new Date().getFullYear() + 1; y++) { const f = read(`data/${p}/playtime/${y}.json`, {}); for (const x of f.sessions ?? []) {
            if (hidden.has(`${p}:${x.gameId}`)) continue;
            min += x.minutes; if (!s || x.end > s.t) s = { t: x.end, title: clean(f.games?.[x.gameId]?.name) };
        } }
    }
    return { at, un, min: Math.round(min), ug: u ? nameOf(u.p, u.id) : '', pg: s?.title ?? '' };
}

const out = { now: now(), series: (read('data/hub/series-games.json', {}).series ?? []).length, last: { ra: ra(), steam: steam(), xbox: xbox() } };
fs.mkdirSync(path.join(ROOT, 'data/hub'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'data/hub/nav.json'), JSON.stringify(out) + '\n');
console.log(`nav: ${out.series} series, last played ${Object.entries(out.last).filter(([, g]) => g).map(([p, g]) => `${p} ${g.id}`).join(', ') || 'nothing'} → data/hub/nav.json`);
