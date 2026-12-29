// Hidden games (data/hub/hidden-games.json, { games: ["steam:123456", …] }, edited in the admin's Lists).
// A hidden game is left out of every page: lists, feeds, timelines, heatmaps, counts and totals. Unlike farms and
// idle games, which only Analytics, Playing and Memory Card leave out of their numbers.
//
// How: a classic script loaded first in each page's <head> wraps window.fetch, and every data/**.json response
// read with .json() comes back without the hidden games (stripped by file shape below), so no page has to know.
// Not loaded on Analytics (it filters itself and keeps its "Show hidden" option), the admin, or Memory Card
// (build-recap.js filters at build time). A game's own file (games/{id}.json) is left as it is (the totals
// below read it), but the games indexes drop the game, so a profile's ?game= link to it opens nothing.
// Totals in profile.json are lowered by the hidden games' own numbers; RA rank and true points can't be
// recomputed and stay as RA reports them.
(() => {
    if (window.__spHidden) return;
    const ROOT = new URL('../', document.currentScript.src).href;
    const rawFetch = window.fetch.bind(window);
    const rawJson = Response.prototype.json;
    const readJson = url => rawFetch(url).then(r => (r.ok ? rawJson.call(r) : null)).catch(() => null);

    let setP = null;
    const hiddenSet = () => setP ??= readJson(ROOT + 'data/hub/hidden-games.json').then(d => new Set(d?.games ?? []));
    window.__spHidden = hiddenSet;

    const ids = (set, p) => [...set].filter(k => k.startsWith(p + ':')).map(k => k.slice(p.length + 1));
    const gameFile = (p, id) => readJson(`${ROOT}data/${p}/games/${id}.json`);
    const sub = (o, k, n) => { if (o && typeof o[k] === 'number') o[k] = Math.max(0, o[k] - n); };

    // ── profile.json: lists filtered, latest game / unlock moved to the next one, totals lowered ──
    const raProfile = async (d, set, has) => {
        const hid = ids(set, 'ra');
        const keep = g => !has('ra', g.gameId);
        d.recentlyPlayedGames = (d.recentlyPlayedGames ?? []).filter(keep);
        if (d.userSummary?.recentlyPlayed) d.userSummary.recentlyPlayed = d.userSummary.recentlyPlayed.filter(keep);
        if (d.userSummary?.recentAchievements && !Array.isArray(d.userSummary.recentAchievements)) {
            for (const id of hid) delete d.userSummary.recentAchievements[id];
        }
        const gap = d.gameAwardsAndProgress;
        if (gap?.results) { const n = gap.results.length; gap.results = gap.results.filter(keep); sub(gap, 'total', n - gap.results.length); sub(gap, 'count', n - gap.results.length); }
        const pa = d.pageAwards;
        if (pa?.visibleUserAwards) {
            pa.visibleUserAwards = pa.visibleUserAwards.filter(a => {
                const game = a.awardType === 'Game Beaten' || a.awardType === 'Mastery/Completion';
                if (!game || !has('ra', a.awardData)) return true;
                sub(pa, 'totalAwardsCount', 1);
                if (a.awardType === 'Mastery/Completion') sub(pa, a.awardDataExtra === 1 ? 'masteryAwardsCount' : 'completionAwardsCount', 1);
                else sub(pa, a.awardDataExtra === 1 ? 'beatenHardcoreAwardsCount' : 'beatenSoftcoreAwardsCount', 1);
                return false;
            });
        }
        if (d.mostRecentGame && has('ra', d.mostRecentGame.gameId)) d.mostRecentGame = d.recentlyPlayedGames[0] ?? null;
        if (d.mostRecentAchievement && has('ra', d.mostRecentAchievement.gameId)) {
            d.mostRecentAchievement = (await window.fetch(ROOT + 'data/ra/achievements/1.json').then(r => r.json()).catch(() => null))?.recentAchievements?.[0] ?? null;
        }
        // Points earned in the hidden games (from the index summary)
        if (hid.length) {
            const idx = (await readJson(ROOT + 'data/ra/games/index.json'))?.games ?? {};
            let hc = 0, sc = 0;
            for (const id of hid) {
                const s = idx[id]?.summary; if (!s) continue;
                (idx[id].numAwardedToUserHardcore > 0 ? (hc += s.pointsEarned ?? 0) : (sc += s.pointsEarned ?? 0));
            }
            for (const o of [d.coreProfile, d.userSummary]) { sub(o, 'totalPoints', hc); sub(o, 'totalSoftcorePoints', sc); }
            sub(d.points, 'points', hc); sub(d.points, 'softcorePoints', sc);
        }
        return d;
    };

    const steamProfile = async (d, set, has) => {
        const keep = g => !has('steam', g.appId);
        d.recentlyPlayed = (d.recentlyPlayed ?? []).filter(keep);
        d.perfectGames = (d.perfectGames ?? []).filter(keep);
        if (d.mostRecentGame && !keep(d.mostRecentGame)) d.mostRecentGame = d.recentlyPlayed[0] ?? null;
        if (d.mostRecentUnlock && !keep(d.mostRecentUnlock)) {
            d.mostRecentUnlock = (await window.fetch(ROOT + 'data/steam/achievements/1.json').then(r => r.json()).catch(() => null))?.recentAchievements?.[0] ?? null;
        }
        const s = d.stats;
        if (s) {
            for (const g of await Promise.all(ids(set, 'steam').map(id => gameFile('steam', id)))) {
                if (!g) continue;
                const pt = g.playtimeForever ?? 0;
                sub(s, 'totalGames', 1); sub(s, 'totalPlaytimeMin', pt); if (pt > 0) sub(s, 'gamesWithPlaytime', 1);
                if (g.hasAchievements && g.unlocked > 0) { sub(s, 'gamesWithAchievements', 1); sub(s, 'totalAchievements', g.total ?? 0); sub(s, 'unlockedAchievements', g.unlocked); }
            }
            s.perfectCount = d.perfectGames.length;
            s.totalPlaytimeHrs = Math.round((s.totalPlaytimeMin ?? 0) / 60);
            s.completionPct = s.totalAchievements > 0 ? Math.floor(s.unlockedAchievements / s.totalAchievements * 100) : 0;
            s.avgPlaytimeMin = s.gamesWithPlaytime > 0 ? Math.floor(s.totalPlaytimeMin / s.gamesWithPlaytime) : 0;
        }
        return d;
    };

    const xboxProfile = async (d, set, has) => {
        const keep = g => !has('xbox', g.titleId);
        d.recentlyPlayed = (d.recentlyPlayed ?? []).filter(keep);
        d.perfectGames = (d.perfectGames ?? []).filter(keep);
        if (d.mostRecentGame && !keep(d.mostRecentGame)) d.mostRecentGame = d.recentlyPlayed[0] ?? null;
        if (d.mostRecentUnlock && !keep(d.mostRecentUnlock)) {
            d.mostRecentUnlock = (await window.fetch(ROOT + 'data/xbox/achievements/1.json').then(r => r.json()).catch(() => null))?.recentAchievements?.[0] ?? null;
        }
        const s = d.stats;
        if (s) {
            for (const g of await Promise.all(ids(set, 'xbox').map(id => gameFile('xbox', id)))) {
                if (!g) continue;
                sub(s, 'totalGames', 1); if (g.hasAchievements !== false) sub(s, 'gamesWithAchievements', 1);
                if (g.unlocked > 0) { sub(s, 'gamesStarted', 1); sub(s, 'totalAchievements', g.total ?? 0); sub(s, 'unlockedAchievements', g.unlocked); }
                sub(s, 'gamerscore', g.gamerscore ?? 0); sub(d.profile, 'gamerscore', g.gamerscore ?? 0);
            }
            s.perfectCount = d.perfectGames.length;
            s.completionPct = s.totalAchievements > 0 ? Math.floor(s.unlockedAchievements / s.totalAchievements * 100) : 0;
        }
        return d;
    };

    // ── Every other data file, by path ──
    const UNLOCK_ID = { ra: 'gameId', steam: 'appId', xbox: 'titleId' };
    const strip = async (path, d, set) => {
        const has = (p, id) => set.has(`${p}:${id}`);
        let m;
        if ((m = path.match(/^(ra|steam|xbox)\/profile\.json$/))) return ({ ra: raProfile, steam: steamProfile, xbox: xboxProfile })[m[1]](d, set, has);
        if ((m = path.match(/^(ra|steam|xbox)\/achievements\/\d+\.json$/))) {
            if (Array.isArray(d?.recentAchievements)) d.recentAchievements = d.recentAchievements.filter(a => !has(m[1], a[UNLOCK_ID[m[1]]]));
            return d;
        }
        if ((m = path.match(/^(ra|steam)\/playtime\/\d+\.json$/))) {
            if (Array.isArray(d?.sessions)) d.sessions = d.sessions.filter(s => !has(m[1], s.gameId));
            for (const id of ids(set, m[1])) delete d?.games?.[id];
            return d;
        }
        if ((m = path.match(/^(ra|steam|xbox)\/history\/\d+\.json$/))) {
            if (Array.isArray(d?.unlocks)) d.unlocks = d.unlocks.filter(u => !has(m[1], u.g));
            return d;
        }
        if ((m = path.match(/^(ra|steam|xbox)\/games\/index\.json$/))) {
            const map = d?.games ?? d?.achievementProgress;
            if (map && !Array.isArray(map)) for (const id of ids(set, m[1])) delete map[id];
            return d;
        }
        if ((m = path.match(/^(ra|steam|xbox)\/(beaten|unplayed|backlog)\.json$/))) {
            if (Array.isArray(d?.games)) d.games = d.games.filter(g => !has(m[1], g.appId ?? g.titleId ?? g.id));
            return d;
        }
        if ((m = path.match(/^(ra|steam|xbox)\/series\.json$/))) {
            if (Array.isArray(d)) for (const s of d) if (Array.isArray(s.gameIds)) s.gameIds = s.gameIds.filter(id => !has(m[1], id));
            return d;
        }
        if (path === 'ra/watchlist.json') {
            if (Array.isArray(d?.results)) { const n = d.results.length; d.results = d.results.filter(g => !has('ra', g.id)); sub(d, 'total', n - d.results.length); }
            return d;
        }
        if (path === 'hub/series-games.json') {
            for (const s of d?.series ?? []) {
                s.games = (s.games ?? []).filter(g => !set.has(g.key));
                for (const gr of s.groups ?? []) gr.keys = (gr.keys ?? []).filter(k => !set.has(k));
                if (s.cover && set.has(s.cover)) s.cover = s.games[0]?.key ?? null;
            }
            return d;
        }
        return d;
    };

    window.fetch = async function (input, init) {
        const res = await rawFetch(input, init);
        let url;
        try { url = new URL(typeof input === 'string' ? input : input.url, location.href); } catch { return res; }
        if (!url.href.startsWith(ROOT + 'data/') || !url.pathname.endsWith('.json')) return res;
        const path = url.pathname.slice(new URL(ROOT + 'data/').pathname.length);
        if (path.startsWith('hub/') && path !== 'hub/series-games.json') return res;
        if (/^(ra|steam|xbox)\/games\/\d+\.json$/.test(path)) return res;
        // Only .json() is filtered; every caller of data files reads them that way
        res.json = async () => {
            const [d, set] = await Promise.all([rawJson.call(res), hiddenSet()]);
            return set.size && d ? strip(path, d, set) : d;
        };
        return res;
    };
})();
