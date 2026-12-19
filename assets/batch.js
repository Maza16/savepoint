// Long lists in batches (ES module, no JSX; .bmeter in ui.css). A list shows its first `size` items, then a
// meter ("40 of 977" and a bar) that is also the scroll sentinel: when it comes within reach, the next batch
// renders. Used by the RA Watchlist, the profile Progress tabs and the Series page, where rendering every
// row made pages up to 65 phone screens long.
//
//   const [limit, more] = useBatch(`${filter}-${sort}`, 40);   // back to one batch when the key changes
//   items.slice(0, limit).map((x, i) => row(x, batchCls(i, 40)))
//   h(BatchMeter, { shown, total, onMore: more })
import { createElement as h, useState, useEffect, useRef } from 'react';

export function useBatch(key, size = 40) {
  const [s, set] = useState({ key, n: size });
  const n = s.key === key ? s.n : size;
  const more = () => set(p => ({ key, n: (p.key === key ? p.n : size) + size }));
  return [n, more];
}

// Items past the first batch mount later, under the reader's thumb: they fade in (the first batch fades with
// its container). Keyed by position, so call it with the item's index in the full list.
export const batchCls = (i, size = 40) => (i >= size ? 'anim-fade' : '');

// The meter. Watches itself while there is more; a new observer after every batch fires at once if the
// meter is still within reach (a fast fling), so it keeps loading until it's out of range.
export function BatchMeter({ shown, total, onMore, margin = 600 }) {
  const ref = useRef(null);
  const left = total - shown;
  useEffect(() => {
    if (!ref.current || left <= 0 || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(e => { if (e[0].isIntersecting) onMore(); }, { rootMargin: `${margin}px 0px` });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [shown, total]);
  if (left <= 0) return null;
  return h('div', { ref, className: 'bmeter', role: 'status' },
    h('div', { className: 'bar' }, h('i', { style: { width: `${Math.max(2, Math.min(100, shown / total * 100)).toFixed(1)}%` } })),
    h('span', null, h('b', null, shown.toLocaleString()), ` of ${total.toLocaleString()}`));
}
