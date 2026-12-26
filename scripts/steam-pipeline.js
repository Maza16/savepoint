require('dotenv').config();
const fs    = require('fs');
const path  = require('path');
const https = require('https');
const { updatePlaytimeLog, toMs, iso } = require('./lib/playtime');
const { writeUnlockHistory } = require('./lib/history');

// Game and achievement icons. The old hosts (steamcdn-a.akamaihd.net, media.steampowered.com)
// 404 for newer icons; this one serves old and new hashes alike.
const COMMUNITY_IMG = 'https://shared.akamai.steamstatic.com/community_assets/images/apps';
const OLD_COMMUNITY_IMG = [
    'https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps',
    'https://media.steampowered.com/steamcommunity/public/images/apps',
];

// Extract just the filename from a Steam CDN achievement icon URL.
// Full URL: ${COMMUNITY_IMG}/{appId}/{hash}.jpg
// Stored as: {hash}.jpg  — saves ~72 chars per URL, ~1.4MB across all achievements in games.json.
const achIconHash = url => (url ? url.split('/').pop() : null);

// =========================================================
// Logging Helpers
// =========================================================

const log = {
    section: (title) => console.log(`\n${'─'.repeat(60)}\n  ${title}\n${'─'.repeat(60)}`),
    step:    (msg)   => process.stdout.write(`  ${msg}`),
    ok:      (msg)   => console.log(`  ✓  ${msg}`),
    skip:    (msg)   => console.log(`  →  ${msg}`),
    fail:    (msg)   => console.error(`  ✗  ${msg}`),
    info:    (msg)   => console.log(`     ${msg}`),
    done:    (msg)   => console.log(` ✓  (${msg})`),
    err:     (msg)   => console.log(` ✗  (${msg})`),
};

// =========================================================
// Phase 1: Authentication
// =========================================================

log.section('Steam ETL Pipeline');
log.step(`Process started at:  ${new Date().toISOString()}`);
console.log(' ✓');

log.section('Phase 1 — Authentication');

const STEAM_API_KEY = process.env.STEAM_API_KEY;
const STEAM_ID      = process.env.STEAM_USER_ID;

if (!STEAM_API_KEY || !STEAM_ID) {
    log.fail('Steam credentials missing. Set STEAM_API_KEY and STEAM_USER_ID in .env');
    process.exit(1);
}

// ── CLI Flags ──────────────────────────────────────────────
// --refresh-games          : re-fetch all owned/played games (full refresh)
// --refresh-unlocked-games : re-fetch only cached games with unlocked > 0
// (default)                : incremental — recently played only
// --debug                  : print raw API responses to stdout
const REFRESH_GAMES          = process.argv.includes('--refresh-games');
const REFRESH_UNLOCKED_GAMES = process.argv.includes('--refresh-unlocked-games');
const DEBUG                  = process.argv.includes('--debug');

const modeLabel = REFRESH_GAMES
    ? 'Full refresh         (--refresh-games)'
    : REFRESH_UNLOCKED_GAMES
    ? 'Unlocked refresh     (--refresh-unlocked-games)'
    : 'Incremental          (recently played only)';

log.ok(`Steam API key loaded`);
log.ok(`Steam ID             : ${STEAM_ID}`);
log.ok(`Game details mode    : ${modeLabel}`);
log.ok(`Debug mode           : ${DEBUG ? 'enabled  (--debug)' : 'disabled'}`);

// =========================================================
// HTTP Helper
// =========================================================

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Transient failures (throttling, 5xx, dropped connections, HTML error pages)
// are retried and, if they persist, surface as TransientError so callers keep
// cached data instead of recording a wrong result.
class TransientError extends Error {}

const RETRY_DELAYS_MS = [2000, 5000, 15000];

const steamGetOnce = (endpoint) => new Promise((resolve, reject) => {
    https.get(endpoint, (res) => {
        let data = '';
        res.on('data', chunk => { data += chunk; });
        res.on('end', () => {
            const status = res.statusCode;
            if (status === 429 || status >= 500) {
                reject(new TransientError(`HTTP ${status}`));
                return;
            }
            let parsed;
            try {
                parsed = JSON.parse(data);
            } catch (e) {
                // Steam serves HTML error pages when throttling
                reject(new TransientError(`HTTP ${status}, non-JSON body`));
                return;
            }
            if (DEBUG) {
                const sanitized = endpoint.replace(STEAM_API_KEY, '***');
                console.log(`\n  [DEBUG] GET ${sanitized}  (HTTP ${status})`);
                console.log(JSON.stringify(parsed, null, 2));
            }
            // 4xx with a JSON body is a real answer (e.g. "Requested app has no stats")
            resolve(parsed);
        });
    }).on('error', e => reject(new TransientError(e.message)));
});

const steamGet = async (endpoint) => {
    for (let attempt = 0; ; attempt++) {
        try {
            return await steamGetOnce(endpoint);
        } catch (e) {
            if (!(e instanceof TransientError) || attempt >= RETRY_DELAYS_MS.length) throw e;
            await sleep(RETRY_DELAYS_MS[attempt]);
        }
    }
};

const API = 'https://api.steampowered.com';
const STORE_API = 'https://store.steampowered.com';

const url = {
    playerSummary:      () => `${API}/ISteamUser/GetPlayerSummaries/v0002/?key=${STEAM_API_KEY}&steamids=${STEAM_ID}`,
    ownedGames:         () => `${API}/IPlayerService/GetOwnedGames/v0001/?key=${STEAM_API_KEY}&steamid=${STEAM_ID}&include_appinfo=true&include_played_free_games=true`,
    recentlyPlayed:     (count = 10) => `${API}/IPlayerService/GetRecentlyPlayedGames/v0001/?key=${STEAM_API_KEY}&steamid=${STEAM_ID}&count=${count}`,
    playerAchievements: (appId) => `${API}/ISteamUserStats/GetPlayerAchievements/v0001/?key=${STEAM_API_KEY}&steamid=${STEAM_ID}&appid=${appId}`,
    gameSchema:         (appId) => `${API}/ISteamUserStats/GetSchemaForGame/v2/?key=${STEAM_API_KEY}&appid=${appId}`,
    globalAchPct:       (appId) => `${API}/ISteamUserStats/GetGlobalAchievementPercentagesForApp/v2/?gameid=${appId}`,
    appDetails:         (appId) => `${STORE_API}/api/appdetails?appids=${appId}&filters=basic,genres,categories`,
};

