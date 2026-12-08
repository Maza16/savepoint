// RA title syntax on the share cards, as on the rest of the site (profile/ra/utils/helpers.js parseTitle):
// "~Hack~ Name" → the name with a small coloured badge after it; "Name [Subset - Other]" → the name, then the subset's name
// in gold on its own line with a Subset badge, like the RA sheet header: under a big title (titleHtml block) and under a small
// one (baseHtml + subLine; titleHtml inline, subset beside the name, is left for one-line places like the share sheet's header).
// Styles: .rtag / .rsub in share-cards.css (cards), .shr-head .rsub in share.js (the sheet header). The shared game sheet
// (game-sheet.js) uses parseT and the colours for its header.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Tilde tag colours as "r, g, b" (TILDE_TAG_COLORS on the site: Hack red, Homebrew blue, Demo cyan, Prototype grey)
export const TAGS = { Hack: '255,107,107', Homebrew: '102,192,244', Demo: '87,203,222', Prototype: '143,152,160' };
export const SUBSET = '200,168,75';

export const parseT = s => {
    const tags = [];
    const t = String(s ?? '').replace(/~([^~]+)~\s*/g, (_, x) => { tags.push(x.trim()); return ''; }).replace(/[®™]/g, '').replace(/\s+/g, ' ').trim();
    const m = t.match(/^(.+?)\s*\[Subset\s*[-–]\s*(.+?)\]$/);
    return m ? { base: m[1].trim(), sub: m[2].trim(), tags } : { base: t, sub: null, tags };
};
// Plain text (file names, the share sheet's title): "Base · Subset"
export const plainT = s => { const p = parseT(s); return p.sub ? `${p.base} · ${p.sub}` : p.base; };
const badge = (word, rgb) => `<i class="rtag" style="--t:${rgb}">${esc(word)}</i>`;
// HTML for a title. block: the subset on its own line (big titles); base: a shortened name to show instead (series tiles)
export const titleHtml = (s, block = false, base) => {
    const p = parseT(s), tags = p.tags.map(x => badge(x, TAGS[x] ?? TAGS.Prototype)).join('');
    const sub = !p.sub ? '' : block ? `<span class="rsub blk">${badge('Subset', SUBSET)}${esc(p.sub)}</span>` : ` <span class="rsub">${esc(p.sub)}</span>`;
    const html = `${esc(base ?? p.base)}${tags}${sub}`;
    // One inline box for a small title, so a flex row (Spotlight's game line) keeps it one item
    return block || (!tags && !sub) ? html : `<span class="rt">${html}</span>`;
};
// A small title in two pieces, so the subset goes on its own line under the name (rows, game lines, captions): baseHtml is the
// name with its tilde badges, subLine the subset as a gold line with the Subset badge ('' when there is none). Use both, with
// anything that follows the name (" · 10 pts") between them. CSS: .rsub.ln in share-cards.css, .sl in share-period.css
export const baseHtml = (s, base) => { const p = parseT(s), tags = p.tags.map(x => badge(x, TAGS[x] ?? TAGS.Prototype)).join(''); return `${esc(base ?? p.base)}${tags}`; };
export const subLine = (s, cls = 'rsub ln') => { const p = parseT(s); return p.sub ? `<span class="${cls}">${badge('Subset', SUBSET)}${esc(p.sub)}</span>` : ''; };
