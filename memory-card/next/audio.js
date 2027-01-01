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
let songs = 0; const rest = () => { clearTimeout(idle); idle = setTimeout(() => { if (!songs) ctx?.suspend().catch(() => {}); }, REST); }; // not while the recap's music plays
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
document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend().catch(() => {}); else if (songs && wants()) ctx?.resume().catch(() => {}); });
// The recap's music (music.js), written part by part in a worker. tune(q) → that part, kept while its year is the one being played; song(part, from) plays it from
// so many seconds in: at() = where it is now (null while the sound card stands still), stop(seconds to fade)
let maker = null, job = 0, year = null; const jobs = new Map(), kept = new Map();
const tune = q => { const y = `${q.who}·${q.year}`; if (y !== year) { year = y; kept.clear(); } if (kept.has(q.only)) return kept.get(q.only);
    const p = new Promise((ok, no) => { if (!maker) { maker = new Worker(`${window.MC.base}memory-card/next/music.js`); maker.onmessage = e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); e.data.error ? j?.no(new Error(e.data.error)) : j?.ok(e.data); }; maker.onerror = () => { jobs.forEach(j => j.no(new Error('music'))); jobs.clear(); maker = null; }; } const id = ++job; jobs.set(id, { ok, no }); maker.postMessage({ id, q }); });
    kept.set(q.only, p); p.catch(() => kept.get(q.only) === p && kept.delete(q.only)); return p; };
const song = (r, from) => { if (!r.buf) { r.buf = ctx.createBuffer(2, r.L.length, r.rate); r.buf.copyToChannel(r.L, 0); r.buf.copyToChannel(r.R, 1); r.L = r.R = null; r.len = r.buf.duration; } const s = ctx.createBufferSource(), g = ctx.createGain(), t0 = ctx.currentTime, late = ctx.outputLatency || ctx.baseLatency || 0; let run = true;
    s.buffer = r.buf; g.gain.setValueAtTime(from > .1 ? 0 : .8, t0); g.gain.linearRampToValueAtTime(.8, t0 + .12); s.connect(g).connect(ctx.destination); s.start(t0, Math.min(from, r.len)); songs++; s.onended = () => { if (!run) return; run = false; songs--; g.disconnect(); rest(); };
    return { at: () => run && ctx.state === 'running' ? ctx.currentTime - t0 + from - late : null, stop: (d = .05) => { if (!run) return; const t = ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, d / 3); s.stop(t + d * 1.5); } }; };
return { wants, on, set, open, play, cue, tune, song, watch: f => { seen.add(f); f(on()); return () => seen.delete(f); } };
})();
