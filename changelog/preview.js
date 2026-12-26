// The Changelog's preview build ("game first"; ES module, no JSX; pieces in ../assets/preview-kit.js, the days in the activity log's
// style). app.js parses changelog.md and renders this in place of its header and main while the Preview switch is on: the latest
// update on the stage, then every release by month, with a filter by page.
//   c: { releases (null while loading), parseVersion, sortSections, sectionColor, refresh, refreshing, onSwitch }
import { createElement as h, Fragment, useState, useMemo, useRef } from 'react';
import { useBatch, batchCls, BatchMeter } from '../assets/batch.js';
import { ROOT, Icon, num, TitleHead, Chips, Empty, NoStage } from '../assets/preview-kit.js';

const KIND = { new: ['new', 'New', '#57cbde'], improved: ['improved', 'Better', '#c6d4df'], fix: ['fixed', 'Fixed', '#ff9f5a'] };
const SIZE = [404, 400], BATCH = 20;
const text = t => t.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((p, i) => p.length > 1 && p[0] === '`' && p.endsWith('`') ? h('code', { key: i }, p.slice(1, -1)) : p.length > 4 && p.startsWith('**') ? h('b', { key: i }, p.slice(2, -2)) : p);
const entriesOf = r => r.sections.flatMap(s => s.entries), count = (l, k) => l.filter(e => e.kind === k).length;

// The app's crystal (assets/appicon.svg), without its ground
const CRYSTAL = [['50,12 50,30 37.6,30', '#f5d27a'], ['50,12 62.4,30 50,30', '#e5b143'], ['34.2,35 50,35 50,55 34.7,55 28,44', '#8fd0f7'], ['50,35 65.8,35 72,44 65.3,55 50,55', '#66c0f4'], ['37.8,60 50,60 50,80', '#6cc85e'], ['50,60 62.2,60 50,80', '#52b043']];

function Entry({ e }) {
  const [open, setOpen] = useState(false), k = KIND[e.kind], more = e.detail.length > 0 || (k && e.subs.length > 0);
  const subs = (!k || open) && e.subs.length > 0 && h('ul', { className: open && k ? 'anim-fade' : '' }, e.subs.map((t, i) => h('li', { key: i }, text(t))));
  const row = h(Fragment, null, k && h('u', { style: { color: k[2] } }, k[1]), h('span', { className: 'x' }, text(e.text), more && h(Icon, { n: open ? 'up' : 'down', s: 13 })));
  return h('div', { className: `cl-e${k ? '' : ' old'}` }, more ? h('button', { onClick: () => setOpen(!open), 'aria-expanded': open }, row) : h('div', null, row), open && e.detail.length > 0 && h('p', { className: 'anim-fade' }, text(e.detail.join(' '))), subs);
}
function Release({ c, r, page, open, toggle, cls }) {
  const { version, label, date } = c.parseVersion(r.date), secs = c.sortSections(page ? r.sections.filter(s => s.title === page) : r.sections), all = secs.flatMap(s => s.entries), kinds = Object.keys(KIND).map(k => [k, count(all, k)]).filter(x => x[1]);
  return h('div', { className: `al-dy ${cls}` }, h('div', { className: 'al-dn' }, h('span', null, h('b', null, date ? date.getDate() : '·'), h('small', null, date ? date.toLocaleDateString('en-GB', { weekday: 'short' }) : ''))),
    h('div', { className: 'al-rs cl-r' }, h('button', { className: 'cl-h', onClick: toggle, 'aria-expanded': open }, h('b', null, r.summary ? text(r.summary) : label || version),
      h('span', { className: 'k' }, kinds.length ? kinds.map(([k, n]) => h('span', { key: k, style: { color: KIND[k][2] } }, h('b', null, n), ` ${KIND[k][0]}`)) : h('span', null, h('b', null, all.length), ` change${all.length === 1 ? '' : 's'}`), h(Icon, { n: open ? 'up' : 'down', s: 15 })),
      !open && !page && h('span', { className: 'p' }, secs.map(s => h('span', { key: s.title }, h('i', { style: { background: c.sectionColor(s.title) } }), s.title)))),
    open && h('div', { className: 'cl-o anim-fade' }, h('small', { className: 'v' }, version), secs.map(s => h('section', { key: s.title }, h('h4', { style: { color: c.sectionColor(s.title) } }, h('i', { style: { background: c.sectionColor(s.title) } }), s.title), s.entries.map((e, i) => h(Entry, { key: i, e })))))));
}