// =========================================================
// Phase 2: Profile & Game Data Extraction
// =========================================================

async function executeProfileExtraction() {
    log.section(`Phase 2 — Profile Extraction  [ ${STEAM_ID} ]`);

    const payload = {
        metadata:        { extractionTimestamp: new Date().toISOString() },
        profile:         null,
        stats:           null,
        recentlyPlayed:  [],
    };

    // ── Player summary ──────────────────────────────────────
    log.step('Fetching player summary...');
    const summaryRes = await steamGet(url.playerSummary());
    const player = summaryRes.response?.players?.[0];
    if (!player) throw new Error('Player not found — check STEAM_ID');

    payload.profile = {
        steamId:      player.steamid,
        displayName:  player.personaname,
        avatar:       player.avatarfull,
        profileUrl:   player.profileurl,
        status:       player.personastate,   // 0=Offline 1=Online 2=Busy 3=Away 4=Snooze 5=LookingToTrade 6=LookingToPlay
        lastOnline:   player.lastlogoff ? new Date(player.lastlogoff * 1000).toISOString() : null,
        countryCode:  player.loccountrycode ?? null,
    };
    log.done(player.personaname);
    await sleep(1000);

    // ── Owned games ─────────────────────────────────────────
    log.step('Fetching owned games...');
    const ownedRes = await steamGet(url.ownedGames());
    const owned = ownedRes.response?.games ?? [];
    const totalPlaytimeMin = owned.reduce((acc, g) => acc + (g.playtime_forever || 0), 0);
    const gamesWithPlaytime = owned.filter(g => g.playtime_forever > 0).length;

    payload.stats = {
        totalGames:       ownedRes.response?.game_count ?? owned.length,
        totalPlaytimeMin: totalPlaytimeMin,
        totalPlaytimeHrs: Math.round(totalPlaytimeMin / 60),
        gamesWithPlaytime,
    };
    log.done(`${payload.stats.totalGames} games  /  ${payload.stats.totalPlaytimeHrs}h total`);

    // Build last-played lookup from owned games (rtime_last_played is a Unix timestamp)
    const lastPlayedMap = {};
    owned.forEach(g => {
        if (g.rtime_last_played) {
            lastPlayedMap[g.appid] = new Date(g.rtime_last_played * 1000).toISOString();
        }
    });
    await sleep(1000);

    // ── Recently played ─────────────────────────────────────
    log.step('Fetching recently played games...');
    const recentRes = await steamGet(url.recentlyPlayed(15));
    const recent = recentRes.response?.games ?? [];

    const ownedNames = new Map(owned.map(g => [g.appid, g.name]));
    payload.recentlyPlayed = recent
        .map(g => ({
            appId:             g.appid,
            name:              ownedNames.get(g.appid) || g.name,   // current store name (see enrichedProgress)
            playtime2Weeks:    g.playtime_2weeks   ?? 0,
            playtimeForever:   g.playtime_forever  ?? 0,
            iconUrl:           g.img_icon_url
                ? `${COMMUNITY_IMG}/${g.appid}/${g.img_icon_url}.jpg`
                : null,
            storeUrl:          `https://store.steampowered.com/app/${g.appid}`,
            lastPlayedTs:      lastPlayedMap[g.appid] ?? null,
        }))
        // Sort by last-played descending — API returns by playtime_2weeks which is wrong
        .sort((a, b) => (b.lastPlayedTs || '').localeCompare(a.lastPlayedTs || ''));
    log.done(`${payload.recentlyPlayed.length} games`);
    await sleep(1000);

    // Steam Family: games played from someone else's library are in recently played but never
    // in owned games, and Steam gives them no last-played time. Shaped like owned entries so the
    // activity check and the playtime log can count them. An empty owned list (private profile,
    // API hiccup) would make every recent game look borrowed, so none are then.
    const ownedIds = new Set(owned.map(g => g.appid));
    const borrowed = owned.length === 0 ? [] : recent
        .filter(g => !ownedIds.has(g.appid))
        .map(g => ({ appid: g.appid, name: g.name, playtime_forever: g.playtime_forever ?? 0, img_icon_url: g.img_icon_url, borrowed: true }));
    if (borrowed.length) log.ok(`${borrowed.length} recent game(s) from a family library: ${borrowed.map(g => g.name).join(', ')}`);

    return { payload, owned, borrowed };
}

// =========================================================
// Phase 2a: Achievement Details per Game
// =========================================================

