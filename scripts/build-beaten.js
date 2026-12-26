// Beaten Steam and Xbox games: the win conditions (data/{steam,xbox}/win-conditions.json, picked in the admin)
// checked against each game's own file → data/{steam,xbox}/beaten.json, so the pages read one small file
// instead of fetching every win-condition game's file (233 Steam files, ~1 MB, on 2026-12-02).
//   node scripts/build-beaten.js [siteRoot]     (default: the repo; deploy.yml passes _site)
// Runs in deploy.yml after the site is assembled (every data run and every push deploys, so it's never stale),
// in `npm run data:pull`, and in the admin server after a win-conditions file is saved.
// Every beaten game is listed, perfect / completed ones too: each page filters as it needs. Newest first.
const fs   = require('fs');
const path = require('path');
const { beatenBy } = require('./lib/win-conditions');

const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const read = (rel, fallback = null) => {
    try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch { return fallback; }
};

for (const platform of ['steam', 'xbox']) {
    const steam = platform === 'steam';
    const conds = read(`data/${platform}/win-conditions.json`, {}) ?? {};
    const index = read(`data/${platform}/games/index.json`, {})?.achievementProgress ?? {};
    const games = [];
    for (const [id, cond] of Object.entries(conds)) {
        const g = read(`data/${platform}/games/${id}.json`);
        const pick = g && beatenBy(cond, g.achievements);
        if (!pick) continue;
        const common = {
            gameName: g.gameName, iconUrl: g.iconUrl ?? null, total: g.total ?? 0,
            beatenAt: pick.unlockedAt, winConditionName: pick.displayName ?? null, winCondGlobalPct: pick.globalPct ?? null,
        };
        games.push(steam
            // Steam: the win condition's icon is a hash under the game's community assets; headerUrl / coverUrl only where Steam moved the banner / cover
            ? { appId: g.appId ?? id, ...common, headerUrl: g.headerUrl ?? index[id]?.headerUrl ?? null, coverUrl: g.coverUrl ?? index[id]?.coverUrl ?? null,
                playtimeForever: g.playtimeForever ?? 0, winCondIconHash: pick.iconUrl ?? null }
            : { titleId: g.titleId ?? id, ...common, heroUrl: g.heroUrl ?? null, winCondIconUrl: pick.iconUrl ?? null,
                // Completions: the portrait box art and how far the game got (Xbox reports no playtime)
                posterUrl: g.posterUrl ?? index[id]?.posterUrl ?? null,
                unlocked: g.unlocked ?? index[id]?.unlocked ?? null, gamerscore: g.gamerscore ?? index[id]?.gamerscore ?? null });
    }
    games.sort((a, b) => Date.parse(b.beatenAt) - Date.parse(a.beatenAt));
    const file = path.join(ROOT, `data/${platform}/beaten.json`);
    if (!fs.existsSync(path.dirname(file))) continue;   // platform not synced at all
    fs.writeFileSync(file, JSON.stringify({ metadata: { builtAt: new Date().toISOString() }, games }) + '\n');
    console.log(`${platform}: ${games.length} beaten of ${Object.keys(conds).length} win conditions → data/${platform}/beaten.json`);
}
