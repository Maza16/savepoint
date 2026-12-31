// The one sound switch and the one sound card of the Memory Card: the start-up (start.js) and the page (mc.js) both go through here.
// Off until somebody taps for it, then kept on this device (mc:sound). sound.js makes the sounds and is only loaded once they are wanted.
// A browser may refuse sound before the first tap on the page: then the switch shows off, and the next tap anywhere turns it on
window.MCAudio = (() => {
'use strict';
const REST = 20000, LATE = 150; // ms without a sound before the sound card is let go; how late a sound may still start whole
let ctx = null, file = null, blocked = false, idle = 0; const live = new Set(), seen = new Set();
const wants = v => { try { if (v != null) localStorage['mc:sound'] = v ? 1 : 0; return localStorage['mc:sound'] === '1'; } catch { return !!v; } };
const load = () => file ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = `${window.MC.base}memory-card/next/sound.js`; s.onload = ok; s.onerror = () => { file = null; no(); }; document.head.append(s); });
const on = () => wants() && !blocked, tell = () => seen.forEach(f => f(on()));
const rest = () => { clearTimeout(idle); idle = setTimeout(() => ctx?.suspend().catch(() => {}), REST); };
// true once sounds can be heard
const open = async (ms = 700) => { try { const A = window.AudioContext || window.webkitAudioContext; if (!A) return false; ctx ??= new A(); if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), new Promise(r => setTimeout(r, ms))]); await load(); blocked = ctx.state !== 'running'; } catch { blocked = true; } tell(); if (!blocked) rest(); return !blocked; };
// list: [[ms, name, …]], from: ms already gone. Returns what stops it
const play = (list, from = 0) => { rest(); return window.MCSound.play(ctx, list, from); };
const join = c => { const gone = performance.now() - c.at; c.stop?.(); c.stop = play(c.list, gone < LATE ? 0 : gone); };
// The page's sounds: starts a list now, or lets it join in where the picture is by then when sound comes on in the middle of it
const cue = list => { const c = { list, at: performance.now(), stop: null }; live.add(c); const drop = () => { live.delete(c); c.stop?.(); };
    setTimeout(() => live.delete(c), Math.max(...list.map(l => l[0])) + 400);
    if (on() && ctx?.state === 'running' && window.MCSound) join(c); else if (wants()) open().then(yes => yes && wants() && live.has(c) && !c.stop && join(c)); return drop; };
const set = async v => { wants(v); if (!v) { live.forEach(c => { c.stop?.(); c.stop = null; }); tell(); return false; } blocked = false; tell(); const yes = await open(1200); if (yes && wants()) live.forEach(c => c.stop || join(c)); return yes; };
// a tap wakes a sound card that rests, or one the browser held back until now
['pointerdown', 'pointerup', 'keydown'].forEach(t => addEventListener(t, () => { if (wants() && ctx?.state !== 'running') open(); }, { capture: true, passive: true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend().catch(() => {}); });
return { wants, on, set, open, play, cue, watch: f => { seen.add(f); f(on()); } };
})();