async function executeGameExtraction(recentlyPlayed, owned) {
    const OUTPUT_DIR        = path.join(__dirname, '..', 'data', 'steam');
    const gamesDir          = path.join(OUTPUT_DIR, 'games');
    const sentinelCachePath = path.join(gamesDir, 'sentinel.json');

    // Load achievement cache (frontend data — only games with achievements)
    let cachedProgress = {};
    if (fs.existsSync(gamesDir)) {
        // New format: read individual game files
        try {
            const files = fs.readdirSync(gamesDir).filter(f => f !== 'index.json' && f !== 'sentinel.json' && f.endsWith('.json'));
            for (const file of files) {
                try {
                    const appId = path.basename(file, '.json');
                    const data = JSON.parse(fs.readFileSync(path.join(gamesDir, file), 'utf8'));
                    cachedProgress[appId] = data;
                } catch (e) {
                    log.fail(`Could not read games/${file}: ${e.message}`);
                }
            }
            if (Object.keys(cachedProgress).length > 0) {
                log.ok(`Loaded ${Object.keys(cachedProgress).length} cached game(s) from games/ dir`);
            }
        } catch (e) {
            log.fail(`Could not read games directory: ${e.message}`);
        }
    } else {
        // Migration fallback: read old games.json if it exists
        const oldGamesJsonPath = path.join(OUTPUT_DIR, 'games.json');
        if (fs.existsSync(oldGamesJsonPath)) {
            try {
                const existing = JSON.parse(fs.readFileSync(oldGamesJsonPath, 'utf8'));
                cachedProgress = existing.achievementProgress || {};
                log.ok(`Migrated ${Object.keys(cachedProgress).length} cached game(s) from legacy games.json`);
            } catch (e) {
                log.fail(`Could not read legacy games.json: ${e.message}`);
            }
        }
    }

    // Load sentinel cache (pipeline-only — no-achievement games, never sent to frontend)
    let sentinelCache = {};
    if (fs.existsSync(sentinelCachePath)) {
        try {
            sentinelCache = JSON.parse(fs.readFileSync(sentinelCachePath, 'utf8'));
        } catch (e) {
            log.fail(`Could not read games/sentinel.json: ${e.message}`);
        }
    }

    // Build the list of games to process and starting state of achievementProgress
    const achievementProgress = {};
    let gamesToFetch;

    if (REFRESH_GAMES) {
        // Full refresh formula:
        //   (owned games with playtime > 0) + (recently played) - (cached no-achievement games)
        // No-achievement sentinels are preserved as-is — those games won't gain achievements.
        const noAchIds = new Set(Object.keys(sentinelCache).map(Number));

        const ownedPlayed = (owned || [])
            .filter(g => g.playtime_forever > 0 && !noAchIds.has(g.appid))
            .map(g => ({ appId: g.appid, name: g.name }));

        const recentIds = new Set(recentlyPlayed.map(g => g.appId));
        gamesToFetch = [
            ...recentlyPlayed.filter(g => !noAchIds.has(g.appId)),
            ...ownedPlayed.filter(g => !recentIds.has(g.appId)),
        ];

        // Seed from cache so a game whose fetch fails keeps its previous data
        Object.assign(achievementProgress, cachedProgress);

        const extraCount = gamesToFetch.length - recentlyPlayed.filter(g => !noAchIds.has(g.appId)).length;
        log.section(`Phase 2a — Achievement Details  [ full refresh: ${gamesToFetch.length} games ]`);
        log.ok(`Re-fetching ${gamesToFetch.length} games (recently played + ${extraCount} owned/played)`);
        log.ok(`Skipping ${noAchIds.size} no-achievement games (sentinel cache)`);
    } else if (REFRESH_UNLOCKED_GAMES) {
        // Unlocked refresh: seed from cache, re-fetch only games with unlocked > 0
        Object.assign(achievementProgress, cachedProgress);

        const unlockedCached = Object.entries(cachedProgress)
            .filter(([, d]) => d.hasAchievements && d.unlocked > 0)
            .map(([appId, d]) => ({ appId: Number(appId), name: d.gameName ?? `App ${appId}` }));

        const recentIds = new Set(recentlyPlayed.map(g => g.appId));
        gamesToFetch = [
            ...recentlyPlayed,
            ...unlockedCached.filter(g => !recentIds.has(g.appId)),
        ];

        const extraCount = gamesToFetch.length - recentlyPlayed.length;
        log.section(`Phase 2a — Achievement Details  [ unlocked refresh: ${gamesToFetch.length} games ]`);
        log.ok(`Re-fetching ${gamesToFetch.length} games (${recentlyPlayed.length} recent + ${extraCount} cached with unlocks)`);
    } else {
        // Incremental: seed from cache, only fetch recently played (always up-to-date)
        Object.assign(achievementProgress, cachedProgress);
        gamesToFetch = recentlyPlayed;
        if (Object.keys(cachedProgress).length > 0) {
            log.section(`Phase 2a — Achievement Details  [ ${recentlyPlayed.length} recently played ]`);
            log.ok(`Loaded ${Object.keys(cachedProgress).length} cached game(s) from games/ dir`);
        } else {
            log.section(`Phase 2a — Achievement Details  [ ${recentlyPlayed.length} recently played ]`);
            log.skip('No existing games/ dir found — starting fresh');
        }
    }

    let idx = 0;
    let failedCount = 0;
    for (const game of gamesToFetch) {
        idx++;
        const appId = game.appId;

        process.stdout.write(`  [${idx}/${gamesToFetch.length}] [${appId}] ${game.name}...`);
        try {
            // Sequential, not parallel: bursts of three calls per game trigger throttling
            const achRes = await steamGet(url.playerAchievements(appId));
            const noStats = achRes.playerstats?.success === false
                && /no stats/i.test(achRes.playerstats?.error ?? '');
            if (!noStats && achRes.playerstats?.success === false) {
                // e.g. "Profile is not public" — not an answer about this game
                throw new TransientError(achRes.playerstats?.error ?? 'playerstats.success = false');
            }
            const schemaRes = noStats ? {} : await steamGet(url.gameSchema(appId));
            const schemaAchs  = schemaRes.game?.availableGameStats?.achievements ?? [];
            const globalRes = (noStats || schemaAchs.length === 0) ? {} : await steamGet(url.globalAchPct(appId));

            const playerAchs  = achRes.playerstats?.achievements ?? [];
            const schemaMap   = Object.fromEntries(schemaAchs.map(a => [a.name, a]));
            const globalAchs  = globalRes.achievementpercentages?.achievements ?? [];
            const globalPctMap = Object.fromEntries(globalAchs.map(a => [a.name, a.percent]));
            const unlocked    = playerAchs.filter(a => a.achieved === 1).length;

            if (noStats || schemaAchs.length === 0) {
                // Steam says this game has no achievements — pipeline-only sentinel
                sentinelCache[appId] = { gameName: game.name };
                console.log(` →  (no achievements)`);
            } else if (unlocked === 0) {
                // Has achievements but none unlocked — cache so card can show locked list,
                // but keep unlocked:0 so --refresh-games still re-checks it (not a sentinel)
                achievementProgress[appId] = {
                    hasAchievements: true,
                    total:    schemaAchs.length,
                    unlocked: 0,
                    gameName: achRes.playerstats?.gameName ?? game.name,
                    achievements: playerAchs.map(a => {
                        const schema = schemaMap[a.apiname] ?? {};
                        return {
                            apiName:     a.apiname,
                            unlocked:    false,
                            unlockedAt:  null,
                            displayName: schema.displayName ?? a.apiname,
                            description: schema.description ?? '',
                            iconUrl:     achIconHash(schema.icon)     ?? null,
                            iconGrayUrl: achIconHash(schema.icongray) ?? null,
                            hidden:      schema.hidden === 1,
                            globalPct:   globalPctMap[a.apiname] != null
                                ? Math.round(globalPctMap[a.apiname] * 10) / 10
                                : null,
                        };
                    }),
                };
                console.log(` →  (none unlocked — locked list cached)`);
            } else {
                achievementProgress[appId] = {
                    hasAchievements: true,
                    total:    schemaAchs.length,
                    unlocked,
                    gameName: achRes.playerstats?.gameName ?? game.name,
                    achievements: playerAchs.map(a => {
                        const schema = schemaMap[a.apiname] ?? {};
                        return {
                            apiName:     a.apiname,
                            unlocked:    a.achieved === 1,
                            unlockedAt:  a.achieved === 1 && a.unlocktime
                                ? new Date(a.unlocktime * 1000).toISOString()
                                : null,
                            displayName: schema.displayName ?? a.apiname,
                            description: schema.description ?? '',
                            iconUrl:     achIconHash(schema.icon)     ?? null,
                            iconGrayUrl: achIconHash(schema.icongray) ?? null,
                            hidden:      schema.hidden === 1,
                            globalPct:   globalPctMap[a.apiname] != null
                                ? Math.round(globalPctMap[a.apiname] * 10) / 10
                                : null,
                        };
                    }),
                };
                console.log(` ✓  (${unlocked}/${schemaAchs.length} unlocked)`);
            }
            if (!noStats && schemaAchs.length > 0) delete sentinelCache[appId];
        } catch (e) {
            // Transient or unexpected failure: keep any cached data, record nothing new
            failedCount++;
            console.log(` ✗  (${e.message}${achievementProgress[appId] ? ' — kept cached data' : ''})`);
        }
        await sleep(1500);
    }

    if (failedCount > 0) log.fail(`${failedCount} game(s) failed after retries — cached data kept`);

    // Store banners: midnight / full runs check every game, regular runs only the ones just fetched
    await resolveHeaders(achievementProgress, cachedProgress,
        REFRESH_GAMES || REFRESH_UNLOCKED_GAMES ? null : gamesToFetch.map(g => String(g.appId)));

    return { achievementProgress, sentinelCache };
}

