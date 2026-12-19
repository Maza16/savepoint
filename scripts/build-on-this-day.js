// On this day: the unlocks of earlier years on the calendar days around now (yesterday to 30 days ahead)
// → data/hub/on-this-day.json, for the hub's On this day section. The unlock history (data/{ra,steam,xbox}/history/) is ~390 KB and the badges are in the
// per-game files, far too much for a phone; this keeps the few rows the hub shows per day.
//   node scripts/build-on-this-day.js [siteRoot]     (default: the repo; deploy.yml passes _site)
// Runs in deploy.yml after build-beaten.js (every data run and every push deploys) and in `npm run data:pull`.
// Days are the owner's (config.json `timezone`, UTC when missing), like Memory Card: the file is keyed "MM-DD"
// in that zone, and the hub looks up the viewer's local date in it.
// Each day lists up to 3 earlier years, most unlocks that day first (ties: newer first), each with its top game
// (most unlocks that day), that game's count, up to 10 badges (newest first), the newest unlock's name and how
// many other games had unlocks that day. Hidden games (data/hub/hidden-games.json) are left out; farms stay
// (this is history, not a score).
// Badges are stored short and built into addresses on the page: RA the badge name, Steam the icon hash (under the
// game's community assets), Xbox the full address (the page sizes it with xboxImg).
const fs   = require('fs');
const path = require('path');

const ROOT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
const read = (rel, fallback = null) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; } };

const RA_MEDIA = 'https://media.retroachievements.org';
const STEAM_ICONS = 'https://shared.akamai.steamstatic.com/community_assets/images/apps';
const YEARS_SHOWN = 3, BADGES = 10, AHEAD = 30;

const config = read('data/hub/config.json', {});
const TZ = (tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return 'UTC'; } })(config.timezone || 'UTC');
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const localDay = t => dayFmt.format(new Date(t));   // YYYY-MM-DD in the owner's zone
const ms = s => !s ? 0 : Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z');

const hidden = new Set(read('data/hub/hidden-games.json', {}).games ?? []);

// Game names and icons from the indexes (RA's placeholder icon → the square picked in the admin, as assets/ra-icon.js)
const raIndex = read('data/ra/games/index.json', {}).games ?? {};
const raArt = read('data/ra/art.json', {}).games ?? {};
const steamIndex = read('data/steam/games/index.json', {}).achievementProgress ?? {};
const xboxIndex = read('data/xbox/games/index.json', {}).achievementProgress ?? {};
const gameInfo = (p, id) => {
    if (p === 'ra') {
        const g = raIndex[id]; if (!g) return null;
        const icon = (!g.imageIcon || g.imageIcon === '/Images/000001.png') && raArt[id]?.icon ? raArt[id].icon.thumb : g.imageIcon ? RA_MEDIA + g.imageIcon : null;
        return { t: g.title, i: icon };
    }
    if (p === 'steam') {
        const g = steamIndex[id]; if (!g) return null;
        return { t: g.gameName, i: g.iconUrl ? (/^https?:/.test(g.iconUrl) ? g.iconUrl : `${STEAM_ICONS}/${id}/${g.iconUrl}`) : null };
    }
    const g = xboxIndex[id]; if (!g) return null;
    return { t: g.gameName, i: g.iconUrl ?? null };
};

// A badge per unlock, from the game's own file (read once per game)
const files = {};
const badgeOf = (p, id, a) => {
    const f = files[`${p}:${id}`] ??= read(`data/${p}/games/${id}.json`);
    if (!f) return null;
    if (p === 'ra') return Object.values(f.achievements ?? {}).find(x => String(x.id) === String(a))?.badgeName ?? null;
    const x = (f.achievements ?? []).find(x => String(x.apiName) === String(a));
    if (!x?.iconUrl) return null;
    // Steam: the hash under the game's community assets (an older full address is cut back to it)
    return p === 'steam' ? x.iconUrl.replace(`${STEAM_ICONS}/${id}/`, '') : x.iconUrl;
};

// Every unlock with its owner-local day, grouped by "MM-DD" → year → game
const days = {};
let total = 0;
for (const p of ['ra', 'steam', 'xbox']) {
    for (const y of Object.keys(read(`data/${p}/history/index.json`, {}).years ?? {})) {
        for (const u of read(`data/${p}/history/${y}.json`, {}).unlocks ?? []) {
            const id = String(u.g);
            if (hidden.has(`${p}:${id}`)) continue;
            const t = ms(u.t); if (!t) continue;
            const d = localDay(t), md = d.slice(5), yr = +d.slice(0, 4);
            ((days[md] ??= {})[yr] ??= {})[`${p}:${id}`] ??= [];
            days[md][yr][`${p}:${id}`].push({ t, a: u.a, n: u.n });
            total++;
        }
    }
}

// Only the days around now: yesterday (the viewer's local day can be a day off the owner's) to 30 days ahead.
// Every day of the year is ~310 KB (~100 KB compressed) for the three rows a phone shows; the site deploys after
// every data run with activity and every push, so a month ahead never runs out. Each date keeps only earlier years
const now = Date.now();
const [ty, tm, td] = localDay(now).split('-').map(Number);
const out = {};
for (let k = -1; k <= AHEAD; k++) {
    const date = new Date(Date.UTC(ty, tm - 1, td + k)).toISOString().slice(0, 10), md = date.slice(5), before = +date.slice(0, 4);
    if (!days[md] || out[md]) continue;
    const years = Object.entries(days[md]).filter(([y]) => +y < before).map(([y, games]) => {
        const list = Object.entries(games).map(([key, us]) => ({ key, us }))
            .sort((a, b) => b.us.length - a.us.length || Math.max(...b.us.map(u => u.t)) - Math.max(...a.us.map(u => u.t)));
        return { y: +y, top: list[0], others: list.length - 1, n: list[0].us.length };
    }).sort((a, b) => b.n - a.n || b.y - a.y).slice(0, YEARS_SHOWN);
    const rows = [];
    for (const { y, top, others, n } of years) {
        const [p, ...rest] = top.key.split(':'), id = rest.join(':');
        const info = gameInfo(p, id) ?? {};
        const us = top.us.sort((a, b) => b.t - a.t);
        rows.push({ y, p, id, t: info.t ?? null, i: info.i ?? null, n, ...(others ? { g: others } : {}), l: us[0].n,
            b: us.slice(0, BADGES).map(u => badgeOf(p, id, u.a)) });
    }
    if (rows.length) out[md] = rows;
}

const file = path.join(ROOT, 'data/hub/on-this-day.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
const json = JSON.stringify({ metadata: { builtAt: new Date().toISOString(), timezone: TZ, from: Object.keys(out)[0] ?? null }, days: out });
fs.writeFileSync(file, json + '\n');
console.log(`on this day: ${Object.keys(out).length} of the next ${AHEAD + 2} days have earlier unlocks (of ${total.toLocaleString('en')} unlocks, ${TZ}), ${(json.length / 1024).toFixed(1)} KB → data/hub/on-this-day.json`);
