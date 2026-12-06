#!/usr/bin/env node
// README posters: screenshots of this site on your own data, composed into posters in docs/images/.
// Re-run it whenever the site's look changes.
//
//   npm run data:pull                      # the site needs data to show
//   npx playwright install chromium        # once
//   npm run posters                        # screenshots + posters
//   npm run posters -- --render            # posters only, from the last screenshots
//
// Options:
//   --header-art <url>      art behind the page headers instead of the latest game's (e.g. a SteamGridDB hero)
//   --header-pages hub,ra   which pages get it (hub, ra, steam, xbox, activity, …); default hub,ra
//   --game <ra id>          the RetroAchievements game whose sheet is shown; default the last played
//   --url <address>         shown in the browser frames; default you.github.io/savepoint
//   --only memory,hero      only these posters (and only the screenshots they use)
//   --share <p:id:design,…> the share cards on the share poster, e.g. steam:1903340:s1,ra:3952:w3; default picked from
//                           your finished and recent games (story, post, wide, two stickers)
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SHOTS = path.join(ROOT, '.posters');
const OUT = path.join(ROOT, 'docs', 'images');
const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const RENDER_ONLY = process.argv.includes('--render');
const HEADER_ART = arg('header-art');
const HEADER_PAGES = arg('header-pages', 'hub,ra').split(',');
const URL_LABEL = arg('url', 'you.github.io/savepoint');
const ONLY = arg('only')?.split(',');
const SHARE = arg('share')?.split(',').map(x => x.split(':'));
// The screenshots each poster uses, so --only shoots no more than it needs
const USES = { hero: ['d-hub', 'hub'], profiles: ['d-ra', 'steam', 'xbox'], activity: ['d-activity', 'playing', 'activity'],
    analytics: ['analytics', 'd-analytics'], collection: ['d-completions', 'series', 'sheet'], how: [], memory: ['memory', 'd-memory'], share: ['cards'] };
const wanted = n => !ONLY || ONLY.some(p => USES[p]?.includes(n));

let chromium;
try { ({ chromium } = require('playwright')); }
catch { console.error('Needs Playwright: npm install, then npx playwright install chromium'); process.exit(1); }
// Playwright's own Chromium, else the Chrome installed on this computer
const launch = () => chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));

// ── A static server for this checkout ────────────────────────────────────────
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.jpg': 'image/jpeg' };
const serve = () => new Promise(resolve => {
    const server = http.createServer((req, res) => {
        let p = decodeURIComponent(req.url.split('?')[0]);
        if (p.endsWith('/')) p += 'index.html';
        const file = path.join(ROOT, p);
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
    }).listen(0, '127.0.0.1', () => resolve(server));
});

// ── Screenshots ──────────────────────────────────────────────────────────────
const PAGE_KEYS = { '': 'hub', 'profile/ra/': 'ra', 'profile/steam/': 'steam', 'profile/xbox/': 'xbox', 'activity/': 'activity', 'analytics/': 'analytics', 'completions/': 'completions', 'series/': 'series' };
async function capture() {
    if (!fs.existsSync(path.join(ROOT, 'data', 'ra', 'profile.json')) && !fs.existsSync(path.join(ROOT, 'data', 'steam', 'profile.json'))) {
        console.error('No data in data/: run npm run data:pull first'); process.exit(1);
    }
    const ra = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'data/ra/profile.json'), 'utf8')); } catch { return null; } })();
    const game = arg('game', ra?.recentlyPlayedGames?.[0]?.gameId ?? ra?.mostRecentGame?.gameId);
    const phone = [['hub', ''], ['ra', 'profile/ra/'], ['steam', 'profile/steam/'], ['xbox', 'profile/xbox/'], ['activity', 'activity/'],
        ['playing', 'activity/?view=playing'], ['analytics', 'analytics/?tab=time&period=3m'], ['completions', 'completions/'], ['series', 'series/'],
        ...(game ? [['sheet', `profile/ra/?game=${game}`]] : []), ['memory', 'memory-card/']].filter(([n]) => wanted(n));
    const desktop = [['d-hub', ''], ['d-ra', 'profile/ra/'], ['d-activity', 'activity/'], ['d-analytics', 'analytics/?period=3m'], ['d-completions', 'completions/'], ['d-series', 'series/'],
        ['d-memory', 'memory-card/']].filter(([n]) => wanted(n));
    if (wanted('memory') && !fs.existsSync(path.join(ROOT, 'memory-card', 'index.html'))) console.warn('  no Memory Card pages: run node scripts/build-recap.js first');

    const server = await serve();
    const base = `http://127.0.0.1:${server.address().port}/`;
    fs.mkdirSync(SHOTS, { recursive: true });
    const browser = await launch();
    for (const [list, w, h] of [[phone, 420, 900], [desktop, 1440, 900]]) {
        const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
        if (HEADER_ART) await ctx.addInitScript(([art, pages, keys]) => {
            const here = keys[location.pathname.replace(/^\//, '').replace(/index\.html$/, '')];
            if (!pages.includes(here)) return;
            const fix = () => document.querySelectorAll('.art-header img, #hub-art img').forEach(img => {
                if (img.getAttribute('src') !== art) { img.classList.remove('art-icon', 'px'); img.src = art; }
            });
            new MutationObserver(fix).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['src'] });
        }, [HEADER_ART, HEADER_PAGES, PAGE_KEYS]);
        const page = await ctx.newPage();
        for (const [name, p] of list) {
            await page.goto(base + p, { waitUntil: 'load' });
            await page.waitForTimeout(4500);   // data, art and the skeleton fade
            await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
            console.log(`  shot ${name}`);
        }
        await ctx.close();
    }
    if (wanted('cards')) await shootCards(browser, base);
    await browser.close();
    server.close();
}

