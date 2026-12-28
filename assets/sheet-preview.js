// The header of every game and series sheet in the preview build ("game first"; ES module, no JSX; styles .sv-* in preview.css):
// the game's key art sharp behind its logo or name, then its numbers on the sheet's ground, the bar and the meters.
// SheetHead (sheet.js) loads this file only while the Preview switch is on, and keeps the outer element (it's what a drag closes).
//   pv: { p, id, name?, icon? } a game · { games: [{ p, id, name?, icon? }] } a series: the first of them with key art stands for it
import { createElement as h, Fragment, cloneElement, isValidElement, useState, useRef, useEffect } from 'react';
import { ROOT, pvGame, artOf, useLogo, useAsync, gone } from './preview-kit.js';

const OUT = { ra: 'RetroAchievements', steam: 'Store page', xbox: 'Xbox.com' }, NAME = { ra: 'RA', steam: 'Steam', xbox: 'Xbox' };
// soon(g): a series' candidate, before its full picture is in (that can take seconds), so its small copy shows meanwhile
const face = async (pv, soon) => {
  if (!pv.games) return pvGame(pv.p, pv.id, pv);
  let first = null;
  for (const x of pv.games.slice(0, 5)) { const g = await pvGame(x.p, x.id, x); first ??= g; if (g.hero) soon(g); if (!(await artOf(g)).flat) return g; }
  return first;
};
// Art fades in once it has loaded, and never while the panel still slides up (.settled, sheet.js: it blinked on Android). The mark
// is an attribute React doesn't know: as a class it was lost with the next className React wrote, and a cached picture stayed hidden
const show = e => { e.currentTarget.dataset.ok = ''; }, shown = el => { if (el?.complete && el.naturalWidth) el.dataset.ok = ''; };

// The header shrinks to a slim bar as the sheet scrolls (preview.css): .sv-top pins with its last --mb px in view, --th is its height.
// data-mini on the panel: it's down to the bar; data-y on the body: it has scrolled at all (attributes: React rewrites the classes)
function useShrink(ref) {
  useEffect(() => {
    const top = ref.current, body = top.closest('.sheet-body'), panel = body?.parentElement, bar = top.querySelector('.sv-mb'); if (!body) return;
    let y = 0;
    const scroll = () => { y = body.scrollTop; body.toggleAttribute('data-y', y > 0); panel.toggleAttribute('data-mini', y > (top.offsetHeight - bar.offsetHeight) * .8); };
    const ro = new ResizeObserver(() => body.style.setProperty('--th', `${top.offsetHeight}px`));
    // A filter or another sub-series replaces the list: with the filters pinned it starts right under them, however short it is
    const has = (l, c) => [...l].some(n => n.classList?.contains(c));
    const mo = new MutationObserver(ms => {
      if (!ms.some(m => has(m.removedNodes, 'sheet-scroll')) || !ms.some(m => has(m.addedNodes, 'sheet-scroll'))) return;
      const list = body.querySelector('.sheet-scroll'), row = list.previousElementSibling, over = bar.offsetHeight + (row.classList.contains('sv') ? 0 : row.offsetHeight);
      if (y < list.offsetTop - over - 1) return;
      list.style.minHeight = `${body.clientHeight - over}px`; body.scrollTop = list.offsetTop - over;
    });
    ro.observe(top); body.addEventListener('scroll', scroll, { passive: true }); mo.observe(body, { childList: true });
    return () => { ro.disconnect(); body.removeEventListener('scroll', scroll); mo.disconnect(); };
  }, []);
}
// The slim bar: icon, name, %, count, status and the progress along the bottom edge. Steam's icons are 32px, so its cover, cropped
function Slim({ g, title, sub, tags, stats, bar, series }) {
  const [bad, setBad] = useState(false), name = isValidElement(title) && title.type === 'a' ? title.props.children : title, st = stats[0], icon = g && (g.p === 'ra' || bad ? g.icon : g.cover ?? g.icon);
  return h('div', { className: 'sv-mb', 'aria-hidden': true },
    icon ? h('img', { key: icon, src: icon, alt: '', className: 'i', onError: bad ? gone : () => setBad(true) }) : h('span', { className: 'i' }),
    h('div', { className: 'm' }, h('b', null, name), h('small', null,
      bar ? h(Fragment, null, h('b', { style: { color: bar.color } }, `${Math.floor(bar.pct)}%`), st?.value != null && h('span', null, st.value, st.total != null && ` / ${st.total}`), !series && tags.find(t => ['m', 'b', 'd', 'p'].includes(t.key))) : tags[0],
      sub && h('em', null, sub))),
    bar && h('span', { className: 'l' }, bar.pct >= 1 && h('i', { style: { width: `${Math.min(100, bar.pct)}%`, background: bar.color } })));
}

