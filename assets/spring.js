// Springs as CSS easing (ES module). A spring settles like a physical thing and, unlike a fixed
// curve, can start at the speed the finger left it: a quick flick finishes quickly, a slow drag
// eases in. spring() simulates one and samples it into a `linear()` easing plus its duration.
//   zeta   damping ratio: 1 = no overshoot (default), 0.9 = Material 3's standard springs
//   k      stiffness (mass 1): 700 ≈ M3 "default spatial", 1400 "fast", 300 "slow"
//   v0     starting speed in px/ms toward the target (from a gesture), with `distance` in px
//   clamp  never pass the target (a sheet or a tab page must not overshoot and show a gap)
// Browsers without linear() get the house curve at a fixed duration.
export const springOK = typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)');
const FALLBACK = 'cubic-bezier(0.2, 0.8, 0.3, 1)';

export function spring({ zeta = 1, k = 700, v0 = 0, distance = 0, clamp = false, maxMs = 600 } = {}) {
  if (!springOK) return { easing: FALLBACK, ms: 220 };
  const w = Math.sqrt(k), dt = 1 / 1000;
  let x = -1, v = distance > 0 ? Math.max(0, v0) * 1000 / distance : 0;   // progress units per second
  const pts = [0];
  let t = 0;
  for (; t < maxMs; t++) {
    const a = -k * x - 2 * zeta * w * v;
    v += a * dt; x += v * dt;
    if (Math.abs(x) < 0.001 && Math.abs(v) < 0.05) break;
    pts.push(clamp ? Math.min(1, 1 + x) : 1 + x);
  }
  const ms = Math.max(60, t);
  // ~36 evenly spaced samples are enough for a smooth curve
  const step = Math.max(1, Math.round(pts.length / 36));
  const out = [];
  for (let i = 0; i < pts.length; i += step) out.push(+pts[i].toFixed(4));
  out.push(1);
  return { easing: `linear(${out.join(', ')})`, ms };
}