// ── Share cards ──────────────────────────────────────────────────────────────
// Drawn by the site's own assets/share-cards.js at their real size (1080 × 1920 …), one per slot of the poster.
// Each slot takes the first of its designs that a game not used yet has (story, post, wide, two stickers).
const CARD_SLOTS = [['s1', 's14', 's6', 's10'], ['p13', 'p1', 'p14', 'p2'], ['w3', 'w16', 'w5', 'w1', 'w2'], ['o4', 'o1'], ['o1', 'o6', 'o3']];
async function shootCards(browser, base) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 2000 }, deviceScaleFactor: 2 });   // 2×: the stickers are 200 px
    const page = await ctx.newPage();
    await page.goto(base + 'changelog/', { waitUntil: 'load' });
    const picked = await page.evaluate(async ([slots, share]) => {
        const { designsFor, fit } = await import('/assets/share-cards.js');
        const { loadGame } = await import('/assets/share.js');
        const get = p => fetch('/' + p).then(r => r.ok ? r.json() : null).catch(() => null);
        const cfg = await get('data/hub/config.json');
        const ctx = { user: cfg?.username ?? 'Player', avatar: '/assets/avatar.png', mark: '/assets/favicon.svg', mosaic: '/assets/art-fallback.webp' };
        const [ra, st, xb, beaten] = await Promise.all(['data/ra/profile.json', 'data/steam/profile.json', 'data/xbox/profile.json', 'data/steam/beaten.json'].map(get));
        // Candidates, mixed so the cards show every tier: perfect / mastered (gold), beaten (silver), in progress
        const raAwards = (ra?.pageAwards?.visibleUserAwards ?? []).sort((a, b) => Date.parse(b.awardedAt) - Date.parse(a.awardedAt));
        const raOf = re => raAwards.filter(a => re.test(a.awardType)).slice(0, 2).map(a => ['ra', a.awardData]);
        const cands = share ?? [...(st?.perfectGames ?? []).slice(0, 2).map(g => ['steam', g.appId]), ...(beaten?.games ?? []).slice(0, 2).map(g => ['steam', g.appId]),
            ...raOf(/Mastery/), ...raOf(/Beaten/), ...(ra?.recentlyPlayedGames ?? []).slice(0, 2).map(g => ['ra', g.gameId]),
            ...(xb?.perfectGames ?? []).slice(0, 2).map(g => ['xbox', g.titleId])];
        const games = [];
        for (const [p, id, design] of cands) { const g = await loadGame(p, id); if (g) games.push({ p, id, design, list: designsFor({ type: 'game', g }, ctx) }); }
        // --share: one card per entry, in order. Otherwise each slot takes its first design from a game no other slot used yet
        const used = new Set(), out = [];
        if (share) games.forEach(g => { const d = g.list.find(x => x.id === g.design); if (d) out.push(d); });
        else for (const ids of slots) {
            const pick = ids.flatMap(id => games.map(g => [g, g.list.find(x => x.id === id)])).filter(([, d]) => d);
            const [g, d] = pick.find(([g]) => !used.has(g)) ?? pick[0] ?? [];
            if (d) { used.add(g); out.push(d); }
        }
        // The cards' font, at the document level so the shadow roots can use it
        document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oxanium:wght@400;500;600;700;800&display=swap">');
        const sheet = new CSSStyleSheet(); sheet.replaceSync(await fetch('/assets/share-cards.css').then(r => r.text()));
        document.body.innerHTML = '';
        for (const el of [document.documentElement, document.body]) el.style.setProperty('background', 'transparent', 'important');
        for (const [i, d] of out.entries()) {
            const host = document.createElement('div');
            host.id = `card-${i}`; host.style.cssText = `width:${d.w}px;height:${d.h}px;margin-bottom:40px`;
            const sh = host.attachShadow({ mode: 'open' });
            sh.adoptedStyleSheets = [sheet]; sh.innerHTML = d.html;
            sh.querySelectorAll('img[data-alt]').forEach(img => img.addEventListener('error', function next() {
                const alts = (img.dataset.alt || '').split('|').filter(Boolean);
                if (!alts.length) { img.removeEventListener('error', next); img.style.visibility = 'hidden'; return; }
                img.dataset.alt = alts.slice(1).join('|'); img.src = alts[0];
            }));
            document.body.appendChild(host);
        }
        await document.fonts.ready;
        await new Promise(r => setTimeout(r, 400));
        document.querySelectorAll('body > div').forEach(h => fit(h.shadowRoot));
        await Promise.all([...document.querySelectorAll('body > div')].flatMap(h => [...h.shadowRoot.querySelectorAll('img')])
            .map(i => i.complete ? null : new Promise(ok => { i.onload = i.onerror = ok; })));
        return out.map((d, i) => ({ slot: `card-${i}`, id: d.id, name: d.name, kind: d.kind, w: d.w, h: d.h }));
    }, [CARD_SLOTS, SHARE]);
    await page.waitForTimeout(1500);
    for (const c of picked) {
        await page.locator('#' + c.slot).screenshot({ path: path.join(SHOTS, `${c.slot}.png`), omitBackground: true });
        console.log(`  card ${c.slot}: ${c.name} (${c.id})`);
    }
    fs.writeFileSync(path.join(SHOTS, 'cards.json'), JSON.stringify(picked));
    await ctx.close();
}

