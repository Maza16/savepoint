// Pictures picked in the admin (Steam → Art, data/steam/art.json) for games whose library art Steam never got: the key art, the
// portrait cover and the logo (ES module, no imports). They are SteamGridDB addresses without CORS: fine in an <img>, unreadable
// for a page (so the crop comes with the pick: `hero.focus`) and unusable on share cards, which keep Steam's own pictures.
// A page waits for `steamArtReady` in its loader, next to its data; after that these are plain lookups.
const CDN = 'https://cdn.akamai.steamstatic.com/steam/apps', picks = {};
export const steamArtReady = fetch(new URL('../data/steam/art.json', import.meta.url)).then(r => r.ok ? r.json() : null)
    .then(d => { Object.assign(picks, d?.games); }).catch(() => {});
// { hero?, cover?, logo? }, each { url, thumb, width, height } (hero: + focus), or undefined
export const steamPick = id => picks[id];
// The key art, small (849px wide: rows, cards, anything blurred); `full`: the original, where it stands large and sharp
export const steamHero = (id, full) => picks[id]?.hero?.[full ? 'url' : 'thumb'] ?? `${CDN}/${id}/library_hero.jpg`;
