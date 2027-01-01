#!/usr/bin/env node
// The preview's Memory Card (memory-card/next): the pictures and the video its Share sheet hands out, into memory-card/share/
//   {YYYY}-n-{card,most,done,months,rare}-{story,post,wide}.jpg   1080 × 1920, 1080 × 1350, 1200 × 630, and -t.jpg, a small copy for the sheet
//   {YYYY}-n-film.mp4 and {YYYY}-n-film-{part}.mp4                 the latest year's recap, whole and cut into its parts, 1080 × 1920, 30 fps, H.264
//   next.json   { years: { YYYY: { hash, files } }, film: { year, hash, parts: { all: seconds, … } } }: what there is
// They are made here and not on the phone because SteamGridDB's art can't be read from a canvas there.
// A year whose data and page files are unchanged since the live site's copy is downloaded from the live site instead. The film is
// rendered when its hash changed, except with RECAP_VIDEO_RENDER=0 (deploys after data runs), which keeps the live one of the same year.
// No live film at all, or a new year, always renders. RECAP_PICTURE_CACHE=0 / RECAP_VIDEO_CACHE=0 ignore the live copies.
// Run after build-recap.js. Chrome is driven over --remote-debugging-pipe, no npm dependency; the film and small copies need ffmpeg.
//   node scripts/render-next.js [siteRoot] [year …] [--no-video]
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const args = process.argv.slice(2);
const ROOT = path.resolve(args.find(a => !/^\d{4}$/.test(a) && !a.startsWith('--')) || path.join(__dirname, '..'));
const only = args.filter(a => /^\d{4}$/.test(a)).map(Number);
const MC = path.join(ROOT, 'memory-card'), OUT = path.join(MC, 'share');
const SIZE = { story: [450, 800], post: [450, 562.5], wide: [500, 262.5] }, SCALE = 2.4, FPS = 30;
const STAY = 2;      // seconds a part's own video holds its last screen longer than the whole recap does
const LANES = Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)));      // stretches of the film rendered at the same time, each in its own Chrome
const sleep = ms => new Promise(r => setTimeout(r, ms));
const hasFfmpeg = () => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; } catch { return false; } };
const ff = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
const ffAt = a => new Promise((r, no) => spawn('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: ['ignore', 'ignore', 'inherit'] }).on('close', c => c ? no(new Error('ffmpeg')) : r()));      // the same, without waiting

function findChrome() {
    for (const c of [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean)) {
        if (c.includes('/')) { if (fs.existsSync(c)) return c; continue; }
        try { return execFileSync('which', [c], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* next */ }
    }
    throw new Error('Chrome not found (set CHROME=/path/to/chrome)');
}
// One Chrome with one page: tab(method, params), run(expression), until(expression), close()
async function browser() {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'recap-next-'));
    const chrome = spawn(findChrome(), ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-sandbox', ...(process.platform === 'darwin' ? [] : ['--disable-gpu']),
        '--hide-scrollbars', '--no-first-run', '--force-color-profile=srgb', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
    let seq = 0, buf = ''; const waiting = new Map();
    chrome.stdio[4].on('data', d => { buf += d; for (let i; (i = buf.indexOf('\0')) >= 0; buf = buf.slice(i + 1)) { const m = JSON.parse(buf.slice(0, i)), w = waiting.get(m.id); if (!w) continue; waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result); } });
    const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => { const id = ++seq; waiting.set(id, { resolve, reject }); chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0'); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const tab = (m, p) => send(m, p, sessionId); await tab('Page.enable');
    const run = async expression => { const r = await tab('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] ?? 'page error'); return r.result?.value; };
    const until = async (expression, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(100)) if (await run(expression).catch(() => false)) return; throw new Error(`not ready: ${expression}`); };
    const close = async () => { await new Promise(r => { chrome.once('exit', r); chrome.kill(); }); try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* left in tmp */ } };
    return { tab, run, until, close };
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon' };
const server = http.createServer((req, res) => {
    let file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(ROOT)) return res.writeHead(403).end();
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
// The year's own song (memory-card/next/music.js) as a WAV: the whole recap's, or one part's with an ending of its own
function wav(file, q) {
    require(path.join(MC, 'next', 'music.js'));
    const { L, R, rate } = globalThis.MCMusic.render(q), n = L.length, b = Buffer.alloc(44 + n * 4);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(L[i] * 32767), 44 + i * 4); b.writeInt16LE(Math.round(R[i] * 32767), 46 + i * 4); }
    fs.writeFileSync(file, b); return file;
}
const AAC = ['-c:a', 'aac', '-b:a', '160k'];
const READY = "!!window.__mc && !document.body.classList.contains('boot')";

(async () => {
    if (!fs.existsSync(path.join(MC, 'next.json'))) { console.log('memory card pictures: no years yet'); return; }
    const data = JSON.parse(fs.readFileSync(path.join(MC, 'next.json'), 'utf8')), site = data.site, years = data.Y.map(y => y.year), latest = years[years.length - 1], pick = years.filter(y => !only.length || only.includes(y));
    const code = ['mc.js', 'mc.css', 'logo.js', ...['covers', 'story', 'share'].flatMap(f => [`${f}.js`, `${f}.css`])].map(f => fs.readFileSync(path.join(MC, 'next', f), 'utf8')).join('\n');
    // A year's pictures change with its own data, its games' art, the owner, the number of its card and the page's files
    const hashOf = year => { const i = years.indexOf(year), y = data.Y[i], text = JSON.stringify(y); return crypto.createHash('sha1').update([code, text, i, data.user.name, site, JSON.stringify(Object.entries(data.G).filter(([k]) => text.includes(`"${k}"`)))].join('\n')).digest('hex').slice(0, 12); };
    fs.mkdirSync(OUT, { recursive: true });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`, tools = hasFfmpeg();
    let index = { years: {} }, live = null; try { index = JSON.parse(fs.readFileSync(path.join(OUT, 'next.json'), 'utf8')); } catch { /* first run here */ }
    if (!only.length) index = { years: {}, film: index.film };
    try { const r = await fetch(`${site}/memory-card/share/next.json`, { cache: 'no-store', signal: AbortSignal.timeout(15000) }); if (r.ok) live = await r.json(); } catch { /* no live copy */ }
    const take = async files => { try { const got = await Promise.all(files.map(async f => { const r = await fetch(`${site}/memory-card/share/${f}`); if (!r.ok) throw new Error(f); return [f, Buffer.from(await r.arrayBuffer())]; })); for (const [f, b] of got) fs.writeFileSync(path.join(OUT, f), b); return true; } catch { return false; } };
    let made = 0, failed = 0, reused = 0;
    try {
        // ── Pictures ──
        const todo = [];
        for (const year of pick) { const hash = hashOf(year), l = live?.years?.[year]; if (process.env.RECAP_PICTURE_CACHE !== '0' && l?.hash === hash && l.files?.length && await take(l.files)) { index.years[year] = l; reused++; } else todo.push([year, hash]); }
        const shooter = async () => {
            if (!todo.length) return; const b = await browser();
            try {
                await b.tab('Emulation.setDeviceMetricsOverride', { width: 500, height: 800, deviceScaleFactor: SCALE, mobile: false });
                while (todo.length) {
                    const [year, hash] = todo.shift(), files = []; let holes = 0;
                    try {
                        await b.tab('Page.navigate', { url: `${origin}/memory-card/${year}/?next&still&full` }); await b.until(`location.pathname.includes('/${year}/') && ${READY}`);
                        const ids = JSON.parse(await b.run(`(() => { window.__C = __mc.cards(); document.body.insertAdjacentHTML('beforeend', '<div id="shot" style="position:fixed;inset:0;z-index:999;background:#000"></div>'); return JSON.stringify(__C.list.map(x => x.id)); })()`));
                        for (const f of Object.keys(SIZE)) for (const id of ids) {
                            const bad = await b.run(`(async () => { const z = document.getElementById('shot'); z.innerHTML = __C.html('${id}', '${f}'); let bad = 0; await Promise.all([document.fonts.ready, ...[...z.querySelectorAll('img')].map(async i => { for (let t = 0; t < 12; t++) { if (i.dataset.hole) break; if (await i.decode().then(() => 1, () => 0)) return; await new Promise(r => setTimeout(r, 300)); } bad++; })]); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return bad; })()`);
                            if (bad) { failed++; holes++; console.log(`  ${year} ${id} ${f}: ${bad} picture${bad > 1 ? 's' : ''} missing`); }
                            const [width, height] = SIZE[f], shot = await b.tab('Page.captureScreenshot', { format: 'jpeg', quality: 88, clip: { x: 0, y: 0, width, height, scale: 1 } }), file = `${year}-n-${id}-${f}.jpg`;
                            fs.writeFileSync(path.join(OUT, file), Buffer.from(shot.data, 'base64')); files.push(file); made++;
                            if (tools) try { ff(['-i', path.join(OUT, file), '-vf', `scale=${f === 'wide' ? 320 : 216}:-2`, '-q:v', '4', path.join(OUT, file.replace('.jpg', '-t.jpg'))]); files.push(file.replace('.jpg', '-t.jpg')); } catch { /* the sheet needs them: see below */ }
                        }
                        if (tools) index.years[year] = { hash: holes ? `${hash}?` : hash, files };      // with a hole: drawn again next time
                    } catch (e) { failed++; console.log(`  ${year}: ${e.message}`); }
                }
            } finally { await b.close(); }
        };
        await Promise.all(Array.from({ length: Math.min(2, LANES) }, shooter));
        console.log(`memory card pictures: ${made} made, ${reused} of ${pick.length} years from the live site${failed ? `, ${failed} with something missing` : ''}`);

        // ── The film: the recap stepped frame by frame, in stretches rendered side by side, then cut into its parts ──
        if (pick.includes(latest) && !args.includes('--no-video')) {
            const hash = crypto.createHash('sha1').update(hashOf(latest) + fs.readFileSync(path.join(MC, 'next', 'music.js'), 'utf8')).digest('hex').slice(0, 12), l = live?.film, rough = Object.entries(data.G).filter(([k, g]) => g.q && JSON.stringify(data.Y[data.Y.length - 1]).includes(`"${k}"`)).length, names = p => Object.keys(p).map(k => `${latest}-n-film${k === 'all' ? '' : `-${k}`}.mp4`), t0 = Date.now(); index.film = undefined;
            if (process.env.RECAP_VIDEO_CACHE !== '0' && l?.year === latest && (l.hash === hash || process.env.RECAP_VIDEO_RENDER === '0' && !(l.rough > rough)) && await take(names(l.parts))) { index.film = l; console.log(`memory card film: ${latest}, from the live site`); }
            else if (!tools) console.log('memory card film: skipped, ffmpeg not found');
            else {
                const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'recap-film-')), rgb = ['-vf', 'scale=out_range=tv:out_color_matrix=bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
                let plan, tune, holes = 0;
                const lane = async n => { const b = await browser(); try {
                    await b.tab('Emulation.setDeviceMetricsOverride', { width: 450, height: 800, deviceScaleFactor: SCALE, mobile: true });
                    await b.tab('Page.navigate', { url: `${origin}/memory-card/${latest}/?next&still&full&film` }); await b.until(READY); await b.run('__mc.play(); 0'); await b.run('Promise.all([__story.ready, document.fonts.ready]).then(() => 1)');
                    const total = Math.round(await b.run('__story.total()') / 1000 * FPS) + 30, from = Math.floor(total * n / LANES), to = Math.floor(total * (n + 1) / LANES), file = path.join(tmp, `${n}.mp4`);
                    holes += await b.run('window.__miss ?? 0'); if (!n) { plan = JSON.parse(await b.run('JSON.stringify(__story.plan())')); tune = await b.run('__story.tune'); }
                    await b.run(`for (let i = 0; i < ${from}; i++) __story.filmStep(${1000 / FPS}); 0`);
                    const enc = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', ...rgb, file], { stdio: ['pipe', 'ignore', 'inherit'] }), closed = new Promise(r => enc.on('close', r));
                    for (let i = from; i < to; i++) { await b.run(`__story.filmStep(${1000 / FPS}); 0`); const shot = await b.tab('Page.captureScreenshot', { format: 'jpeg', quality: 94 }); if (!enc.stdin.write(Buffer.from(shot.data, 'base64'))) await new Promise(r => enc.stdin.once('drain', r)); }
                    enc.stdin.end(); await closed; return file;
                } finally { await b.close(); } };
                try {
                    const parts = await Promise.all(Array.from({ length: LANES }, (_, n) => lane(n))), whole = path.join(OUT, `${latest}-n-film.mp4`), out = { all: 0 };
                    fs.writeFileSync(path.join(tmp, 'list.txt'), parts.map(f => `file '${f}'`).join('\n')); ff(['-f', 'concat', '-safe', '0', '-i', path.join(tmp, 'list.txt'), '-c', 'copy', path.join(tmp, 'mute.mp4')]);
                    const song = { who: data.user.name, year: latest, style: tune, plan, stay: STAY * 1000 }; ff(['-i', path.join(tmp, 'mute.mp4'), '-i', wav(path.join(tmp, 'all.wav'), song), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...AAC, '-shortest', '-movflags', '+faststart', whole]);
                    const t1 = Date.now(); let at = 0; await Promise.all(plan.map((p, i) => { const a = at / 1000 + (i ? .38 : 0); at += p.ms; if (p.key === 'end') return; const s = at / 1000 - a; out[p.key] = Math.round((s + STAY) * 10) / 10; return ffAt(['-ss', a.toFixed(3), '-t', s.toFixed(3), '-i', path.join(tmp, 'mute.mp4'), ...(i ? ['-ss', '0.38'] : []), '-i', wav(path.join(tmp, `${p.key}.wav`), { ...song, only: p.key }), '-map', '0:v', '-map', '1:a', ...AAC, '-t', (s + STAY).toFixed(3), '-vf', `tpad=stop_mode=clone:stop_duration=${STAY}`, '-c:v', 'libx264', '-preset', 'fast', '-threads', '2', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(OUT, `${latest}-n-film-${p.key}.mp4`)]); }));
                    out.all = Math.round(at / 100) / 10; index.film = { year: latest, hash: holes ? `${hash}?` : hash, parts: out, rough: rough + holes || undefined };
                    console.log(`memory card film: ${latest}, ${out.all} s and ${plan.length - 1} parts in ${Math.round((Date.now() - t0) / 1000)} s (${Math.round((Date.now() - t1) / 1000)} s of it cutting), ${(names(out).reduce((n, f) => n + fs.statSync(path.join(OUT, f)).size, 0) / 1048576).toFixed(1)} MB`);
                } catch (e) { console.log(`memory card film: failed (${e.message})`); if (l?.year === latest && await take(names(l.parts))) index.film = l; }
                finally { fs.rmSync(tmp, { recursive: true, force: true }); }
            }
        }
        fs.writeFileSync(path.join(OUT, 'next.json'), JSON.stringify(index));
    } finally { server.close(); server.closeAllConnections?.(); }
})().catch(e => { console.error(`memory card pictures failed: ${e.message}`); process.exit(1); });
