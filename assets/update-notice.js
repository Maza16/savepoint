/**
 * Update notice: tells the viewer when a new version of the app has been deployed.
 * Loaded by assets/mobile-nav.js on every page (classic script, no dependencies).
 *
 * deploy.yml writes version.json at the site root: { v, version }. `v` is a hash of the app files only
 * (data/ and memory-card/ left out), so the deploys that follow a data run don't count; `version` is
 * the newest changelog header (v26.11.21), shown beside the title.
 * The version the viewer last loaded fresh is kept in localStorage (`sp:appVersion`); when the site's
 * differs, a notice slides up. Tapping it clears the service worker's cached app files and reloads
 * (window.spRefreshApp, also used by the Refresh app buttons, which record the version the same way).
 * The preview build (html.pv) has no box: the new files are fetched quietly (warm), so the next page opened is the new version
 * by itself, and a quiet place says so: the logo in the top bar, which loads it on a click, or on a phone a line above the page
 * to pull down (pull-refresh.js). `sp:appReady` tells the page that loads next which version it is; its logo then says Updated.
 * Checked on load, when the app comes back to the foreground, and every 15 minutes while visible.
 */
(function () {
  if (window.spRefreshApp) return;   // loaded twice
  const BASE = (document.currentScript && document.currentScript.src || '').replace(/\/assets\/update-notice\.js.*$/, '');
  const KEY = 'sp:appVersion';
  const EVERY = 15 * 60 * 1000;
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch {} },
  };
  const READY = 'sp:appReady', root = document.documentElement, pv = () => root.classList.contains('pv');
  const nameOf = v => /^v[\d.]+$/.test(v.version || '') ? v.version : '';

  // The version this page is. Every new file was in place before it loaded: it's that version
  let updated = null;
  try { updated = JSON.parse(localStorage.getItem(READY)); localStorage.removeItem(READY); } catch {}
  if (updated?.v) store.set(updated.v);
  let mine = store.get();
  const ready = v => { try { localStorage.setItem(READY, JSON.stringify({ v: v.v, version: v.version })); } catch {} };

  // The site's current version (never from a cache: sw.js lets version.json through)
  const latest = () => fetch(BASE + '/version.json', { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).catch(() => null);

  // Clear cached app files (not data), update the service worker, reload. Records the site's
  // version first, so the page that loads doesn't announce the update it already has.
  window.spRefreshApp = async function (known) {
    try {
      const v = known || await latest();
      if (v && v.v) { store.set(v.v); if (pv()) ready(v); }
      if (warmed && v && warmed === v.v) return open();   // everything is here already
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      const reg = await (navigator.serviceWorker && navigator.serviceWorker.getRegistration());
      if (reg) await reg.update();
    } catch { /* reload anyway */ }
    if (pv()) open(); else location.reload();
  };
  // Not reload(): only a real navigation gets the fade between pages (motion.css). An address with a # wouldn't load again,
  // and without the service worker the browser's own 10-minute cache could answer with the old page
  const open = () => { if (location.hash || !navigator.serviceWorker?.controller) location.reload(); else location.replace(location.href); };

  // Fetches every app file the service worker has kept again, so the next page is the new version whole and not the kept one.
  // Data, the changelog and Memory Card come fresh by themselves (sw.js). Pages kept under several addresses (?tab=…) are one file
  let warmed = null;
  const warm = async v => {
    if (!('caches' in window) || !navigator.serviceWorker?.controller) return;
    try {
      const files = new Map();
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const r of await cache.keys()) {
          const u = new URL(r.url);
          if (u.origin !== location.origin || !u.href.startsWith(BASE + '/') || /^\/(data|memory-card)\/|^\/changelog\.md/.test(u.href.slice(BASE.length))) continue;
          const k = u.origin + u.pathname;
          if (!files.has(k)) files.set(k, []);
          files.get(k).push([cache, r]);
        }
      }
      const all = [...files];
      const next = async () => {
        for (let f; (f = all.shift());) {
          const res = await fetch(f[0], { cache: 'no-cache' });
          if (res.status === 404) await Promise.all(f[1].map(([c, r]) => c.delete(r)));   // gone in the new version
          else if (!res.ok) throw 0;
          else await Promise.all(f[1].map(([c, r]) => c.put(r, res.clone())));
        }
      };
      await Promise.all(Array.from({ length: 6 }, next));
      navigator.serviceWorker.getRegistration().then(r => r?.update()).catch(() => {});
      warmed = v.v; ready(v);
    } catch { /* the notice still loads it, the long way */ }
  };

  // The logo as the notice (its look: .tnav in mobile-nav.js). `cls` none: the name again
  const logo = (cls, head, line, href, label) => {
    const a = document.querySelector('.tnav .sp-brand'); if (!a) return;
    a.classList.remove('nw', 'apart', 'met');
    a.href = href || BASE + '/';
    a.setAttribute('aria-label', label || 'Savepoint');
    if (!cls) return;
    a.querySelector('.nt').innerHTML = `${head}<i>${line}</i>`;
    a.classList.add(...cls);
  };
  document.addEventListener('click', e => {
    const a = e.target.closest?.('.tnav a'), b = a && document.querySelector('.tnav .sp-brand.apart');
    if (!b || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    b.classList.remove('apart'); b.classList.add('met');   // the pieces join on any way to the new version
    if (a === b) { e.preventDefault(); window.spRefreshApp(waiting); }
  });
  const sayUpdated = () => {
    const a = document.querySelector('.tnav .sp-brand'); if (!a || !pv() || waiting || location.pathname.includes('/changelog')) return;
    logo(['nw', 'met'], 'Updated', 'See what’s new', BASE + '/changelog/', 'Updated: see what’s new');
    const back = () => { if (waiting) return; if (a.matches(':hover, :focus-visible')) setTimeout(back, 1500); else logo(); };
    setTimeout(back, 7000);
  };
  if (updated?.v) setTimeout(sayUpdated, 700);

  const css = document.createElement('style');
  css.textContent = `
    .spu {
      position: fixed; left: 50%; bottom: calc(20px + env(safe-area-inset-bottom, 0px)); z-index: 205;
      width: min(420px, calc(100% - 32px)); transform: translateX(-50%);
      display: flex; align-items: center; gap: 10px; padding: 9px 8px 9px 10px;
      background: #1c3349; border: 1px solid rgba(102,192,244,.45); border-left: 3px solid #66c0f4; border-radius: 3px;
      box-shadow: 0 10px 28px rgba(0,0,0,.6), 0 0 0 1px rgba(0,0,0,.35); color: #c6d4df; font: 12px 'Segoe UI', Arial, sans-serif;
      cursor: pointer; text-align: left; -webkit-tap-highlight-color: transparent;
      animation: spu-in .32s cubic-bezier(.2,.8,.2,1) backwards;
    }
    .spu.out { animation: spu-out .2s ease-in forwards; }
    @keyframes spu-in { from { opacity: 0; transform: translate(-50%, 14px); } }
    @keyframes spu-out { to { opacity: 0; transform: translate(-50%, 14px); } }
    .spu-ic { width: 30px; height: 30px; border-radius: 50%; flex-shrink: 0; display: grid; place-items: center;
      background: rgba(102,192,244,.12); color: #66c0f4; }
    .spu-ic img { width: 18px; height: 18px; display: block; }
    .spu.busy .spu-ic img { animation: spu-spin .8s linear infinite; }
    @keyframes spu-spin { to { transform: rotate(360deg); } }
    .spu-t { flex: 1; min-width: 0; display: flex; align-items: baseline; gap: 6px; color: #fff; font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; }
    .spu-t em { font-style: normal; font-weight: 400; font-size: 11px; color: #66c0f4; font-variant-numeric: tabular-nums; }
    .spu-go { flex-shrink: 0; height: 28px; padding: 0 10px; display: inline-flex; align-items: center; line-height: 1; border-radius: 2px; border: 1px solid rgba(102,192,244,.45);
      background: rgba(102,192,244,.1); color: #66c0f4; font: 600 12px 'Segoe UI', Arial, sans-serif; pointer-events: none; }
    .spu-x { flex-shrink: 0; width: 28px; height: 28px; display: grid; place-items: center; border: 0; border-radius: 2px;
      background: none; color: #546270; cursor: pointer; }
    .spu-x:hover { color: #c6d4df; }
    .spu:focus-visible, .spu-x:focus-visible { outline: 2px solid #66c0f4; outline-offset: 2px; }
    @media (max-width: 767px) {
      /* above the bottom nav; the scroll-to-top button moves up out of its way */
      .spu { bottom: calc(68px + env(safe-area-inset-bottom, 0px)); }
      .scroll-top-btn { transition: transform .25s ease; }
      html.spu-on .scroll-top-btn { transform: translateY(-62px); }
    }
    @media (prefers-reduced-motion: reduce) { .spu, .spu.out { animation: none; } .spu.out { display: none; } }
  `;
  document.head.appendChild(css);

  const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>';

  let el = null, dismissed = null;
  const hide = () => {
    if (!el) return;
    const old = el; el = null;
    document.documentElement.classList.remove('spu-on');
    old.classList.add('out');
    setTimeout(() => old.remove(), 220);
  };
  const show = v => {
    if (el && el.dataset.v === v.v) return;
    if (el) el.remove();
    el = document.createElement('div');
    el.className = 'spu';
    el.dataset.v = v.v;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', 'New save point reached: a new version of Savepoint is out. Load it');
    el.innerHTML = `<span class="spu-ic"><img src="${BASE}/assets/favicon.svg" alt=""></span>
      <span class="spu-t">New save point reached${nameOf(v) ? `<em>${nameOf(v)}</em>` : ''}</span>
      <span class="spu-go">Load</span>
      <button class="spu-x" type="button" aria-label="Dismiss">${X}</button>`;
    const go = () => { if (el.classList.contains('busy')) return; el.classList.add('busy'); window.spRefreshApp(v); };
    el.addEventListener('click', e => { if (e.target.closest('.spu-x')) { dismissed = v.v; hide(); } else go(); });
    el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); go(); } });
    document.body.appendChild(el);
    document.documentElement.classList.add('spu-on');
  };

  // Where a new version (or null: none) is announced, by the design that's on
  let waiting = null;
  const tell = v => {
    waiting = v;
    const on = pv() ? v : null;
    if (on) {
      hide();
      const n = nameOf(v);
      logo(['nw', 'apart'], 'New version', n ? `${n} · Load` : 'Load', null, `New version${n ? ` ${n}` : ''}: load it`);
    } else if (document.querySelector('.tnav .sp-brand.apart')) logo();
    window.spWaiting?.(on && { v: v.v, version: v.version, name: nameOf(v) });
    if (v && !on && dismissed !== v.v) show(v);
    if (!v) hide();
  };
  window.spWaitingNow = () => pv() && waiting ? { v: waiting.v, version: waiting.version, name: nameOf(waiting) } : null;
  let was = pv();
  new MutationObserver(() => { if (was !== pv()) { was = pv(); if (waiting) tell(waiting); } }).observe(root, { attributes: true, attributeFilter: ['class'] });   // the hub's switch

  let last = 0;
  const check = async () => {
    last = Date.now();
    const v = await latest();
    if (!v || !v.v) return;            // no version.json (local copy, older deploy): nothing to compare
    if (!mine) { store.set(mine = v.v); return; }   // first visit: what's loaded is current
    if (mine === v.v) { if (waiting) tell(null); return; }
    if (pv() && warmed !== v.v) await warm(v);
    if (waiting?.v !== v.v) tell(v);
  };

  setTimeout(check, 1500);   // after the page's own requests
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && Date.now() - last > 60 * 1000) check();
  });
  setInterval(() => { if (document.visibilityState === 'visible') check(); }, EVERY);
})();
