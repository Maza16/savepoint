/**
 * The preview build's refresh (html.pv; the current design keeps the browser's own). Loaded by assets/mobile-nav.js on
 * every page with the nav, classic script, no dependencies.
 *
 * Phone: pulled down from the very top, the page follows the finger, the art it opens on stretches to fill the room above and
 * the app icon's three shards come together there; past PULL they form the save crystal and a release checks. Other pulls (an
 * open sheet, something that scrolls by itself, a sideways swipe between tabs) are left alone.
 * Everywhere: coming back to the page after a while checks quietly and says so only when something came in (on desktop the
 * shards of the top bar's logo part meanwhile).
 * A new version (update-notice.js, spWaiting) leaves the page resting a little lower, with a line above it: pulled down from
 * there, or on a tap, the shards join and it loads.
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
  const AJAR = 48;         // px the page rests down while a new version waits
  const MIN = 800;         // the check shows at least this long, so the light crosses the crystal once
  const READ = 1300;       // how long the answer stays
  const AWAY = 5 * 60000;  // coming back to the page less than this after the last check doesn't ask again
  const WAIT = 8000;       // no answer by then is no connection
  const UP = 300;          // how far the stage's shade goes on above the page
  const SHOWN = 10000;     // how long the note about new activity stays

  // The save crystal: a box per shard, cut to shape, so each is a layer the graphics chip moves by itself (as one SVG every
  // step was a repaint). The light is a band in each, crossing all three as one
  const SHARDS = [['c1', '50,12 62.4,30 37.6,30'], ['c2', '34.2,35 65.8,35 72,44 65.3,55 34.7,55 28,44'], ['c3', '37.8,60 62.2,60 50,80']];
  const COLOR = ['#e5b143', '#66c0f4', '#52b043'];
  const cutTo = pts => pts.split(' ').map(p => { const [x, y] = p.split(','); return `${((x - 20) / .6).toFixed(2)}% ${((y - 9) / .74).toFixed(2)}%`; }).join(', ');
  const crystal = () => `<span class="spr-cr" aria-hidden="true">${SHARDS.map(([c]) => `<i class="${c}"></i>`).join('')}</span>`;

  const css = document.createElement('style');
  css.textContent = `
    @media (max-width: 767px) { html.pv, html.pv body { overscroll-behavior-y: contain; } }
    .spr-cr { position: relative; display: block; width: 45px; height: 56px; }
    .spr-cr i { position: absolute; inset: 0; overflow: hidden; } ${SHARDS.map(([c, p], i) => `.spr-cr .${c} { background: ${COLOR[i]}; clip-path: polygon(${cutTo(p)}); }`).join(' ')}
    .spr-cr i::after { content: ''; position: absolute; top: 0; bottom: 0; left: 0; width: 44%; background: linear-gradient(100deg, transparent 12%, rgba(255,255,255,.9) 38%, rgba(255,255,255,.9) 58%, transparent 84%); transform: translateX(-110%); }
    /* Checking, a beat of 1.4s: the light crosses, then the shards part a little and meet */
    .spr-on .spr-cr i::after { animation: spr-li 1400ms cubic-bezier(.4,0,.3,1) infinite; }
    @keyframes spr-li { 55%, to { transform: translateX(240%); } }
    .spr-on .spr-cr .c1, .spr-on .spr-cr .c3 { animation: spr-beat 1400ms cubic-bezier(.45,0,.4,1) infinite; } .spr-on .c1 { --b: -9%; } .spr-on .c3 { --b: 9%; }
    @keyframes spr-beat { 0%, 48%, to { transform: none; } 72% { transform: translateY(var(--b)); } }
    /* Whole (a release checks), and something came in: a small jump with the light crossing once */
    .spr-met .spr-cr, .spr-ok .spr-cr { animation: spr-met 360ms cubic-bezier(.3,.6,.4,1); } @keyframes spr-met { 30% { transform: scale(1.2); } 66% { transform: scale(.96); } }
    .spr-met .spr-cr i::after, .spr-ok .spr-cr i::after { animation: spr-lit 460ms cubic-bezier(.4,0,.3,1); } @keyframes spr-lit { to { transform: translateX(240%); } }
    /* The room above the page while it's pulled down. The stage's art grows into it, its shade goes on above it (shadeUp) */
    .cp-stage[data-pull] { overflow: clip visible !important; clip-path: inset(-${UP}px 0 0 0); box-shadow: 0 -300px 0 var(--pull-bg); }
    .spr { position: absolute; left: 0; right: 0; top: 0; z-index: 1; height: ${HOLD}px; pointer-events: none; padding-top: env(safe-area-inset-top, 0px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 9px; box-sizing: content-box; }
    .spr-mv, .spr-mv i { will-change: transform; }
    .spr p { margin: 0; max-width: calc(100% - 32px); height: 17px; font: 13px/17px 'Segoe UI', Arial, sans-serif; color: #c6d4df; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* A new version waits: the crystal still in pieces and the line, one button */
    .spr-line { position: absolute; left: 0; right: 0; top: env(safe-area-inset-top, 0px); width: 100%; height: ${AJAR}px; padding: 0 0 0 34px; display: flex; align-items: center; justify-content: center; gap: 8px; border: 0; background: none; font: 14px/18px 'Segoe UI', Arial, sans-serif; color: #c6d4df; white-space: nowrap; pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent; }
    .spr .spr-line b { color: #fff; } .spr-line em { font-style: normal; font-weight: 600; color: #66c0f4; } .spr-line svg { color: #66c0f4; flex-shrink: 0; } .spr-line:active > * { opacity: .6; } .spr-line:focus-visible { outline: 2px solid #66c0f4; outline-offset: -4px; }
    @media (max-width: 379px) { .spr-line { font-size: 13px; gap: 6px; } }
    .spr b, .spn b { font-weight: 600; color: #66c0f4; }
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
      .spr-cr, .spr-cr i, .spr-cr i::after, .tnav .sp-brand.spr-part polygon { animation: none !important; } .spn button:active { scale: none; }
      .spn { animation: motion-fade 150ms ease-out backwards; } .spn.out { animation: none; opacity: 0; transition: opacity 150ms; }
    }
  `;
  document.head.appendChild(css);

  // ── The check ──────────────────────────────────────────────────────────────
  // What this page was drawn with: asked for once its own requests are out, or by the first check
  let drawn = null, last = Date.now();
  const mine = () => drawn ??= Promise.resolve(window.spNav ? window.spNav() : null).then(d => d?.now ?? (drawn = null));
  let springs = null;   // assets/spring.js, there before the first pull
  const idle = () => { if (!pv()) return; mine(); import(BASE + '/assets/spring.js').then(m => { springs = m.spring; }, () => {}); };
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
  let box = null, el = null, art = null, g = null, at = 0, moving = null;
  let fresh = null, ajar = false;   // the new version that waits (see its part below), the page resting at AJAR for it
  const words = html => {
    const p = document.createElement('p'); p.innerHTML = html; box.querySelector('p').replaceWith(p);
    p.animate([{ opacity: 0, transform: STILL.matches ? 'none' : 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: STILL.matches ? 150 : 240, easing: 'cubic-bezier(.2,.7,.3,1)' });
  };
  // A blurred picture is blurred again on every step it's scaled, so a still copy of it stands in, blurred once
  const still = img => {
    const c = document.createElement('canvas'), x = c.getContext('2d'), q = .4, w = img.offsetWidth, h = img.offsetHeight;
    if (!x || !('filter' in x) || !img.complete || !img.naturalWidth) return img;
    c.width = w * q; c.height = h * q;
    x.filter = getComputedStyle(img).filter.replace(/([\d.]+)px/g, (_, n) => `${n * q}px`);
    const f = Math.max(w / img.naturalWidth, h / img.naturalHeight) * q, dw = img.naturalWidth * f, dh = img.naturalHeight * f;
    x.drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    c.style.cssText = `position:absolute;left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${w}px;height:${h}px`;
    img.after(c); img.style.visibility = 'hidden';
    return c;
  };
  // The stage's shade drawn UP px taller, as one piece: two pieces meeting at the page's edge show a line there on every step
  // that isn't a whole pixel. Its first gradient (dark at the top) goes on upwards and lightens, the others keep their place
  const shadeUp = (e, h) => {
    const [first, ...others] = getComputedStyle(e).backgroundImage.split(/,\s*(?=linear-gradient)/), m = first.match(/^linear-gradient\((?:180deg,\s*)?(rgba?\([^)]*\)),\s*(.+)\)$/);
    if (!m) return;
    const down = m[2].replace(/(-?[\d.]+)px/g, (_, n) => `${+n + UP}px`);
    e.style.top = `${-UP}px`;
    e.style.setProperty('background', [`linear-gradient(rgba(18,21,27,.62) ${UP - 110}px, ${m[1]} ${UP}px, ${down})`, ...others.map(o => `${o} 0 100% / 100% ${h}px no-repeat`)].join(', '), 'important');
  };
  const open = () => {
    el = page(); drop();
    box = document.createElement('div'); box.className = 'spr'; box.setAttribute('role', 'status');
    box.innerHTML = `<div class="spr-mv">${crystal()}</div><p></p>`;
    document.body.prepend(box);
    document.body.style.position ||= 'relative';
    el.style.position ||= 'relative';
    el.style.willChange = 'transform';   // a layer of its own: without it every step repaints the page
    if (fresh) line();
    dress();
  };
  // The stage at the top of the page (preview-kit.js) and its picture, which grows upwards from its own foot. Without one, or
  // with reduced motion (unless the page rests down for a new version), the room above stays plain
  const stage = () => STILL.matches && !fresh ? null : el.querySelector('.cp-stage'), shown = st => [...st.children].filter(e => e.tagName === 'IMG' && e.offsetHeight);
  const dress = () => {
    const st = stage(), top = st && st.getBoundingClientRect().top - el.getBoundingClientRect().top;
    if (!st || top >= 8) return;
    const all = shown(st), sharp = all.filter(e => !e.classList.contains('cp-blur'));
    const pics = sharp.length ? sharp : all.map(still);   // behind a sharp one the blurred one can't be seen
    if (!pics.length) return;
    const shade = st.querySelector(':scope > .cp-shade');
    art = { st, top, all, shade, pics: pics.map(e => [e, e.offsetHeight]) };
    if (shade) shadeUp(shade, st.offsetHeight);
    st.style.setProperty('--pull-bg', getComputedStyle(st).backgroundColor);
    st.dataset.pull = '';
    pics.forEach(e => Object.assign(e.style, { transformOrigin: '50% 100%', willChange: 'transform' }));
  };
  const undress = () => {
    if (!art) return;
    if (art.shade) art.shade.style.top = art.shade.style.background = '';
    delete art.st.dataset.pull; art.st.style.removeProperty('--pull-bg');
    art.pics.forEach(([e]) => { if (e.tagName === 'CANVAS') e.remove(); else e.style.transform = e.style.transformOrigin = e.style.willChange = ''; });
    art.all.forEach(e => { e.style.visibility = ''; });
    art = null;
  };
  const rest = () => {
    undress();
    el.style.transform = el.style.willChange = '';
    box.remove(); box = el = null; at = 0; busy = false;
  };
  // Where everything is with the page `y` px down: [element, transform, opacity]. The shards arrive one after another, gold
  // first and the blue one last, whole at PULL
  const FROM = [[-30, -8], [34, 0], [-24, 12]], WHEN = [[0, .7], [.22, 1], [.1, .86]];
  const pose = y => {
    const k = Math.min(1, y / PULL), left = WHEN.map(([a, b]) => (1 - Math.min(1, Math.max(0, (k - a) / (b - a)))) ** 1.5 * (fresh ? .42 : 1));
    // With a new version waiting the crystal stands left of the line at AJAR and goes to its place in the middle from there
    const q = fresh ? Math.min(1, Math.max(0, (y - AJAR) / (PULL - AJAR))) : 1, ln = fresh && box.querySelector('.spr-line');
    // The crystal's centre: the middle of the room, 39 (its place in the box, the words under it) from there to HOLD.
    // Its size: whatever fits, 56px tall when whole, 15 more with the shards apart
    const mid = Math.min(39, y / 2) + Math.max(0, y - HOLD) * .4, size = Math.min(1, mid * (1.5 + .38 * q) / (56 + 15 * Math.max(...left)));
    const out = [[el, `translate3d(0, ${y}px, 0)`]];
    if (art) for (const [e, h] of art.pics) out.push([e, `scale(${((h + y + art.top) / h).toFixed(5)})`]);
    const mv = box.firstChild;
    if (ln) out.push([ln, 'none', Math.min(1, y / AJAR) * Math.max(0, 1 - q * 2)]);
    if (STILL.matches) out.push([mv, fresh ? `translate(${(-fresh.dx * (1 - q)).toFixed(2)}px, ${(mid - 39).toFixed(2)}px) scale(${size.toFixed(4)})` : 'none', fresh ? 1 : k]);
    else {
      out.push([mv, `translate(${fresh ? (-fresh.dx * (1 - q)).toFixed(2) : 0}px, ${(mid - 39).toFixed(2)}px) scale(${size.toFixed(4)})`, fresh ? 1 : .25 + .75 * k]);
      mv.querySelectorAll('i').forEach((s, i) => out.push([s, `translate(${(FROM[i][0] * left[i]).toFixed(2)}px, ${(FROM[i][1] * left[i]).toFixed(2)}px)`]));
    }
    return out;
  };
  // On whole pixels: at a fraction the stage's shade and its part above would show their seam as a line
  const set = y => { y = at = Math.round(y * devicePixelRatio) / devicePixelRatio; for (const [e, t, o] of pose(y)) { e.style.transform = t; if (o != null) e.style.opacity = o; } };
  // To `y` by itself, on a spring that starts at the finger's speed (`v`, px/ms towards it). Handed to the browser whole, so
  // it runs on even while the page is busy. False when a finger took over on the way
  const glide = async (y, v = 0, soft) => {
    if (STILL.matches || at === y) { set(y); return true; }
    const a = pose(at), sp = springs ? springs({ zeta: soft ? .8 : 1, k: soft ? 320 : 380, v0: Math.max(0, v), distance: Math.abs(at - y), clamp: !soft, maxMs: 700 }) : { easing: 'cubic-bezier(.2,.8,.3,1)', ms: 340 };
    set(y);
    const b = pose(y), run = moving = a.flatMap(([e, t, o], i) => {   // what stays as it is gets no animation: it would keep the browser from moving that part's next one by itself
      const from = {}, to = {};
      if (t !== b[i][1]) { from.transform = t; to.transform = b[i][1]; }
      if (o !== b[i][2]) { from.opacity = o; to.opacity = b[i][2]; }
      return Object.keys(from).length ? [e.animate([from, to], { duration: sp.ms, easing: sp.easing })] : [];
    });
    try { await Promise.all(run.map(x => x.finished)); } catch { return false; }
    if (moving === run) moving = null;
    return true;
  };
  // Back up; the page can be caught again on the way
  let closing = false;
  const close = async (v, shut) => {
    closing = true;
    if (fresh && !shut) { if (!await glide(AJAR, v, true)) return false; closing = false; settle(); return true; }
    box.querySelector('p').animate([{ opacity: 0 }], { duration: 110, fill: 'forwards' });
    if (await glide(0, v)) { closing = false; rest(); return true; }
    return false;
  };

  // ── A new version waits ────────────────────────────────────────────────────
  // At rest the room is the page's own padding, not a transform: under one, everything fixed (a game's sheet) would hang on the
  // page instead of the screen. A pull lifts it back
  const settle = () => { ajar = true; busy = false; at = AJAR; document.body.style.paddingTop = `${AJAR}px`; el.style.transform = el.style.willChange = ''; seen.observe(el, { childList: true, subtree: true }); };
  const lift = () => { ajar = false; seen.disconnect(); document.body.style.paddingTop = ''; el.style.willChange = 'transform'; set(AJAR); };
  // Another game's picture on the stage, or another tab's stage: it reaches into the room as well
  let soon = 0;
  const seen = new MutationObserver(() => { soon ||= requestAnimationFrame(() => {
    soon = 0; if (!ajar) return;
    const st = stage(), now = st ? shown(st) : [];
    if (st === (art?.st ?? null) && now.length === (art?.all.length ?? 0) && now.every((e, i) => e === art.all[i])) return;
    undress(); dress();
    if (art) for (const [e, h] of art.pics) e.style.transform = `scale(${((h + AJAR + art.top) / h).toFixed(5)})`;
  }); });
  const line = () => {
    const l = document.createElement('button'); l.type = 'button'; l.className = 'spr-line'; l.style.opacity = 0;
    l.innerHTML = `<b>New version</b>${fresh.name ? `<em>${fresh.name}</em>` : ''}<span>Pull down to load</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 4 6 6 6-6M6 13l6 6 6-6"/></svg>`;
    l.onclick = () => { if (ajar && !busy) { busy = true; lift(); check(0); } };   // the same without a pull
    box.appendChild(l);
    const c = l.children; fresh.dx = (c[c.length - 1].getBoundingClientRect().right - c[0].getBoundingClientRect().left) / 2 + 7;
  };
  // Opens the room once nobody is in the middle of something: no finger down, nothing open, not scrolling. Further down the page
  // it opens out of sight and what's on screen stays where it is
  let finger = false, scrolled = 0, again = 0;
  addEventListener('scroll', () => { scrolled = Date.now(); }, { passive: true });
  for (const t of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(t, e => { finger = e.touches.length > 0; }, { passive: true, capture: true });
  const makeRoom = () => {
    clearTimeout(again);
    if (!fresh || ajar || !PHONE.matches || !pv() || !page()) return;
    if (busy || finger || document.hidden || Date.now() - scrolled < 400 || blocked(document.body)) { again = setTimeout(makeRoom, 500); return; }
    busy = true; open();
    if (scrollY > 0 || STILL.matches) {
      const y = el.getBoundingClientRect().top;
      set(AJAR); settle();
      if (scrollY > 0) scrollBy({ top: el.getBoundingClientRect().top - y, behavior: 'instant' });
      else box.animate([{ opacity: 0 }, { opacity: 1 }], 150);
      return;
    }
    set(0); closing = true;
    glide(AJAR, .3, true).then(ok => { if (ok) { closing = false; settle(); } });
  };
  // { v, version, name } from update-notice.js, null when there's none any more
  window.spWaiting = v => {
    if (!v) { if (ajar) { document.body.style.paddingTop = ''; ajar = false; seen.disconnect(); rest(); } fresh = null; return; }
    const old = fresh; fresh = { ...v, dx: old?.dx ?? 0 };
    if (old && box?.querySelector('.spr-line em')) box.querySelector('.spr-line em').textContent = v.name;
    makeRoom();
  };
  PHONE.addEventListener('change', () => { if (PHONE.matches) makeRoom(); else if (ajar) { const f = fresh; window.spWaiting(null); fresh = f; } });
  setTimeout(() => { const v = window.spWaitingNow?.(); if (v && !fresh) window.spWaiting(v); }, 0);   // the notice was there first

  // How far the page follows a finger that went `x`: iOS's own curve, about half at first and less and less
  const far = x => { const d = innerHeight; return .55 * x * d / (d + .55 * x); }, back = y => { const d = innerHeight; return y * d / (.55 * (d - y)); };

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
    if (closing && moving && e.touches.length === 1) {   // caught on its way back
      const y = new DOMMatrixReadOnly(getComputedStyle(el).transform).f;
      closing = false; moving.forEach(a => a.cancel()); moving = null; set(y); box.querySelector('p').replaceWith(document.createElement('p'));
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, y0: -back(y), on: true, met: false, want: y, seen: [] };
      return;
    }
    if (busy || !pv() || !PHONE.matches || e.touches.length !== 1 || scrollY > 0 || blocked(e.target) || !page()) return;
    g = { x: e.touches[0].clientX, y: e.touches[0].clientY, on: false, met: false, want: 0, seen: [] };
  }, { passive: true });
  let frame = 0;
  document.addEventListener('touchmove', e => {
    if (!g) return;
    if (e.touches.length !== 1) return end();
    const dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
    if (!g.on) {
      if (dy < 0 || scrollY > 0 || !e.cancelable) { g = null; return; }
      if (Math.abs(dx) < 8 && dy < 8) return;
      if (Math.abs(dx) > dy * 1.2) { g = null; return; }   // the tab swipe's own rule (tabs.js), so one of the two takes it
      g.on = busy = true; g.y0 = dy;
      if (ajar) { g.y0 -= back(AJAR); lift(); } else open();
    }
    e.preventDefault();
    g.want = far(Math.max(0, dy - g.y0));
    g.seen.push([e.timeStamp, g.want]); if (g.seen.length > 6) g.seen.shift();
    frame ||= requestAnimationFrame(() => { frame = 0; if (g) set(g.want); });   // once a frame, however often the finger reports
    const met = g.want >= PULL;
    if (met !== g.met) {
      g.met = met; box.classList.toggle('spr-met', met);
      if (met) try { navigator.vibrate?.(10); } catch { /* not allowed */ }
    }
  }, { passive: false });
  async function end(e) {
    const was = g; g = null;
    if (!was?.on) return;
    cancelAnimationFrame(frame); frame = 0; set(was.want);
    // The finger's speed over its last moves, px/ms downwards; none if it rested before letting go
    const [t0, y0] = was.seen[0] ?? [0, 0], [t1, y1] = was.seen.at(-1) ?? [0, 0], v = t1 > t0 && (e?.timeStamp ?? t1) - t1 < 60 ? (y1 - y0) / (t1 - t0) : 0;
    if (!was.met) return close(-v);
    check(v);
  }
  // Down at HOLD while it checks, the answer, back up, and what's new loads. A new version that waits needs no question
  async function check(v) {
    const app = fresh;
    box.classList.remove('spr-met'); box.classList.add('spr-on'); words(app ? 'Loading the new version' : 'Checking for new saves');
    const [r] = await Promise.all([app ? { kind: 'app', v: app } : look(), glide(HOLD, at > HOLD ? -v : v, true), sleep(MIN)]);
    // The beat ends where it is instead of jumping back
    const shards = [...box.querySelectorAll('i')], now = shards.map(s => getComputedStyle(s).transform), neu = r.kind === 'data' || r.kind === 'app';
    box.classList.remove('spr-on'); if (neu) box.classList.add('spr-ok');
    if (!STILL.matches) shards.forEach((s, i) => now[i] !== 'none' && s.animate([{ transform: now[i] }, { transform: 'none' }], { duration: 200, easing: 'ease-out' }));
    if (!app) words(r.html);
    await sleep(app ? 420 : neu ? 1000 : READ);
    if (await close(0, neu) && neu) load(r);   // back in place first, so the new page fades in over the same picture
  }
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', () => { if (g?.on) g.met = false; end(); }, { passive: true });
})();