// ── Posters ──────────────────────────────────────────────────────────────────
async function render() {
    const S = (n) => 'file://' + path.join(SHOTS, `${n}.png`);
    const A = (f) => 'file://' + path.join(ROOT, 'assets', f);
    const has = (n) => fs.existsSync(path.join(SHOTS, `${n}.png`));
    const crystal = fs.readFileSync(path.join(ROOT, 'assets', 'appicon.svg'), 'utf8').replace(/<rect width="100" height="100"[^>]*\/>/, '');
    const css = `
@import url('https://fonts.googleapis.com/css2?family=Oxanium:wght@500;700;800&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
*{box-sizing:border-box;margin:0}
body{width:1600px;background:#0b0f15;color:#c6d4df;font-family:'IBM Plex Sans',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.poster{position:relative;overflow:hidden;width:1600px;padding:76px 80px;background:#0b0f15}
.poster::before{content:"";position:absolute;inset:-40%;background:url(${A('art-fallback.webp')}) 0 0/660px auto;transform:rotate(-12deg);opacity:.05;pointer-events:none}
.poster::after{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(102,192,244,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(102,192,244,.05) 1px,transparent 1px);background-size:48px 48px;mask-image:radial-gradient(ellipse at 50% 0%,#000 10%,transparent 70%);pointer-events:none}
.poster>*{position:relative;z-index:1}
.poster>.glow{position:absolute;z-index:0;border-radius:50%;filter:blur(100px);pointer-events:none}
.eyebrow{font:600 15px/1 'Oxanium';letter-spacing:.22em;text-transform:uppercase;color:#66c0f4;display:flex;align-items:center;gap:12px}
.eyebrow i{display:block;width:28px;height:2px;background:linear-gradient(90deg,transparent,#66c0f4)}
.eyebrow i:last-child{background:linear-gradient(90deg,#66c0f4,transparent)}
h1{font:800 112px/0.95 'Oxanium';letter-spacing:.01em;color:#fff}
h2{font:700 58px/1.05 'Oxanium';color:#fff;text-wrap:balance}
.grad{background:linear-gradient(90deg,#f5d27a,#66c0f4 55%,#6cc85e);-webkit-background-clip:text;background-clip:text;color:transparent}
p.lede{font-size:23px;line-height:1.5;color:#9fb0bf;max-width:32ch}
.chips{display:flex;gap:10px;flex-wrap:wrap}
.chip{display:flex;align-items:center;gap:9px;padding:10px 15px;border:1px solid #243b50;background:rgba(19,26,34,.8);border-radius:999px;font:600 16px/1 'IBM Plex Sans';color:#c6d4df}
.chip img{width:20px;height:20px;border-radius:2px}
.dev{border:1px solid transparent;background:linear-gradient(#0b0f14,#0b0f14) padding-box,linear-gradient(135deg,rgba(245,210,122,.6),rgba(102,192,244,.35) 45%,rgba(82,176,67,.5)) border-box}
.phone{position:absolute;border-radius:40px;padding:10px;box-shadow:0 40px 80px -20px rgba(0,0,0,.85),0 0 70px -10px rgba(102,192,244,.25)}
.phone img{display:block;width:100%;border-radius:31px}
.browser{position:absolute;border-radius:12px;overflow:hidden;box-shadow:0 50px 100px -30px rgba(0,0,0,.9),0 0 90px -20px rgba(102,192,244,.25)}
.browser .bar{height:36px;display:flex;align-items:center;gap:7px;padding:0 14px;background:#121821;border-bottom:1px solid #0b0f14}
.browser .bar i{width:11px;height:11px;border-radius:50%;background:#2a3a4c}
.browser .bar span{margin-left:14px;font:500 13px 'IBM Plex Sans';color:#6b7a88;background:#0b0f15;padding:5px 16px;border-radius:999px}
.browser img{display:block;width:100%;object-fit:cover;object-position:top}
.crystal{width:120px;height:120px;margin:-18px}
.card{position:absolute;display:block;border-radius:12px;box-shadow:0 40px 80px -24px rgba(0,0,0,.9),0 0 0 1px rgba(255,255,255,.06)}
.stk{position:absolute;display:block;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6))}
.clab{position:absolute;display:flex;gap:10px;align-items:baseline;font-size:15px;color:#6b7a88}
.clab b{font:700 15px 'Oxanium';letter-spacing:.14em;text-transform:uppercase;color:#c6d4df}`;
    const chips = `<div class="chips"><span class="chip"><img src="${A('icon-ra.png')}">RetroAchievements</span><span class="chip"><img src="${A('icon-steam.png')}">Steam</span><span class="chip"><img src="${A('icon-xbox.png')}">Xbox</span></div>`;
    const G = (x, y, w, h, c) => `<div class="glow" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${c}"></div>`;
    const phone = (n, x, y, w, z = 2) => has(n) ? `<div class="phone dev" style="left:${x}px;top:${y}px;width:${w}px;z-index:${z}"><img src="${S(n)}"></div>` : '';
    const browser = (n, p, x, y, w, h) => has(n) ? `<div class="browser dev" style="left:${x}px;top:${y}px;width:${w}px"><div class="bar"><i></i><i></i><i></i><span>${URL_LABEL}${p}</span></div><img src="${S(n)}" style="height:${h}px"></div>` : '';
    const head = (eyebrow, title, lede, center) => `<div style="display:flex;flex-direction:column;gap:20px;${center ? 'align-items:center;text-align:center;' : ''}margin-bottom:56px">
  <span class="eyebrow"><i></i>${eyebrow}${center ? '<i></i>' : ''}</span><h2>${title}</h2>${lede ? `<p class="lede" style="font-size:21px;max-width:58ch">${lede}</p>` : ''}</div>`;
    const stage = (h, inner) => `<div style="position:relative;height:${h}px">${inner}</div>`;

    // Memory Card: the page on desktop and phone, and the year's story picture as it's shared
    const memoryPoster = () => {
        const latest = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'memory-card', 'years.json'), 'utf8')).latest?.year; } catch { return null; } })();
        const story = latest && path.join(ROOT, 'memory-card', 'share', `${latest}-story.jpg`);
        const card = story && fs.existsSync(story) ? `<div class="phone dev" style="left:1190px;top:30px;width:250px;z-index:3;border-radius:22px;padding:8px"><img src="file://${story}" style="border-radius:15px"></div>` : '';
        return `<div class="poster" style="height:980px">${G(200, 360, 900, 520, 'rgba(87,203,222,.22)')}${G(1050, 380, 560, 520, 'rgba(229,177,67,.2)')}
    ${head('Memory Card', 'Your year in games, <span class="grad">ready to share</span>', 'A page for every year: your top five, finished games, rarest unlocks and a title picked from what made it different. Share it as a picture, or as a link that previews that year.')}
    ${stage(640, browser('d-memory', '/memory-card', 0, 20, 960, 560) + phone('memory', 900, -20, 255, 2) + card)}</div>`;
    };
    // Share cards: the cards shootCards drew, one per format, at their real proportions
    const sharePoster = () => {
        let cards = [];
        try { cards = JSON.parse(fs.readFileSync(path.join(SHOTS, 'cards.json'), 'utf8')).filter(c => has(c.slot)); } catch {}
        const first = k => cards.find(c => c.kind === k);
        const [story, post, wide] = ['story', 'post', 'wide'].map(first), stickers = cards.filter(c => c.kind === 'sticker').slice(0, 2);
        const lab = (x, y, w, t, sub) => `<div class="clab" style="left:${x}px;top:${y}px;width:${w}px"><b>${t}</b>${sub}</div>`;
        const card = (c, x, y, w, label, sub) => c ? `<img class="card" src="${S(c.slot)}" style="left:${x}px;top:${y}px;width:${w}px">${lab(x, y + Math.round(w * c.h / c.w) + 16, w, label, sub)}` : '';
        const stk = stickers.map((c, i) => `<img class="stk" src="${S(c.slot)}" style="left:${952 + i * 250}px;top:394px;width:210px">`).join('')
            + (stickers.length ? lab(952, 620, 460, 'Stickers', 'transparent PNG') : '');
        return `<div class="poster" style="height:1060px">${G(120, 420, 760, 560, 'rgba(229,177,67,.2)')}${G(900, 340, 640, 520, 'rgba(102,192,244,.24)')}
    ${head('Share cards', 'Any game, <span class="grad">as a picture</span>', 'A game, one unlock, a month of Analytics, your finished games or your week, drawn from your own data for a story, a post or a link. Share it straight from the phone, or save it.')}
    ${stage(700, card(story, 0, 0, 340, 'Story', '1080 × 1920') + card(post, 380, 0, 484, 'Post', '1080 × 1350') + card(wide, 904, 0, 536, 'Wide', 'link preview, 1200 × 630') + stk)}</div>`;
    };
    const posters = {
        hero: `<div class="poster" style="height:900px;display:grid;grid-template-columns:580px 1fr;align-items:center;gap:20px">
    ${G(820, 80, 760, 560, 'rgba(102,192,244,.30)')}${G(1100, 520, 520, 400, 'rgba(229,177,67,.22)')}${G(-200, 600, 600, 400, 'rgba(82,176,67,.12)')}
    <div style="display:flex;flex-direction:column;gap:30px">
      <div style="display:flex;align-items:center;gap:18px">${crystal.replace('<svg', '<svg class="crystal"')}<span class="eyebrow"><i></i>Self-hosted gaming hub</span></div>
      <h1>Save<span class="grad">point</span></h1>
      <p class="lede">Your achievements, playtime and completions from every platform, on one site you own. Updated every hour, free to host.</p>
      ${chips}
    </div>
    ${stage(760, browser('d-hub', '', 160, 70, 900, 540) + phone('hub', 0, 290, 250, 3))}</div>`,
        profiles: `<div class="poster" style="height:1000px">${G(300, 420, 900, 500, 'rgba(229,177,67,.18)')}${G(900, 300, 640, 520, 'rgba(102,192,244,.24)')}
    ${head('Profiles', 'A full profile for <span class="grad">every platform</span>', 'Every game with its achievements, progress and rarity, plus tabs for recent unlocks, progress, series, activity and your want-to-play list.', true)}
    ${stage(640, browser('d-ra', '/profile/ra', 90, 10, 960, 560) + phone('steam', 1010, 0, 250, 2) + phone('xbox', 1190, 70, 250, 1))}</div>`,
        activity: `<div class="poster" style="height:960px">${G(300, 360, 900, 520, 'rgba(102,192,244,.26)')}${G(1100, 480, 520, 420, 'rgba(82,176,67,.18)')}
    ${head('Activity', 'See what you played, <span class="grad">and when</span>', 'Play sessions logged from your playtime every hour. The games in rotation stay in view, next to a year-long heatmap of every unlock.')}
    ${stage(620, browser('d-activity', '/activity', 0, 20, 1000, 560) + phone('playing', 1040, -40, 255, 1) + phone('activity', 1185, 40, 255, 2))}</div>`,
        analytics: `<div class="poster" style="height:960px">${G(560, 320, 900, 520, 'rgba(229,177,67,.18)')}${G(0, 480, 640, 420, 'rgba(102,192,244,.24)')}
    ${head('Analytics', 'Months of play, <span class="grad">in charts</span>', 'Hours, unlocks and sessions for any period, compared with the one before. Your daily rhythm, peak hours and top game.')}
    ${stage(620, phone('analytics', 0, -30, 260, 2) + browser('d-analytics', '/analytics', 300, 20, 1140, 560))}</div>`,
        memory: memoryPoster(),
        share: sharePoster(),
        collection: `<div class="poster" style="height:980px">${G(260, 320, 820, 520, 'rgba(229,177,67,.24)')}${G(1000, 420, 600, 500, 'rgba(102,192,244,.22)')}
    ${head('Completions and series', 'Your collection, <span class="grad">organised</span>', 'Mastered, perfect and beaten games on one timeline. Series across platforms, with sub-series and progress for each.')}
    ${stage(640, browser('d-completions', '/completions', 0, 20, 920, 560) + phone('series', 940, -20, 255, 1) + phone('sheet', 1185, 40, 255, 2))}</div>`,
    };
    const step = (n, title, body, color) => `<div class="dev" style="flex:1;border-radius:14px;padding:28px 26px;display:flex;flex-direction:column;gap:12px;box-shadow:0 0 60px -20px ${color}">
  <span style="font:700 14px 'Oxanium';letter-spacing:.18em;color:${color}">STEP ${n}</span><b style="font:700 27px/1.15 'Oxanium';color:#fff">${title}</b><span style="font-size:17px;line-height:1.5;color:#9fb0bf">${body}</span></div>`;
    const arrow = `<svg width="40" height="24" viewBox="0 0 40 24" style="flex:none;align-self:center"><path d="M2 12h32M25 3l9 9-9 9" fill="none" stroke="#2f4a62" stroke-width="3"/></svg>`;
    posters.how = `<div class="poster" style="height:540px">${G(300, 200, 1000, 400, 'rgba(102,192,244,.16)')}
  ${head('How it works', 'No server. <span class="grad">Just your GitHub repository.</span>')}
  <div style="display:flex;gap:12px">
    ${step(1, 'Your API keys', "RetroAchievements, Steam and Xbox keys stay in your repository's encrypted secrets.", '#e5b143')}${arrow}
    ${step(2, 'GitHub Actions', 'Fetches your profiles every hour and commits only what changed to a data branch.', '#66c0f4')}${arrow}
    ${step(3, 'GitHub Pages', 'Deploys the site with the new data. Free for public repositories.', '#52b043')}${arrow}
    ${step(4, 'Your phone', 'Open it anywhere, or install it as an app from the browser.', '#c6d4df')}
  </div></div>`;

    let sharp;
    try { sharp = require('sharp'); } catch { console.error('Needs sharp: npm install'); process.exit(1); }
    fs.mkdirSync(OUT, { recursive: true });
    const chrome = await launch();
    const page = await chrome.newPage({ viewport: { width: 1600, height: 800 } });
    for (const [name, body] of Object.entries(posters).filter(([n]) => !ONLY || ONLY.includes(n))) {
        const file = path.join(SHOTS, `poster-${name}.html`);
        fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${body}</body></html>`);
        await page.goto('file://' + file, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        const buf = await (await page.$('.poster')).screenshot();
        await sharp(buf).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(OUT, `${name}.jpg`));
        console.log(`  poster docs/images/${name}.jpg`);
    }
    await chrome.close();
}

(async () => {
    if (!RENDER_ONLY) await capture();
    await render();
})().catch(e => { console.error(e); process.exit(1); });
