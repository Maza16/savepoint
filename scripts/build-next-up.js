// Next up: sets close to done → data/hub/next-up.json, for the hub's Next up card. The games indexes hold the
// counts, but the Steam index is 1.8 MB (~325 KB compressed) and the Xbox one 300 KB: too much for a phone to
// pick two or three games, so the pick is made here, from the same files, at every deploy.
//   node scripts/build-next-up.js [siteRoot]     (default: the repo; deploy.yml passes _site)
// Runs in deploy.yml after build-beaten.js (every data run and every push deploys, so the counts are as fresh as
// the data) and in `npm run data:pull`.
// Rule: 60%+ of the set unlocked but not all of it (Xbox: not all gamerscore either), and active in the last 183
// days: an unlock, or 30+ minutes of play in all (RA and Steam; Xbox has no play time, idle games' play doesn't
// count), so a game played for hours without an unlock stays and one only opened doesn't come back. Any platform;
// farms (the Steam rule + data/hub/farm-games.json, as in Analytics) and hidden games left out. Newest unlock or
// session first (`last`). The page applies the 183 days again against its own clock and shows the first 3.
// Also `chase`: the games finished this year (owner's timezone), counted like Memory Card (completed + beaten, a
// game both beaten and completed in the year once, farms and hidden games left out), for the record line under it;
// Memory Card's years.json only lists the running year from October.
const fs   = require('fs');
const path = require('path');
const { beatenBy } = require('./lib/win-conditions');

const ROOT = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(__dirname, '..'));
const read = (rel, fallback = null) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; } };

const RA_MEDIA = 'https://media.retroachievements.org';
const STEAM_ICONS = 'https://shared.akamai.steamstatic.com/community_assets/images/apps';
const MIN_SHARE = 0.6, WINDOW_DAYS = 183, MIN_PLAY_MINUTES = 30;
const FARM_PER_HOUR = 15, FARM_MIN_UNLOCKS = 10;   // same rule as analytics/utils.js

const config = read('data/hub/config.json', {});
const TZ = (tz => { try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return 'UTC'; } })(config.timezone || 'UTC');
const yearOf = t => +new Intl.DateTimeFormat('en', { timeZone: TZ, year: 'numeric' }).format(new Date(t));
const ms = s => !s ? 0 : Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s.replace(' ', 'T') + 'Z') || 0;
const iso = t => new Date(t).toISOString();

const raIndex = read('data/ra/games/index.json', {}).games ?? {};
const raArt = read('data/ra/art.json', {}).games ?? {};
const steamIndex = read('data/steam/games/index.json', {}).achievementProgress ?? {};
const xboxIndex = read('data/xbox/games/index.json', {}).achievementProgress ?? {};

const marks = read('data/hub/farm-games.json', {});
const notFarm = new Set(marks.notFarms ?? []);
const farms = new Set([
    ...Object.entries(steamIndex)
        .filter(([, g]) => g.unlocked >= FARM_MIN_UNLOCKS && g.playtimeForever != null && g.unlocked / Math.max((g.playtimeForever ?? 0) / 60, 0.1) > FARM_PER_HOUR)
        .map(([id]) => `steam:${id}`).filter(k => !notFarm.has(k)),
    ...(marks.farms ?? []),
]);
const hidden = new Set(read('data/hub/hidden-games.json', {}).games ?? []);
const left = k => farms.has(k) || hidden.has(k);

