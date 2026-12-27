#!/usr/bin/env node
// Which part of a hero picked on SteamGridDB (data/ra/art.json, data/steam/art.json) to keep when a phone crops it to its own
// width: `hero.focus`, a CSS object-position. The site works this out in the browser for Steam's and Xbox's own art, but
// SteamGridDB sends no CORS, so a page can't read these pictures. Only fills picks that have none (--all: every pick). The admin
// runs it when either file is saved. Needs the `sharp` dev dependency: node scripts/art-focus.js [--all]
const fs = require('fs'), path = require('path');
const { pool, focusOf } = require('./lib/game-art');

(async () => {
    const all = process.argv.includes('--all');
    for (const p of ['ra', 'steam']) {
        const file = path.join(__dirname, `../data/${p}/art.json`), found = {};
        if (!fs.existsSync(file)) continue;
        const todo = Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).games ?? {}).filter(([, g]) => g.hero?.url && (all || !g.hero.focus));
        await pool(todo, 6, async ([id, g]) => {
            try { found[id] = { url: g.hero.url, focus: await focusOf(g.hero.thumb ?? g.hero.url) }; } catch (e) { console.warn(`${p} ${id}: ${e.message}`); }
        });
        // Read again before writing: the admin may have saved in the meantime
        const art = JSON.parse(fs.readFileSync(file, 'utf8'));
        for (const [id, f] of Object.entries(found)) if (art.games[id]?.hero?.url === f.url) art.games[id].hero.focus = f.focus;
        if (Object.keys(found).length) fs.writeFileSync(file, JSON.stringify(art, null, 2) + '\n');
        console.log(`${p}: ${Object.keys(found).length} of ${todo.length} heroes got a focus`);
    }
})();
