// Reading game art in the browser (ES module, no imports): the first picture that loads, a game's own logo cut to its
// lettering, and where the subject of a wide key art is. Used by the share cards (share.js) and the console pages'
// preview build (console-preview.js). The picture's host must send CORS: Steam, Xbox store and RA media do, SteamGridDB doesn't
// The first address in the list that loads (with CORS, as the export needs it), else null
export const firstLoad = srcs => new Promise(ok => {
    const l = [].concat(srcs).filter(Boolean);
    const next = () => { const u = l.shift(); if (!u) return ok(null);
        const i = new Image(); i.crossOrigin = 'anonymous';
        // A picture host that stalls must not keep the sheet from opening: 12 s, then the next address
        const t = setTimeout(() => { i.onload = i.onerror = null; next(); }, 12000);
        i.onload = () => { clearTimeout(t); ok(u); }; i.onerror = () => { clearTimeout(t); next(); }; i.src = u; };
    next();
});
// The game's own logo (Steam library art: white or coloured lettering on nothing), cut to its lettering: most files carry
// wide empty margins. Null when there's none, or when it isn't one that reads on a dark card: a whole picture with no
// transparency (Rocket League), or near-black lettering (FEZ, Ryse). Dark on average is fine when bright lettering fills a
// tenth of the logo and most of its width and height: a black plate behind it (Drunken Goddess Reflux), but not a name half
// in black (F1 2015). The cards then write the name out
export async function loadLogo(srcs) {
    const u = await firstLoad(srcs);
    if (!u) return null;
    try {
        const i = new Image(); i.crossOrigin = 'anonymous'; i.src = u; await i.decode();
        const W = i.naturalWidth, H = i.naturalHeight, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(i, 0, 0);
        const px = x.getImageData(0, 0, W, H), d = px.data;
        let l = W, t = H, r = 0, b = 0, n = 0, lum = 0;
        for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) { const k = (yy * W + xx) * 4;
            if (d[k + 3] < 40) continue;
            if (xx < l) l = xx; if (xx > r) r = xx; if (yy < t) t = yy; b = yy;
            if (d[k + 3] > 120) { n++; lum += .2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]; } }
        const w = r - l + 1, h = b - t + 1;
        if (!n || n > .95 * w * h) return null;
        if (lum / n < 59) {
            const cols = new Uint32Array(w), rows = new Uint32Array(h); let lit = 0;
            for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const k = ((yy + t) * W + xx + l) * 4;
                if (d[k + 3] > 120 && Math.max(d[k], d[k + 1], d[k + 2]) > 150) { lit++; cols[xx]++; rows[yy]++; } }
            const span = (a, size) => a.filter(v => v > .02 * size).length / a.length;
            if (lit < .1 * w * h || span(cols, h) < .8 || span(rows, w) < .6) return null;
        }
        // A soft glow round the letters would end in a hard box edge at the trim: fade it to nothing there
        for (let k = 3; k < d.length; k += 4) d[k] = Math.max(0, (d[k] - 40) * 255 / 215);
        x.putImageData(px, 0, 0);
        const o = Object.assign(document.createElement('canvas'), { width: w, height: h }); o.getContext('2d').drawImage(c, l, t, w, h, 0, 0, w, h);
        return { src: o.toDataURL('image/png'), w, h };
    } catch { return null; }
}
// Where the subject of a Steam key art is. It's three times as wide as a story, and the subject is often off centre: a crop
// round the middle cut faces in half (Drunken Goddess Reflux) or missed the figure (Icarus, Assassin's Creed Origins).
// The answer is a function: box shape (width / height) → object-position, the crop with the most detail, the middle
// slightly preferred. Null when the picture can't be read (the cards then crop round the middle)
export async function artFocus(src) {
    try {
        const i = new Image(); i.crossOrigin = 'anonymous'; i.src = src; await i.decode();
        const H = 62, W = Math.round(i.naturalWidth * H / i.naturalHeight), c = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = c.getContext('2d', { willReadFrequently: true });
        x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, W, H);
        const d = x.getImageData(0, 0, W, H).data, at = (a, b) => { const k = (b * W + a) * 4; return d[k] + d[k + 1] + d[k + 2]; }, sum = [0];
        for (let a = 0; a < W; a++) { let e = 0; for (let b = 0; b < H; b++) e += (a ? Math.abs(at(a, b) - at(a - 1, b)) : 0) + (b ? Math.abs(at(a, b) - at(a, b - 1)) : 0); sum.push(sum[a] + e); }
        return shape => { const w = Math.min(W, Math.round(H * shape)); let best = -1, l = 0;
            for (let a = 0; a <= W - w; a++) { const v = (sum[a + w] - sum[a]) * (1 - .5 * Math.abs((a + w / 2) / W - .5)); if (v > best) { best = v; l = a; } }
            return W > w ? `${Math.round(100 * l / (W - w))}%` : '50%'; };
    } catch { return null; }
}
