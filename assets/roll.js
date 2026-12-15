// Rolling numbers (ES module, no JSX). A headline number rolls from its previous value to the new
// one when what it counts changes (a period, platform or filter tap), the way a counter in a chat app
// ticks over; on a page's first load it simply shows. The previous value is kept per stat id in a
// module-level Map, so it survives the keyed remount that re-runs a tab's fade.
//   <Roll id="an:unlocks" value={n} fmt={fmtNum} />   React (h(Roll, {…}) in no-JSX modules)
//   rollText(el, from, to, fmt)                        plain DOM, for the hub
// seen: also roll on a page load when the value grew since the last visit on this device
// (localStorage sp:seen:<id>), e.g. new unlocks since the profile was last opened; otherwise still.
// Reduced motion: the final value, no roll.
import { createElement as h, useLayoutEffect, useRef } from 'react';

const last = new Map();
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = n => Math.round(n).toLocaleString('en-US');
const easeOut = k => 1 - Math.pow(1 - k, 3);

// Animate an element's text from one number to another; returns a cancel function
export function rollText(el, from, to, fmt = DEF, ms = 450) {
  if (!el) return () => {};
  if (from === to || reduced() || !Number.isFinite(from) || !Number.isFinite(to)) { el.textContent = fmt(to); return () => {}; }
  let raf = 0;
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / ms);
    el.textContent = fmt(k < 1 ? from + (to - from) * easeOut(k) : to);
    if (k < 1) raf = requestAnimationFrame(step);
  };
  el.textContent = fmt(from);
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

const readSeen = id => { try { const v = localStorage.getItem(`sp:seen:${id}`); return v == null ? null : +v; } catch { return null; } };
const writeSeen = (id, v) => { try { localStorage.setItem(`sp:seen:${id}`, String(v)); } catch { /* storage blocked */ } };

// The span's text is written only here (it has no React children), so a re-render mid-roll never
// snaps it to the end
export function Roll({ id, value, fmt = DEF, ms, seen = false, className, style }) {
  const ref = useRef(null);
  const shown = useRef(null);   // the number on screen now, for a roll interrupted by another
  const fmtRef = useRef(fmt);
  fmtRef.current = fmt;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || value == null || !Number.isFinite(+value)) { if (el) el.textContent = value ?? ''; return; }
    const to = +value;
    let from = shown.current ?? last.get(id);
    if (from == null && seen) { const s = readSeen(id); if (s != null && s < to) from = s; }
    last.set(id, to);
    if (seen) writeSeen(id, to);
    const f = n => { shown.current = n; return fmtRef.current(n); };
    return rollText(el, from ?? to, to, f, ms ?? (seen && shown.current == null ? 700 : 450));
  }, [id, value]);
  return h('span', { ref, className, style, 'aria-label': value == null ? undefined : fmt(+value) });
}