export function SheetStage({ pv, title, sub, meta, tags, stats, bar, more, meters, fade }) {
  const topRef = useRef(null); useShrink(topRef);
  const series = !!pv.games, key = series ? pv.games.slice(0, 5).map(x => `${x.p}:${x.id}`).join() : `${pv.p}:${pv.id}`;
  // A game with no file of its own (never played, want to play) gets its icon from the sheet, which may learn it later
  const [soon, setSoon] = useState(null), got = useAsync(key, () => face(pv, g => setSoon({ key, g }))), g = got && !got.icon && pv.icon ? { ...got, icon: pv.icon } : got ?? (soon?.key === key ? soon.g : undefined), art = useAsync(got ? key : null, () => artOf(g)), logos = !series && pv.p !== 'xbox';
  const logo = useLogo(key, logos, !!g, g, 1500);
  const flat = art?.flat, H = Math.min(270, Math.max(190, innerHeight * .29)), W = Math.min(576, document.documentElement.clientWidth || 450);
  const pos = art?.focus ? art.focus(W / H) : art?.pos ?? '50%', back = g && (flat || !g.hero ? g.shot || g.banner || g.icon : g.strip || g.banner);
  // The logo, or a Steam banner standing in for the key art (it carries the name), keeps the title's link
  const pic = logo ? h('img', { src: logo.src, alt: g.name, className: 'sv-logo' }) : flat && !series && g.p === 'steam' ? h('img', { src: g.banner, alt: g.name, className: 'sv-bn', onError: gone }) : null;
  const words = pic ? (isValidElement(title) && title.type === 'a' ? cloneElement(title, { className: 'sv-l' }, pic) : pic) : logo === undefined ? h('span', { className: 'sv-ph' }) : h('span', { className: 'sv-t' }, title);
  const href = isValidElement(title) && title.props.href, line = meta.length || series || !href ? meta : [h('span', { className: 'sv-p' }, h('img', { src: `${ROOT}assets/icon-${pv.p}.png`, alt: '' }), NAME[pv.p]), h('a', { href, target: '_blank', rel: 'noreferrer' }, OUT[pv.p])];
  const pct = bar && Math.floor(bar.pct);
  return h(Fragment, null,
    h('div', { ref: topRef, className: 'sv-top' },
      back && h('img', { key: back, src: back, alt: '', ref: shown, onLoad: show, onError: gone, className: `sv-b${g.p === 'ra' && (flat || !g.hero) ? ' px' : ''}${art && !flat && !art.cors ? ' cl' : ''}`, style: art && !flat && !art.cors ? { objectPosition: `${pos} 20%` } : undefined }),
      art && !flat && h('img', { key: art.src, src: art.src, alt: '', crossOrigin: art.cors ? 'anonymous' : undefined, ref: shown, onLoad: show, onError: gone, className: 'sv-a', style: { objectPosition: `${pos} 20%` } }),
      h('span', { className: 'sv-s' }), h('span', { className: 'sv-d' }), h('span', { className: 'sheet-grab' }),
      h('div', { className: 'sv-id' }, flat && g.icon && (series || g.p !== 'steam') && h('img', { src: series && g.banner ? g.banner : g.icon, alt: '', className: `sv-i${g.p === 'ra' ? ' px' : ''}${series && g.p === 'steam' ? ' wd' : ''}`, onError: gone }),
        h('div', { className: 'sv-w' }, words, sub && h('span', { className: 'sv-sub' }, sub),
          (tags.length > 0 || line.length > 0) && h('div', { className: 'sv-m' }, tags, line.map((m, i) => h('span', { key: `m${i}`, className: 'shd-m' }, m))))),
      h(Slim, { g, title, sub, tags, stats, bar, series })),
    (bar || stats.length > 0) && h('div', { className: 'sv-n' },
      h('div', { className: 'sv-f' }, bar && h('span', null, h('b', { style: { color: bar.color } }, pct, h('em', null, '%')), h('small', null, 'Complete')),
        stats.map((s, i) => h('span', { key: i }, s.value == null ? h('b', null, h('span', { className: 'shimmer shd-sk' })) : h('b', { key: 'v', className: fade ? 'anim-fade' : undefined, style: i && s.color !== '#66c0f4' ? { color: s.color } : undefined }, s.value, s.total != null && h('em', null, ` / ${s.total}`)), h('small', null, s.label)))),
      bar && h('span', { className: 'sv-bar' }, pct > 0 && h('i', { style: { width: `max(${Math.min(100, bar.pct)}%, 6px)`, background: bar.color } })),
      meters, more.length > 0 && h('div', { className: 'sv-x anim-fade' }, more.map((m, i) => h('span', { key: i }, h('b', { style: m.color ? { color: m.color } : undefined }, m.value), ' ', m.label)))));
}

