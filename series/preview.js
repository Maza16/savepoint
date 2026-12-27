// The Series page's preview build ("game first"; ES module, no JSX; pieces in ../assets/preview-kit.js). app.js keeps the cards, the
// filter, the sort and the sheets, and renders this in place of its header and main while the Preview switch is on: the series
// played last on the stage with all its games, then every other as a strip of art, the ones not started as small tiles.
//   c: { cards (null while loading), failed, shown (filtered and sorted), limit, more, batch, search, setSearch, sort, setSort, sorts,
//        filter, setFilter, counts, isStarted(card), open(card), openGame(game, card) }
import { createElement as h, Fragment, useMemo } from 'react';
import { SubFold } from '../assets/subseries.js';
import { batchCls, BatchMeter } from '../assets/batch.js';
import { steamArtReady } from '../assets/steam-art.js';
import { ROOT, GOLD, BLUE, SILVER, num, hours, pctText, getJson, useAsync, Stage, NoStage, TitleHead, Head, Chips, Find, Empty, Rail, WidePic, SeriesStrip, seriesGame } from '../assets/preview-kit.js';

const SIZE = [430, 480];
const Platforms = ({ list }) => list.map(([p, n]) => h('span', { key: p, className: 'pl' }, h('img', { src: `${ROOT}assets/icon-${p}.png`, alt: p }), n));

export function SeriesPreview({ c }) {
  const art = useAsync('art', async () => { await steamArtReady; return (await getJson('data/ra/art.json'))?.games ?? {}; });
  // Each series with its games newest first; the started ones with key art stand for it
  const look = useMemo(() => { const m = new Map(); if (art) for (const s of c.cards ?? []) { const G = [...s.games].sort((a, b) => (b.lastMs ?? 0) - (a.lastMs ?? 0) || (b.unlocked ?? 0) - (a.unlocked ?? 0)).map(x => ({ ...seriesGame(x, art), x }));
    m.set(s.id, { G, faces: [...G.filter(g => g.e > 0 && g.hero), ...G.filter(g => !g.e && g.hero)], started: G.filter(g => g.e > 0).length }); } return m; }, [c.cards, art]);
  const head = h(TitleHead, { t: 'Series' }), ready = !!(c.cards && art), page = (stage, ...kids) => h('div', { className: 'cp notabs' }, head, h('div', { className: 'cp-content' }, stage, h('div', { key: ready ? 'in' : 'sk', className: 'cp-body lib anim-in' }, kids.map((k, i) => h(Fragment, { key: i }, k)))));
  if (c.failed) return page(h(NoStage, { size: SIZE, text: 'Could not load the series' }));
  if (!c.cards || !art) return page(h(NoStage, { size: SIZE }), Array.from({ length: 6 }, (_, i) => h('div', { key: i, className: 'shimmer', style: { height: 88, marginBottom: 8 } })));
  if (!c.cards.length) return page(h(NoStage, { size: SIZE, text: 'No series yet' }));

  const top = [...c.cards].sort((a, b) => c.isStarted(b) - c.isStarted(a) || b.lastMs - a.lastMs)[0], T = look.get(top.id), plain = !c.search && c.filter === 'all' && c.sort === 'recent';
  const rest = c.shown.filter(s => !(plain && s === top)), on = rest.filter(c.isStarted), off = rest.filter(s => !c.isStarted(s)), all = on.slice(0, c.limit);
  const tap = kids => h('button', { className: 'cp-nb', onClick: () => c.open(top) }, kids);
  const facts = [[`${T.started} / ${top.total}`, 'Games started'], [`${num(top.achEarned)} / ${num(top.achTotal)}`, 'Achievements'], top.minutes >= 60 && [hours(top.minutes), 'Played'], top.done > 0 ? [num(top.done), 'Done', GOLD] : top.beaten > 0 && [num(top.beaten), 'Beaten', SILVER]].filter(Boolean);
  const stage = h(Stage, { g: T.faces[0] ?? T.G[0], size: SIZE }, h(Fragment, null, tap(h(Fragment, null, h('span', { className: 'cp-k' }, c.isStarted(top) ? 'Last played series' : 'Series'), h('span', { className: 'cp-t' }, top.name))),
    h(Rail, { games: T.G, label: `Games of ${top.name}`, pick: g => c.openGame(g.x, top) }),
    tap(h(Fragment, null, h('span', { className: 'cp-f' }, facts.map(([v, l, col]) => h('span', { key: l }, h('b', { style: col ? { color: col } : undefined }, v), h('small', null, l)))),
      h('span', { className: 'cp-bar st' }, h('i', { className: 'pv-x', style: { width: `${Math.max(1.5, top.pct)}%`, background: top.pct >= 100 ? GOLD : BLUE } }))))));
  const strip = (s, i) => { const L = look.get(s.id), card = h(SeriesStrip, { key: s.id, name: s.name, faces: L.faces, back: L.G[0], line: h(Fragment, null, `${L.started} of ${s.total}`, h(Platforms, { list: s.byPlatform })), done: s.done, beat: s.beaten, pct: s.pct, on: () => c.open(s) });
    return s.subs ? h(SubFold, { key: s.id, subs: s.subs, names: true, className: batchCls(i, c.batch), onOpen: j => c.open({ ...s, __sub: j }) }, card) : h('div', { key: s.id, className: batchCls(i, c.batch) }, card); };
  return page(stage,
    h(Chips, { on: c.filter, pick: c.setFilter, items: [['all', 'All', c.counts.all], ['started', 'Started', c.counts.started], ['notstarted', 'Not started', c.counts.notstarted]] }),
    h(Find, { q: c.search, set: c.setSearch, ph: 'Search series or games', sort: c.sort, setSort: c.setSort, sorts: c.sorts }),
    h('div', { key: `${c.filter}-${c.sort}`, className: 'anim-fade' },
      !on.length && !off.length && h(Empty, null, 'No series match'),
      on.length > 0 && h('div', { className: 'cp-strips' }, all.map(strip)),
      h(BatchMeter, { shown: all.length, total: on.length, onMore: c.more }),
      all.length === on.length && off.length > 0 && h('section', null, c.filter === 'all' && h(Head, { t: 'Not started', pill: `${off.length} series` }), h('div', { className: 'cp-off' }, off.map(s => { const g = look.get(s.id).G.find(x => x.x.key === s.cover?.key) ?? look.get(s.id).G[0];
        return h('button', { key: s.id, className: 'cp-card press', onClick: () => c.open(s), title: s.name }, h(WidePic, { g }), h('span', null, h('b', null, s.name), h('small', null, `${s.total} games`))); })))));
}
