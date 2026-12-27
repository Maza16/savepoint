/**
 * The preview build's refresh (html.pv; the current design keeps the browser's own). Loaded by assets/mobile-nav.js on
 * every page with the nav, classic script, no dependencies.
 *
 * Phone: pulled down from the very top, the page follows the finger, the art it opens on stretches to fill the room above and
 * the app icon's three shards come together there; past PULL they form the save crystal and a release checks. Other pulls (an
 * open sheet, something that scrolls by itself, a sideways swipe between tabs) are left alone.
 * Everywhere: coming back to the page after a while checks quietly and says so only when something came in (on desktop the
 * shards of the top bar's logo part meanwhile).
 *   window.spCheck()  the Refresh button: the same check with a note on both
 *
 * What it checks: version.json (a new app: spRefreshApp, update-notice.js) and `now` in data/hub/nav.json (build-nav.js: last
 * change, unlocks, minutes) against the copy this page was drawn with. It never makes the platforms sync, it only fetches
 * what the pipelines have saved. New data reloads the page; before that sw.js is told to skip the browser's 10-minute cache.
 */
(function () {
  if (window.spCheck) return;   // loaded twice
  const BASE = (document.currentScript && document.currentScript.src || '').replace(/\/assets\/pull-refresh\.js.*$/, '');
  const root = document.documentElement;
  const PHONE = matchMedia('(max-width: 767px)'), STILL = matchMedia('(prefers-reduced-motion: reduce)');
  const pv = () => root.classList.contains('pv');
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  const PULL = 84;         // px the page is down when the crystal is whole and a release checks
  const HOLD = 104;        // px it rests at while checking
  const MIN = 700;         // the check shows at least this long, so the light crosses the crystal once
  const READ = 1300;       // how long the answer stays
  const AWAY = 5 * 60000;  // coming back to the page less than this after the last check doesn't ask again
  const WAIT = 8000;       // no answer by then is no connection
  const SHOWN = 10000;     // how long the note about new activity stays

  const SHARDS = [['c1', '50,12 62.4,30 37.6,30'], ['c2', '34.2,35 65.8,35 72,44 65.3,55 34.7,55 28,44'], ['c3', '37.8,60 62.2,60 50,80']];
  const COLOR = ['#e5b143', '#66c0f4', '#52b043'];
  let n = 0;
  // The save crystal; the light is a white band crossing behind the shards' outline (.spr-on)
  const crystal = () => { const id = `spr${++n}`; return `<svg class="spr-cr" viewBox="20 9 60 74" aria-hidden="true">${SHARDS.map(([c, p], i) => `<polygon class="${c}" points="${p}" fill="${COLOR[i]}"/>`).join('')}
    <clipPath id="${id}">${SHARDS.map(([, p]) => `<polygon points="${p}"/>`).join('')}</clipPath><g clip-path="url(#${id})"><polygon class="spr-li" points="0,0 16,0 -8,92 -24,92" fill="#fff"/></g></svg>`; };

  const css = document.createElement('style');
  css.textContent = `
    @media (max-width: 767px) { html.pv, html.pv body { overscroll-behavior-y: contain; } }
    .spr-cr { display: block; width: 45px; height: 56px; overflow: visible; } .spr-li { opacity: 0; }
    .spr-on .spr-li { opacity: .8; animation: spr-li 1000ms cubic-bezier(.45,0,.55,1) infinite; }
    @keyframes spr-li { from { transform: translateX(6px); } 70%, to { transform: translateX(106px); } }
    /* The room above the page while it's pulled down: a shade that goes on from the stage's own, and the crystal */
    .spr { position: absolute; left: 0; right: 0; top: 0; z-index: 1; pointer-events: none; }
    .spr-sh { position: absolute; left: 0; right: 0; top: 0; height: 1px; transform-origin: 0 0; background: linear-gradient(rgba(18,21,27,.62), rgba(18,21,27,var(--sh, .93))); }
    .spr-in { position: relative; height: ${HOLD}px; box-sizing: content-box; padding-top: env(safe-area-inset-top, 0px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; }
    .spr p { margin: 0; max-width: calc(100% - 32px); height: 17px; font: 13px/17px 'Segoe UI', Arial, sans-serif; color: #c6d4df; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: 0; transition: opacity 120ms ease-out; } .spr p.on { opacity: 1; }
    .spr b, .spn b { font-weight: 600; color: #66c0f4; }
    .spr-met .spr-cr { animation: spr-met 220ms ease-out; } @keyframes spr-met { 45% { transform: scale(1.16); } }
    /* The Refresh button's note, and what came in while a desktop tab was away */
    .spn { position: fixed; left: 50%; bottom: calc(20px + env(safe-area-inset-bottom, 0px)); z-index: 204; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; box-sizing: border-box; max-width: calc(100% - 32px); min-height: 46px; padding: 8px 16px 8px 14px; background: #12171f; border: 1px solid #2a475e; border-radius: 3px; box-shadow: 0 10px 28px rgba(0,0,0,.6); font: 14px/18px 'Segoe UI', Arial, sans-serif; color: #c6d4df; animation: spn-in .24s cubic-bezier(.2,.7,.3,1) backwards; }
    .spn .spr-cr { width: 23px; height: 28px; flex-shrink: 0; } .spn p { margin: 0; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .spn.out { animation: spn-out .18s ease-in forwards; }
    .spn button { flex-shrink: 0; margin: -8px -10px -8px 0; padding: 0 10px; height: 44px; border: 0; background: none; font: 600 14px 'Segoe UI', Arial, sans-serif; color: #66c0f4; cursor: pointer; transition: scale 120ms; } .spn button:active { scale: .94; } .spn button:focus-visible { outline: 2px solid #66c0f4; outline-offset: -4px; }
    @keyframes spn-in { from { opacity: 0; transform: translate(-50%, 14px); } } @keyframes spn-out { to { opacity: 0; transform: translate(-50%, 14px); } }
    @media (max-width: 767px) { .spn { bottom: calc(72px + env(safe-area-inset-bottom, 0px)); } }
    /* The logo in the top bar while it checks: the shards part and meet */
    .tnav .sp-brand.spr-part polygon { animation: spr-part 900ms cubic-bezier(.45,0,.55,1) infinite; } .sp-brand .c1 { --x: -9px; --y: -7px; } .sp-brand .c2 { --x: 10px; --y: 0px; } .sp-brand .c3 { --x: -7px; --y: 8px; }
    @keyframes spr-part { 50% { transform: translate(var(--x), var(--y)); } }
    @media (prefers-reduced-motion: reduce) {
      .spr-on .spr-li, .spr-met .spr-cr, .tnav .sp-brand.spr-part polygon { animation: none; } .spr-on .spr-li { opacity: 0; } .spn button:active { scale: none; }
      .spn { animation: motion-fade 150ms ease-out backwards; } .spn.out { animation: none; opacity: 0; transition: opacity 150ms; }
    }
  `;
  document.head.appendChild(css);

  // ── The check ──────────────────────────────────────────────────────────────
  // What this page was drawn with: asked for once its own requests are out, or by the first check
  let drawn = null, last = Date.now();
  const mine = () => drawn ??= Promise.resolve(window.spNav ? window.spNav() : null).then(d => d?.now ?? (drawn = null));
  const idle = () => { if (pv()) mine(); };
  if (document.readyState === 'complete') setTimeout(idle, 800); else addEventListener('load', () => setTimeout(idle, 800));

  const get = url => fetch(BASE + url, { cache: 'no-cache' });
  const time = t => { const d = new Date(t), today = new Date().toDateString() === d.toDateString(); return `${today ? '' : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} `}${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`; };
  const mins = m => m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`;
  const text = s => { const e = document.createElement('i'); e.textContent = s; return e.innerHTML; };

  // { kind: 'app', v } a new version · { kind: 'data' } new numbers · 'same' · 'off' no answer; html says it in a line
  const look = () => Promise.race([ask(), sleep(WAIT).then(() => ({ kind: 'off', html: 'No connection' }))]).then(r => { if (r.kind === 'off') last = 0; return r; });
  async function ask() {
    last = Date.now();
    const old = await mine();
    let nav = null, ver = null;
    try {
      const [a, b] = await Promise.all([get('/data/hub/nav.json'), fetch(`${BASE}/version.json`, { cache: 'no-store' }).catch(() => null)]);
      if (!navigator.onLine) throw 0;   // sw.js answers from its cache then
      nav = a.ok ? await a.json() : null;
      ver = b?.ok ? await b.json().catch(() => null) : null;
    } catch { return { kind: 'off', html: 'No connection' }; }
    let had = null; try { had = localStorage.getItem('sp:appVersion'); } catch { /* storage blocked */ }
    if (ver?.v && had && ver.v !== had) return { kind: 'app', v: ver, html: `<b>New version</b>${/^v[\d.]+$/.test(ver.version || '') ? ` · ${ver.version}` : ''}` };
    const now = nav?.now;
    if (!now) return { kind: 'off', html: 'Nothing to compare yet' };
    if (!old || now.at <= old.at) return { kind: 'same', html: `${old ? 'Up to date · last' : 'Last'} change ${time(now.at)}` };
    const un = now.un - old.un, min = now.min - old.min, on = g => g ? ` · ${text(g)}` : '';
    return { kind: 'data', html: un > 0 ? `<b>+${un} unlock${un === 1 ? '' : 's'}</b>${on(now.ug)}` : min > 0 ? `<b>+${mins(min)} played</b>${on(now.pg)}` : '<b>Numbers refreshed</b>' };
  }
  const load = r => {
    if (r.kind === 'app' && window.spRefreshApp) return window.spRefreshApp(r.v);
    navigator.serviceWorker?.controller?.postMessage('sp:fresh');
    // Not reload(): only a real navigation gets the fade between pages (motion.css). An address with a # wouldn't load again
    if (location.hash) location.reload(); else location.replace(location.href);
  };

  const part = on => document.querySelector('.tnav .sp-brand')?.classList.toggle('spr-part', on);
  // Runs `look` for at least one round of its animation
  const run = async () => { part(true); const [r] = await Promise.all([look(), sleep(STILL.matches ? 300 : 900)]); part(false); return r; };

  // ── The note ───────────────────────────────────────────────────────────────
  let note = null;
  const drop = () => { const e = note; if (!e) return; note = null; e.classList.add('out'); setTimeout(() => e.remove(), 200); };
  const say = (html, on) => {
    if (!note) { note = document.createElement('div'); note.className = 'spn'; note.setAttribute('role', 'status'); note.innerHTML = `${crystal()}<p></p>`; document.body.appendChild(note); }
    note.classList.toggle('spr-on', !!on);
    const p = document.createElement('p'); p.className = 'anim-fade'; p.innerHTML = html; note.querySelector('p').replaceWith(p);
  };

  let busy = false;
  window.spCheck = async function () {
    if (busy) return;
    busy = true;
    note?.querySelector('button')?.remove();
    say('Checking for new saves', true);
    const r = await run();
    say(r.html);
    await sleep(READ);
    if (r.kind === 'app' || r.kind === 'data') return load(r);
    drop(); busy = false;
  };

  // Back on the page after a while. Only new activity says anything; a new version has its own notice (update-notice.js)
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible' || !pv() || busy || Date.now() - last < AWAY) return;
    busy = true;
    const r = await run();
    busy = false;
    if (r.kind !== 'data' || document.querySelector('.spu')) return;
    say(r.html);
    const b = document.createElement('button'); b.type = 'button'; b.textContent = 'Show'; b.onclick = () => load(r);
    note.querySelector('button')?.remove(); note.appendChild(b);
    const mineNote = note; setTimeout(() => { if (note === mineNote && !busy && b.isConnected) drop(); }, SHOWN);
  });

  // ── The pull ───────────────────────────────────────────────────────────────
  const page = () => document.getElementById(document.getElementById('hub-preview') ? 'hub-preview' : 'root');
  let box = null, el = null, art = null, g = null, at = 0;
  const words = (html, on = true) => { const p = box.querySelector('p'); if (html != null) p.innerHTML = html; p.classList.toggle('on', on); };
  const open = () => {
    el = page(); drop();
    box = document.createElement('div'); box.className = 'spr'; box.setAttribute('role', 'status');
    box.innerHTML = `<div class="spr-sh"></div><div class="spr-in">${crystal()}<p></p></div>`;
    document.body.prepend(box);
    document.body.style.position ||= 'relative';
    el.style.position ||= 'relative';
    // The stage at the top of the page (preview-kit.js) and its pictures, which grow upwards from their own foot. Without
    // one, or with reduced motion, the room above stays plain
    const st = STILL.matches ? null : el.querySelector('.cp-stage'), top = st?.getBoundingClientRect().top;
    const pics = st && top < 8 ? [...st.children].filter(e => e.tagName === 'IMG' && e.offsetHeight) : [];
    art = pics.length ? { st, top, pics: pics.map(e => [e, e.offsetHeight]) } : null;
    if (art) {   // set once, only the scale changes while the finger moves
      Object.assign(st.style, { overflow: 'clip visible', boxShadow: `0 -200px 0 ${getComputedStyle(st).backgroundColor}` });
      pics.forEach(e => Object.assign(e.style, { transformOrigin: '50% 100%', willChange: 'scale' }));
    }
    box.firstChild.hidden = !art;
    box.style.setProperty('--sh', st?.classList.contains('hubst') ? .9 : st?.classList.contains('cl-st') ? .8 : .93);
  };
  const FROM = [[-30, -8], [34, 0], [-24, 12]];
  // The page `y` px down; the shards as far apart as the pull is short of whole
  const set = y => {
    y = at = Math.round(y * devicePixelRatio) / devicePixelRatio;   // whole pixels, or the seam shows as a line
    el.style.transform = y ? `translateY(${y}px)` : '';
    if (art) {
      const up = y + art.top;
      for (const [e, h] of art.pics) e.style.scale = (h + up) / h;
      box.firstChild.style.transform = `scaleY(${up})`;
    }
    const k = Math.min(1, y / PULL), left = (1 - k) ** 1.4;
    const cr = box.querySelector('.spr-cr');
    if (!STILL.matches) cr.querySelectorAll('polygon[class^=c]').forEach((s, i) => { s.style.transform = `translate(${FROM[i][0] * left}px, ${FROM[i][1] * left}px)`; });
    cr.style.opacity = .25 + .75 * k;
    // Its centre: the middle of the room, 39 (its place in the box, the words under it) from there to HOLD.
    // Its size: whatever fits, 56px tall when whole, 15 more with the shards apart
    const mid = Math.min(39, y / 2) + Math.max(0, y - HOLD) * .4;
    if (!STILL.matches) cr.style.scale = Math.min(1, mid * 1.88 / (56 + 15 * left));
    box.lastChild.style.transform = `translateY(${mid - 39}px)`;
  };
  const rest = () => {
    if (art) { art.st.style.overflow = art.st.style.boxShadow = ''; art.pics.forEach(([e]) => { e.style.scale = e.style.transformOrigin = e.style.willChange = ''; }); }
    box.remove(); box = el = art = null; busy = false;
  };
  // To `y` by itself: quick at first, no bounce
  const glide = (y, ms = 260) => new Promise(done => {
    if (STILL.matches || at === y) { set(y); return done(); }
    const a = at, t0 = performance.now();
    const step = t => { const k = Math.min(1, Math.max(0, t - t0) / ms); set(a + (y - a) * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); else done(); };
    requestAnimationFrame(step);
  });
  const close = async () => { words(null, false); await glide(0); rest(); };

  // Something open over the page, or a part under the finger that scrolls or takes input by itself
  const blocked = t => {
    if (getComputedStyle(root).overflowY === 'hidden' || document.querySelector('.mnav-popup.open, .sheet-root, .shr')) return true;
    for (let e = t; e && e !== document.body; e = e.parentElement) {
      if (e.matches?.('.mnav, .mnav-popup, .spu, .spn, input, textarea, select')) return true;
      if (e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return true;
    }
    return false;
  };
  document.addEventListener('touchstart', e => {
    g = null;
    if (busy || !pv() || !PHONE.matches || e.touches.length !== 1 || scrollY > 0 || blocked(e.target) || !page()) return;
    g = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, met: false };
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!g) return;
    if (e.touches.length !== 1) return end();
    const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (dy < 0 || scrollY > 0 || !e.cancelable) { g = null; return; }
      if (Math.abs(dx) < 8 && dy < 8) return;
      if (Math.abs(dx) > dy * 1.2) { g = null; return; }   // the tab swipe's own rule (tabs.js), so one of the two takes it
      g.on = busy = true; g.y0 = dy; open();
    }
    e.preventDefault();
    set(150 * (1 - Math.exp(-Math.max(0, dy - g.y0) / 200)));   // follows less and less
    const met = at >= PULL;
    if (met !== g.met) {
      g.met = met; box.classList.toggle('spr-met', met);
      if (met) try { navigator.vibrate?.(10); } catch { /* not allowed */ }
    }
  }, { passive: false });
  async function end() {
    const was = g; g = null;
    if (!was?.on) return;
    if (!was.met) return close();
    words('Checking for new saves'); box.classList.add('spr-on');
    const [r] = await Promise.all([look(), glide(HOLD), sleep(MIN)]);
    box.classList.remove('spr-on');
    words(r.html);
    await sleep(r.kind === 'data' || r.kind === 'app' ? 900 : READ);
    if (r.kind === 'data' || r.kind === 'app') return load(r);
    close();
  }
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { if (g?.on) g.met = false; end(); }, { passive: true });
})();