// ── Next up ──
const now = Date.now(), since = now - WINDOW_DAYS * 86400000;
const idle = new Set(read('data/hub/idle-games.json', {}).games ?? []);
const play = new Map();   // "p:id" → { minutes, end } of the sessions in the window
for (const p of ['ra', 'steam']) {
    for (let y = new Date(since).getUTCFullYear(); y <= new Date(now).getUTCFullYear(); y++) {
        for (const s of read(`data/${p}/playtime/${y}.json`, {}).sessions ?? []) {
            const k = `${p}:${s.gameId}`, end = ms(s.end);
            if (end < since || idle.has(k)) continue;
            const g = play.get(k) ?? { minutes: 0, end: 0 };
            play.set(k, { minutes: g.minutes + s.minutes, end: Math.max(g.end, end) });
        }
    }
}
const games = [];
const add = (p, id, title, icon, e, n, lastUnlock) => {
    const k = `${p}:${id}`, unlock = ms(lastUnlock), played = play.get(k);
    if (!(n > 0) || e >= n || e / n < MIN_SHARE || left(k)) return;
    if (unlock < since && !(played?.minutes >= MIN_PLAY_MINUTES)) return;
    const t = Math.max(unlock, played?.end ?? 0);
    games.push({ p, id: String(id), title, icon, e, n, last: iso(t) });
};
for (const g of Object.values(raIndex)) {
    const s = g.summary ?? {};
    // RA's placeholder icon → the square picked in the admin (assets/ra-icon.js)
    const icon = (!g.imageIcon || g.imageIcon === '/Images/000001.png') && raArt[g.id]?.icon ? raArt[g.id].icon.thumb : g.imageIcon ? RA_MEDIA + g.imageIcon : null;
    add('ra', g.id, g.title, icon, s.earned ?? g.numAwardedToUser ?? 0, s.count ?? g.numAchievements ?? 0, s.lastUnlock?.date);
}
for (const g of Object.values(steamIndex)) {
    add('steam', g.appId, g.gameName, g.iconUrl ? (/^https?:/.test(g.iconUrl) ? g.iconUrl : `${STEAM_ICONS}/${g.appId}/${g.iconUrl}`) : null,
        g.unlocked ?? 0, g.total ?? 0, g.lastUnlockedAt);
}
for (const g of Object.values(xboxIndex)) {
    if (g.totalGamerscore > 0 && g.gamerscore >= g.totalGamerscore) continue;   // completed (360 lists only unlocked ones)
    add('xbox', g.titleId, g.gameName, g.iconUrl ?? null, g.unlocked ?? 0, g.total ?? 0, g.lastUnlockedAt);
}
games.sort((a, b) => Date.parse(b.last) - Date.parse(a.last));

// ── Finished this year, like Memory Card (scripts/build-recap.js) ──
const year = yearOf(now);
const done = [];
for (const a of read('data/ra/profile.json', {}).pageAwards?.visibleUserAwards ?? []) {
    if (a.awardType === 'Mastery/Completion') done.push({ key: `ra:${a.awardData}`, tier: 'completed', t: ms(a.awardedAt) });
    else if (a.awardType === 'Game Beaten') done.push({ key: `ra:${a.awardData}`, tier: 'beaten', t: ms(a.awardedAt) });
}
for (const g of read('data/steam/profile.json', {}).perfectGames ?? []) done.push({ key: `steam:${g.appId}`, tier: 'completed', t: ms(g.completedAt) });
for (const g of read('data/xbox/profile.json', {}).perfectGames ?? []) done.push({ key: `xbox:${g.titleId}`, tier: 'completed', t: ms(g.completedAt) });
for (const p of ['steam', 'xbox']) {
    for (const [id, rule] of Object.entries(read(`data/${p}/win-conditions.json`, {}) ?? {})) {
        const pick = beatenBy(rule, read(`data/${p}/games/${id}.json`)?.achievements);
        if (pick?.unlockedAt) done.push({ key: `${p}:${id}`, tier: 'beaten', t: ms(pick.unlockedAt) });
    }
}
const thisYear = done.filter(c => c.t && yearOf(c.t) === year && !left(c.key));
const finished = thisYear.filter(c => c.tier === 'completed' || !thisYear.some(o => o.key === c.key && o.tier === 'completed')).length;

const file = path.join(ROOT, 'data/hub/next-up.json');
fs.mkdirSync(path.dirname(file), { recursive: true });
const json = JSON.stringify({ metadata: { builtAt: iso(now), timezone: TZ }, games, chase: { year, finished } });
fs.writeFileSync(file, json + '\n');
console.log(`next up: ${games.length} sets ${MIN_SHARE * 100}%+ done and active in ${WINDOW_DAYS} days, ${finished} finished in ${year} (${(json.length / 1024).toFixed(1)} KB) → data/hub/next-up.json`);
