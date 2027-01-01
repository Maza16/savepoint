// The Memory Card behind the app's Preview switch: page.html starts this instead of its own page when the switch is on
// (or with ?next, for the share pictures and the film scripts/render-next.js makes). Loads the data and the page's pieces
(() => {
const D = JSON.parse(document.getElementById('recap').textContent), base = new URL(D.base, location.href).href, dir = `${base}memory-card/`;
const json = u => fetch(u).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); });
const css = f => new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${dir}next/${f}.css`; l.onload = l.onerror = r; document.head.append(l); });
const js = f => new Promise((r, no) => { const s = document.createElement('script'); s.src = `${dir}next/${f}.js`; s.async = false; s.onload = r; s.onerror = no; document.head.append(s); });
// What the last deploy rendered: { years: { year: { files } }, film: { year, parts } }; none in a local checkout
const files = json(`${dir}share/next.json`).catch(() => null);
Promise.all([json(`${dir}next.json`), ...['mc', 'start', 'covers', 'story', 'share'].map(css)]).then(async ([data]) => {
    window.MC = { ...data, base, year: D.recap.year, files: null }; files.then(f => { window.MC.files = f; });
    await Promise.all(['logo', 'audio', 'start', 'covers', 'music', 'story', 'share', 'mc'].map(js));
}).catch(() => { document.body.innerHTML = '<div style="min-height:100vh;display:grid;place-content:center;gap:12px;text-align:center;color:#c6d4df;font:15px/22px \'Segoe UI\',Arial,sans-serif">The memory card could not be read.<button onclick="location.reload()" style="height:44px;border:0;border-radius:3px;background:#66c0f4;color:#0c1a29;font:700 15px/1 inherit">Try again</button></div>'; });
// Coming back to a kept page after the switch changed on the hub
addEventListener('pageshow', e => { let on = true; try { on = localStorage.getItem('gh:profPreview') === '1'; } catch { /* private mode */ } if (e.persisted && !on) location.reload(); });
})();