// Newer Steam games keep their store banner only under a hashed path (store_item_assets/…/<hash>/header.jpg),
// so the fixed /steam/apps/<id>/header.jpg the site builds is a 404 for them. For those, save the real
// address from the store API as `headerUrl` (index + game file); the site uses it when present.
// ids: the games to check (null = all). Everything else keeps what the cache had.
//
// Some games answer there with a plain grey picture instead of a 404 (Battlefield 6: 1.4 KB, cover, banner and capsule
// alike; the smallest real one of 822 games is 5.6 KB on 2026-12-26). A picture that small counts as missing.
const BLANK_BYTES = 3000;
const artMissing = r => r.status === 404 || (r.ok && Number(r.headers.get('content-length')) > 0 && Number(r.headers.get('content-length')) < BLANK_BYTES);
async function resolveHeaders(progress, cached, ids) {
    for (const [appId, g] of Object.entries(progress)) {
        if (!('headerUrl' in g) && cached[appId]?.headerUrl) g.headerUrl = cached[appId].headerUrl;
    }
    const check = (ids ?? Object.keys(progress)).filter(id => progress[id]);
    let found = 0, i = 0;
    const worker = async () => {
        while (i < check.length) {
            const appId = check[i++], g = progress[appId];
            try {
                const r = await fetch(`https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`, { method: 'HEAD' });
                if (!artMissing(r)) { if (r.ok) delete g.headerUrl; continue; }   // neither: CDN trouble, keep what we had
                const d = await fetch(`https://store.steampowered.com/api/appdetails?appids=${appId}&filters=basic&l=english&cc=us`).then(x => x.json());   // without a language Steam picks one, and the banner comes translated
                const header = d?.[appId]?.data?.header_image;
                if (header) { g.headerUrl = header.replace(/\?t=\d+$/, ''); found++; }
            } catch { /* network: keep what we had */ }
        }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    if (check.length) log.ok(`Store banners: checked ${check.length}, ${found} moved to a new address`);
    await resolveLibraryArt(progress, cached, check);
}

// The library art and the larger banner moved the same way: the store's GetItems lists the real files, saved on the
// game (index + game file) when the fixed address is a 404 or a blank picture:
//   coverUrl    portrait cover. Games without one list `portrait.png` instead: Steam's stand-in, the banner on a
//               blurred copy of itself, not a cover (95 of 101 on 2026-12-07). Those get no coverUrl, so the cards
//               skip their cover designs
//   heroUrl     key art (5 of 720 games on 2026-12-26, Drunken Goddess Reflux among them)
//   capsuleUrl  616 × 353 banner (7 of 720)
//   logoUrl     the logo (7 of 720). The store doesn't list it, Steam's app catalogue does, read through steamcmd.net
//               (a public service, not Valve's): asked only for games with other moved art, and when it doesn't
//               answer the cards write the name out
const LIBRARY_ART = [
    { field: 'coverUrl',   file: 'library_600x900.jpg',  keys: ['library_capsule_2x', 'library_capsule'] },
    { field: 'heroUrl',    file: 'library_hero.jpg',     keys: ['library_hero'] },
    { field: 'capsuleUrl', file: 'capsule_616x353.jpg',  keys: ['main_capsule'] },
    { field: 'logoUrl',    file: 'logo.png',             keys: null },
];
async function resolveLibraryArt(progress, cached, check) {
    for (const [appId, g] of Object.entries(progress))
        for (const { field } of LIBRARY_ART) if (!(field in g) && cached[appId]?.[field]) g[field] = cached[appId][field];
    const jobs = check.flatMap(appId => LIBRARY_ART.map(art => ({ appId, ...art }))), missing = {};
    let i = 0;
    const worker = async () => {
        while (i < jobs.length) {
            const { appId, field, file } = jobs[i++];
            try {
                const r = await fetch(`https://cdn.akamai.steamstatic.com/steam/apps/${appId}/${file}`, { method: 'HEAD' });
                if (artMissing(r)) (missing[appId] ??= []).push(field);
                else if (r.ok) delete progress[appId][field];   // other errors: CDN trouble, keep what we had
            } catch { /* network: keep what we had */ }
        }
    };
    await Promise.all(Array.from({ length: 12 }, worker));
    const ids = Object.keys(missing), found = { coverUrl: 0, heroUrl: 0, capsuleUrl: 0, logoUrl: 0 };
    for (let k = 0; k < ids.length; k += 50) {
        const q = { ids: ids.slice(k, k + 50).map(appid => ({ appid: Number(appid) })), context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } };
        try {
            const d = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(q))}`).then(x => x.json());
            for (const it of d?.response?.store_items ?? []) {
                const a = it.assets, g = progress[String(it.appid)];
                if (!g) continue;
                for (const { field, keys } of LIBRARY_ART) {
                    if (!keys || !missing[String(it.appid)]?.includes(field)) continue;
                    const file = keys.map(x => a?.[x]).find(Boolean);
                    // Only a hashed path is a moved file: a bare name is the fixed address that just failed
                    if (!file?.includes('/') || !a.asset_url_format || /(^|\/)portrait\.png$/.test(file)) { delete g[field]; continue; }
                    g[field] = 'https://shared.akamai.steamstatic.com/store_item_assets/' + a.asset_url_format.replace('${FILENAME}', file).replace(/\?.*$/, '');
                    found[field]++;
                }
            }
        } catch { /* store API trouble: keep what we had */ }
    }
    for (const appId of ids) {
        const g = progress[appId];
        if (!missing[appId].includes('logoUrl') || !(g.headerUrl || g.coverUrl || g.heroUrl || g.capsuleUrl)) continue;
        try {
            const d = await fetch(`https://api.steamcmd.net/v1/info/${appId}`, { signal: AbortSignal.timeout(20000) }).then(x => x.json());
            const common = d?.data?.[appId]?.common, logo = common?.library_assets_full?.library_logo;
            if (!common) continue;   // no answer: keep what we had
            const file = logo?.image2x?.english ?? logo?.image?.english;
            if (!file?.includes('/')) { delete g.logoUrl; continue; }
            g.logoUrl = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/${file}`;
            found.logoUrl++;
        } catch { /* catalogue trouble: keep what we had */ }
    }
    if (check.length) log.ok(`Library art: checked ${check.length}, moved: ${found.coverUrl} covers, ${found.heroUrl} key art, ${found.capsuleUrl} banners, ${found.logoUrl} logos`);
}

// =========================================================
// Phase 3: Local JSON Serialization
// =========================================================

function serializeLocally(payload, achievementProgress, sentinelCache, owned) {
    log.section('Phase 3 — Local Serialization');

    const OUTPUT_DIR = path.join(__dirname, '..', 'data', 'steam');
    const ACH_DIR    = path.join(OUTPUT_DIR, 'achievements');
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
        log.ok(`Created output directory: ${OUTPUT_DIR}`);
    }
    if (!fs.existsSync(ACH_DIR)) {
        fs.mkdirSync(ACH_DIR, { recursive: true });
        log.ok(`Created achievements directory: ${ACH_DIR}`);
    }
    const GAMES_DIR = path.join(OUTPUT_DIR, 'games');
    if (!fs.existsSync(GAMES_DIR)) {
        fs.mkdirSync(GAMES_DIR, { recursive: true });
        log.ok(`Created games directory: ${GAMES_DIR}`);
    }

    // Files are only rewritten when their content changes (ignoring metadata)
    const write = (filename, data, dir = OUTPUT_DIR) => {
        const filePath = path.join(dir, filename);
        const json     = JSON.stringify(data, null, 4);
        const sizeKb   = (Buffer.byteLength(json, 'utf8') / 1024).toFixed(1);
        if (sameIgnoringMetadata(filePath, data)) return;
        fs.writeFileSync(filePath, json, 'utf8');
        log.ok(`${filename.padEnd(24)} ${sizeKb} KB  →  ${filePath}`);
    };

    // Derive aggregate achievement stats
    const achEntries         = Object.values(achievementProgress).filter(g => g.hasAchievements && g.unlocked > 0);
    const totalAchievements  = achEntries.reduce((acc, g) => acc + (g.total   ?? 0), 0);
    const unlockedAchievements = achEntries.reduce((acc, g) => acc + (g.unlocked ?? 0), 0);

    // Compile recent achievements across all cached games — 1 year window, sorted newest first
    const oneYearAgo = new Date(payload.metadata.extractionTimestamp);
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const recentAchievements = [];
    // The store's current name, as in enrichedProgress below: the cached game keeps the schema's name,
    // which is the old one for a renamed game (the chunks still said "PUKEY GODDESS SHOT TRICK")
    const currentNames = new Map((owned || []).filter(g => g.name).map(g => [g.appid, g.name]));
    for (const [appId, game] of Object.entries(achievementProgress)) {
        if (!game.hasAchievements || !game.achievements) continue;
        for (const ach of game.achievements) {
            if (!ach.unlocked || !ach.unlockedAt) continue;
            if (new Date(ach.unlockedAt) < oneYearAgo) continue;
            recentAchievements.push({
                appId:       Number(appId),
                gameName:    currentNames.get(Number(appId)) ?? game.gameName,
                apiName:     ach.apiName,
                displayName: ach.displayName,
                description: ach.description,
                iconUrl:     ach.iconUrl
                    ? `${COMMUNITY_IMG}/${appId}/${ach.iconUrl}`
                    : null,
                unlockedAt:  ach.unlockedAt,
                globalPct:   ach.globalPct ?? null,
            });
        }
    }
    recentAchievements.sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt));

    // Build playtime/last-played/icon map from owned games (already fetched in Phase 2),
    // plus family library games (their last-played time comes from the playtime log)
    const ownedMap = {};
    (owned || []).forEach(g => {
        ownedMap[g.appid] = {
            name:            g.name || null,
            playtimeForever: g.playtime_forever ?? 0,
            lastPlayedTs:    g.rtime_last_played
                ? new Date(g.rtime_last_played * 1000).toISOString()
                : null,
            iconUrl: g.img_icon_url
                ? `${COMMUNITY_IMG}/${g.appid}/${g.img_icon_url}.jpg`
                : null,
        };
    });

    // Enrich achievementProgress entries with playtime + icon data, and the owned-games name: a renamed
    // game keeps its old name in the achievement schema and recently played (Drunken Goddess Reflux
    // was still "PUKEY GODDESS SHOT TRICK" there), while owned games has the store's current one
    const enrichedProgress = {};
    for (const [appId, data] of Object.entries(achievementProgress)) {
        const om = ownedMap[Number(appId)];
        enrichedProgress[appId] = om
            ? { appId: Number(appId), ...data, gameName: om.name ?? data.gameName, playtimeForever: om.playtimeForever, lastPlayedTs: om.lastPlayedTs, iconUrl: om.iconUrl }
            : { appId: Number(appId), ...data };
    }

    // Pre-compute perfect games (100% completion) sorted by completion date desc
    const perfectGames = Object.entries(enrichedProgress)
        .filter(([, d]) => d.hasAchievements && d.total > 0 && d.unlocked >= d.total)
        .map(([appId, d]) => {
            const unlockedAchs = d.achievements
                ? d.achievements.filter(a => a.unlocked && a.unlockedAt)
                : [];
            const lastAch = unlockedAchs.length
                ? unlockedAchs.reduce((max, a) => a.unlockedAt > max.unlockedAt ? a : max)
                : null;
            return {
                appId:              Number(appId),
                gameName:           d.gameName,
                total:              d.total,
                playtimeForever:    d.playtimeForever ?? 0,
                completedAt:        lastAch?.unlockedAt ?? null,
                lastAchName:        lastAch?.displayName ?? null,
                lastAchIconUrl:     lastAch?.iconUrl
                    ? `${COMMUNITY_IMG}/${appId}/${lastAch.iconUrl}`
                    : null,
                lastAchGlobalPct:   lastAch?.globalPct ?? null,
                iconUrl:            d.iconUrl ?? null,
                ...(d.headerUrl ? { headerUrl: d.headerUrl } : {}),
                ...(d.coverUrl ? { coverUrl: d.coverUrl } : {}),
            };
        })
        .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));

    // profile.json — everything needed to render the hub card + overview
    const totalPlaytimeMin = payload.stats.totalPlaytimeMin ?? 0;
    const gamesWithPlaytime = payload.stats.gamesWithPlaytime ?? 0;
    write('profile.json', {
        metadata:       payload.metadata,
        profile:        payload.profile,
        stats: {
            ...payload.stats,
            totalAchievements,
            unlockedAchievements,
            gamesWithAchievements: achEntries.length,
            perfectCount: perfectGames.length,
            // Pre-computed so JS doesn't calculate on every load
            completionPct:   totalAchievements > 0
                ? Math.floor((unlockedAchievements / totalAchievements) * 100)
                : 0,
            avgPlaytimeMin:  gamesWithPlaytime > 0
                ? Math.floor(totalPlaytimeMin / gamesWithPlaytime)
                : 0,
        },
        // Augment recentlyPlayed with achievement counts from cache
        recentlyPlayed: payload.recentlyPlayed.map(g => {
            const ach = achievementProgress[g.appId];
            return {
                ...g,
                achUnlocked: ach?.unlocked ?? null,
                achTotal:    ach?.total    ?? null,
                ...(ach?.headerUrl ? { headerUrl: ach.headerUrl } : {}),
            };
        }),
        // Pre-computed shortcuts
        mostRecentGame:    payload.recentlyPlayed[0] ?? null,
        mostRecentUnlock:  recentAchievements[0] ?? null,
        perfectGames,
    });

    // achievements/N.json — 1 year of unlocks split into 4 quarterly chunks
    // Chunk 1 = most recent (0–91 days), Chunk 4 = oldest (273–364 days)
    // Boundaries are anchored at the next UTC midnight (not the run time), so they
    // move once a day instead of shifting unlocks between files on every run
    const CHUNK_MS = 91 * 24 * 60 * 60 * 1000;
    const anchor = new Date(payload.metadata.extractionTimestamp);
    anchor.setUTCHours(24, 0, 0, 0);
    for (let i = 0; i < 4; i++) {
        const toMs   = anchor.getTime() - (i * CHUNK_MS);
        const fromMs = anchor.getTime() - ((i + 1) * CHUNK_MS);
        const chunk  = recentAchievements.filter(a => {
            const t = new Date(a.unlockedAt).getTime();
            return t > fromMs && t <= toMs;
        });
        write(`${i + 1}.json`, { recentAchievements: chunk }, ACH_DIR);
    }

    // games/index.json — index without achievements[], for fast initial load
    const gamesIndex = {};
    for (const [appId, data] of Object.entries(enrichedProgress)) {
        const { achievements, ...rest } = data;
        const unlockedAchs = (achievements || []).filter(a => a.unlocked && a.unlockedAt)
            .sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt));
        const lockedAchs = (achievements || []).filter(a => !a.unlocked);
        const preview = [...unlockedAchs, ...lockedAchs].slice(0, 6).map(a => ({
            apiName:     a.apiName,
            displayName: a.displayName,
            unlocked:    a.unlocked,
            unlockedAt:  a.unlockedAt,
            iconUrl:     a.iconUrl,
            iconGrayUrl: a.iconGrayUrl,
            globalPct:   a.globalPct,
        }));
        const lastUnlock = unlockedAchs[0] ?? null;
        gamesIndex[appId] = {
            ...rest,
            lastUnlockedAt: lastUnlock?.unlockedAt ?? null,
            lastUnlockName: lastUnlock?.displayName ?? null,
            preview,
        };
    }
    write('index.json', { achievementProgress: gamesIndex }, GAMES_DIR);

    // games/{appId}.json — full data per game including achievements[]
    for (const [appId, data] of Object.entries(enrichedProgress)) {
        const unlockedAchs = (data.achievements || []).filter(a => a.unlocked && a.unlockedAt)
            .sort((a, b) => new Date(b.unlockedAt) - new Date(a.unlockedAt));
        const lockedAchs = (data.achievements || []).filter(a => !a.unlocked);
        const preview = [...unlockedAchs, ...lockedAchs].slice(0, 6).map(a => ({
            apiName:     a.apiName,
            displayName: a.displayName,
            unlocked:    a.unlocked,
            unlockedAt:  a.unlockedAt,
            iconUrl:     a.iconUrl,
            iconGrayUrl: a.iconGrayUrl,
            globalPct:   a.globalPct,
        }));
        const lastUnlock = unlockedAchs[0] ?? null;
        write(`${appId}.json`, {
            ...data,
            lastUnlockedAt: lastUnlock?.unlockedAt ?? null,
            lastUnlockName: lastUnlock?.displayName ?? null,
            preview,
        }, GAMES_DIR);
    }

    // games/sentinel.json — pipeline-only, never loaded by frontend
    write('sentinel.json', sentinelCache, GAMES_DIR);
}

// =========================================================
// Activity detection (regular runs)
// =========================================================

const readJsonFile = (filePath) => {
    try { return JSON.parse(fs.readFileSync(filePath, 'utf8')); } catch { return null; }
};

const sameIgnoringMetadata = (filePath, data) => {
    const prev = readJsonFile(filePath);
    if (!prev) return false;
    const { metadata: _a, ...a } = prev;
    const { metadata: _b, ...b } = data;
    return JSON.stringify(a) === JSON.stringify(b);
};

// Returns a short reason if you played or unlocked anything since the last written
// files, otherwise null. Playtime is checked against the playtime log baseline,
// unlocks against games/index.json.
function detectActivity(owned, borrowed, achievementProgress) {
    const dir   = path.join(__dirname, '..', 'data', 'steam');
    const state = readJsonFile(path.join(dir, 'playtime', 'state.json'));
    const index = readJsonFile(path.join(dir, 'games', 'index.json'))?.achievementProgress;
    if (!state || !index) return 'no previous data';

    for (const g of owned) {
        const total      = g.playtime_forever ?? 0;
        const lastPlayed = g.rtime_last_played ? g.rtime_last_played * 1000 : null;
        const prev       = state.games?.[g.appid];
        if (!prev) {
            // Same rule as the playtime log: an unknown game is new play only if played since the baseline
            if (total > 0 && lastPlayed != null && lastPlayed > state.asOf) return `new game ${g.name}`;
            continue;
        }
        if (prev.total !== total || prev.lastPlayed !== lastPlayed) return `played ${g.name}`;
    }
    // Family library games: no last-played time, so a new game or a grown total is the only sign
    for (const g of borrowed) {
        const prev = state.games?.[g.appid];
        if (!prev ? g.playtime_forever > 0 : prev.total !== g.playtime_forever) return `played ${g.name} (family library)`;
    }

    for (const [appId, game] of Object.entries(achievementProgress)) {
        if ((index[appId]?.unlocked ?? 0) !== (game.unlocked ?? 0)) return `unlock in ${game.gameName ?? appId}`;
    }
    return null;
}

// Rewrites icon addresses on the old hosts in the saved data (game files, recent unlocks,
// playtime year files), which only change when a run touches them. Idempotent: once
// nothing on disk uses an old host, it writes nothing.
function moveOldIconHosts() {
    const dir = path.join(__dirname, '..', 'data', 'steam');
    const walk = d => (fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : [])
        .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.json') ? [path.join(d, e.name)] : []);
    let moved = 0;
    for (const file of walk(dir)) {
        const text = fs.readFileSync(file, 'utf8');
        let next = text;
        for (const old of OLD_COMMUNITY_IMG) next = next.split(old).join(COMMUNITY_IMG);
        if (next === text) continue;
        if (!DEBUG) fs.writeFileSync(file, next, 'utf8');
        moved++;
    }
    if (moved) log.ok(`Icon addresses moved to the new host in ${moved} file(s)${DEBUG ? '  (dry run)' : ''}`);
}

// =========================================================
// Phase 3a: Playtime Log
// =========================================================

// Turns lifetime playtime from GetOwnedGames into sessions (scripts/lib/playtime.js).
// Family library games come from recently played instead, with no last-played time.
// Returns the new playtime state (null when skipped).
function logPlaytime(owned, borrowed) {
    log.section('Phase 3a — Playtime Log');
    // An empty list (private profile, API hiccup) would read as every game going to zero
    if (owned.length === 0) {
        log.skip('No owned games returned, playtime log skipped');
        return null;
    }
    const snapshot = owned.map(g => ({
        id:         g.appid,
        total:      g.playtime_forever ?? 0,
        lastPlayed: g.rtime_last_played ? g.rtime_last_played * 1000 : null,
        name:       g.name,
        icon:       g.img_icon_url
            ? `${COMMUNITY_IMG}/${g.appid}/${g.img_icon_url}.jpg`
            : null,
    }));
    for (const g of borrowed) {
        snapshot.push({
            id:           g.appid,
            total:        g.playtime_forever ?? 0,
            lastPlayed:   null,
            noLastPlayed: true,
            name:         g.name,
            icon:         g.img_icon_url ? `${COMMUNITY_IMG}/${g.appid}/${g.img_icon_url}.jpg` : null,
        });
    }
    return updatePlaytimeLog(path.join(__dirname, '..', 'data', 'steam', 'playtime'), snapshot, {
        unitsPerMinute: 1,
        asOf:           Date.now(),
        dryRun:         DEBUG,
        log:            log.ok,
    }).state;
}

// =========================================================
// Phase 3b: Unlock History
// =========================================================

// All-time unlocks per calendar year for the Analytics page (scripts/lib/history.js)
// Rarity = Steam's global unlock percentage
function logHistory(achievementProgress) {
    log.section('Phase 3b — Unlock History');
    const unlocks = [];
    for (const [appId, game] of Object.entries(achievementProgress)) {
        for (const ach of game.achievements || []) {
            if (!ach.unlocked || !ach.unlockedAt) continue;
            unlocks.push({ t: iso(toMs(ach.unlockedAt)), g: Number(appId), a: ach.apiName, n: ach.displayName, r: ach.globalPct });
        }
    }
    const { written, years } = writeUnlockHistory(path.join(__dirname, '..', 'data', 'steam', 'history'), unlocks, { asOf: new Date().toISOString(), dryRun: DEBUG, keepRarity: !(REFRESH_GAMES || REFRESH_UNLOCKED_GAMES) });
    log.ok(`${unlocks.length} unlocks in ${years.length} year file(s), ${written} written${DEBUG ? '  (dry run)' : ''}`);
}

// =========================================================
// Phase 4: ETL Orchestration
// =========================================================

// unplayed.json: owned games never started (no playtime), the pool the Backlog is picked from (admin, the
// Steam profile's Backlog tab); the games index only holds played games. Written on every run, even one with
// no activity, so a new purchase shows on the next deploy, but only when it changes. `icon` is the icon hash
// (COMMUNITY_IMG/<appId>/<icon>.jpg); `stats` = Steam shows stats for the game (nearly always achievements).
// An empty owned list (private profile, API hiccup) writes nothing.
function writeUnplayed(owned) {
    if (!owned.length || DEBUG) return;
    const file = path.join(__dirname, '..', 'data', 'steam', 'unplayed.json');
    const games = owned.filter(g => !g.playtime_forever)
        .map(g => ({ appId: g.appid, name: (g.name ?? `App ${g.appid}`).trim(),
            ...(g.img_icon_url ? { icon: g.img_icon_url } : {}),
            ...(g.has_community_visible_stats ? { stats: true } : {}) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    const data = { metadata: { extractionTimestamp: new Date().toISOString() }, owned: owned.length, games };
    if (sameIgnoringMetadata(file, data)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(data, null, 1), 'utf8');
    log.ok(`unplayed.json            ${games.length} of ${owned.length} owned games never played`);
}

async function runPipeline() {
    try {
        moveOldIconHosts();
        const { payload, owned, borrowed } = await executeProfileExtraction();
        writeUnplayed(owned);
        const { achievementProgress, sentinelCache } = await executeGameExtraction(payload.recentlyPlayed, owned);

        // Regular runs only write when you did something; everything else
        // (rarity, presence, 2-week playtime) refreshes in the daily midnight run
        if (!REFRESH_GAMES && !REFRESH_UNLOCKED_GAMES) {
            const activity = detectActivity(owned, borrowed, achievementProgress);
            if (!activity) {
                log.section('No activity since the last run');
                log.skip('No new unlocks or playtime, nothing written');
                console.log();
                process.exit(0);
            }
            log.ok(`Activity: ${activity}`);
        }

        // The playtime log runs first: a family library game's last logged session end is the
        // closest thing to a last-played time it has (approximate, to the run)
        const playtimeState = logPlaytime(owned, borrowed);
        const library = [...owned, ...borrowed.map(g => {
            const end = playtimeState?.games?.[g.appid]?.lastEnd;
            return end ? { ...g, rtime_last_played: Math.floor(end / 1000) } : g;
        })];
        for (const g of payload.recentlyPlayed) {
            const b = library.find(x => x.borrowed && x.appid === g.appId);
            if (b?.rtime_last_played) g.lastPlayedTs = new Date(b.rtime_last_played * 1000).toISOString();
        }
        payload.recentlyPlayed.sort((a, b) => (b.lastPlayedTs || '').localeCompare(a.lastPlayedTs || ''));
        serializeLocally(payload, achievementProgress, sentinelCache, library);
        logHistory(achievementProgress);

        log.section('Pipeline Complete');
        log.ok(`Extraction timestamp  : ${payload.metadata.extractionTimestamp}`);
        log.ok(`Display name          : ${payload.profile.displayName}`);
        log.ok(`Total games           : ${payload.stats.totalGames}`);
        log.ok(`Total playtime        : ${payload.stats.totalPlaytimeHrs}h`);
        log.ok(`Recently played       : ${payload.recentlyPlayed.length} games`);
        log.ok(`Games with achievements: ${Object.values(achievementProgress).filter(g => g.hasAchievements).length}`);
        console.log();
        process.exit(0);
    } catch (error) {
        log.fail(`Pipeline aborted: ${error.message}`);
        process.exit(1);
    }
}

runPipeline();