export function ChangelogPreview({ c }) {
  const [page, setPage] = useState('all'), [open, setOpen] = useState({}), [limit, more] = useBatch(page, BATCH), first = useRef(null), R = c.releases;
  const pages = useMemo(() => { const n = {}; for (const r of R ?? []) for (const s of r.sections) n[s.title] = 1; return c.sortSections(Object.keys(n).map(title => ({ title }))).map(s => s.title); }, [R]);
  const head = h(TitleHead, { t: 'Changelog', onSwitch: c.onSwitch }, h('button', { className: 'share-btn', onClick: c.refresh, disabled: c.refreshing, 'aria-label': 'Refresh app', title: 'Fetch the latest app files. Your data is not affected.' }, h(Icon, { n: 'refresh', s: 14, className: c.refreshing ? 'animate-spin' : '' })));
  const wrap = (stage, body) => h('div', { className: 'cp notabs cl' }, head, h('div', { className: 'cp-content' }, stage, h('div', { className: 'cp-body lib anim-in' }, body)));
  if (!R) return wrap(h(NoStage, { size: SIZE }), Array.from({ length: 6 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: 62, marginBottom: 12 } })));
  if (!R.length) return wrap(h(NoStage, { size: SIZE, text: 'Could not load the changelog' }), null);

  const top = R[0], v = c.parseVersion(top.date), E = entriesOf(top), list = page === 'all' ? R : R.filter(r => r.sections.some(s => s.title === page));
  const months = []; for (const r of list) { const d = c.parseVersion(r.date).date, k = d ? d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : 'Older'; if (months.at(-1)?.k !== k) months.push({ k, l: [] }); months.at(-1).l.push(r); }
  const show = () => { setPage('all'); setOpen(o => ({ ...o, [top.date]: true })); requestAnimationFrame(() => first.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })); };
  let at = 0;
  return wrap(h('section', { className: 'cp-stage cl-st anim-fade', style: { '--sh': `${SIZE[0]}px`, '--dh': `${SIZE[1]}px` } }, h('img', { className: 'cl-bg', src: `${ROOT}assets/art-fallback.webp`, alt: '' }), h('div', { className: 'cp-shade' }),
      h('svg', { className: 'cl-c', viewBox: '26 10 48 72', 'aria-hidden': true }, CRYSTAL.map(([p, f]) => h('polygon', { key: p, points: p, fill: f }))),
      h('div', { className: 'cp-in' }, h('button', { className: 'cp-now', onClick: show }, h('span', { className: 'cp-k' }, 'Latest update'), h('span', { className: 'cp-bn' }, v.date ? v.date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : v.version), v.date && h('span', { className: 'cl-v' }, v.version),
        top.summary && h('span', { className: 'cp-note' }, text(top.summary)), h('span', { className: 'cp-f' }, [[count(E, 'new'), 'New', KIND.new[2]], [count(E, 'improved'), 'Improved', '#fff'], [count(E, 'fix'), 'Fixed', KIND.fix[2]], [R.length, 'Releases', '#8f98a0']].filter(x => x[0]).map(([n, l, col]) => h('span', { key: l }, h('b', { style: { color: col } }, num(n)), h('small', null, l))))))),
    h(Fragment, null, h(Chips, { label: 'Page', on: page, pick: setPage, items: [['all', 'All'], ...pages.map(p => [p, p])] }),
      h('div', { key: page, ref: first, className: 'al anim-fade', style: { marginTop: 14, scrollMarginTop: 40 } }, !list.length && h(Empty, null, 'Nothing here'), months.map(m => { const l = m.l.slice(0, Math.max(0, limit - at)), from = at; at += m.l.length; return l.length > 0 && h('section', { key: m.k }, h('header', null, h('b', null, m.k), h('span', null, `${m.l.length} release${m.l.length === 1 ? '' : 's'}`)),
        l.map((r, i) => h(Release, { key: r.date, c, r, page: page === 'all' ? null : page, open: !!open[r.date], toggle: () => setOpen(o => ({ ...o, [r.date]: !o[r.date] })), cls: batchCls(from + i, BATCH) }))); })),
      h(BatchMeter, { shown: Math.min(limit, list.length), total: list.length, onMore: more })));
}
