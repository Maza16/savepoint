/**
 * Mobile bottom navigation bar
 * Injected into every page via a <script> tag in index.html.
 * Visible only on screens < 768px (md breakpoint).
 * While the Preview switch is on (class pv on <html>) it has its next look, the Profile menu is three console
 * rows with the game played last on each, and from 768px a top bar (.tnav) replaces the breadcrumb.
 */
(function () {
  // Derive the site root from the script's own URL so this works on any host
  // (GitHub Pages at /<repo>/, a custom domain or local dev at /)
  const BASE = (document.currentScript.src || '')
    .replace(/\/assets\/mobile-nav\.js.*$/, '');

  const path = window.location.pathname;

  // Update notice (new deploy → "Savepoint updated", tap to reload), shared by every page with this nav
  const upd = document.createElement('script');
  upd.src = BASE + '/assets/update-notice.js';
  document.head.appendChild(upd);
  // The preview build's refresh (pull down on a phone, the Refresh button and the logo on desktop); inert without the switch
  const pull = document.createElement('script');
  pull.src = BASE + '/assets/pull-refresh.js';
  document.head.appendChild(pull);

  // The owner's name in the breadcrumbs ([data-site-user]): drawn by CSS from --site-user, so it
  // shows whenever React renders the bar; remembered so the next page has it before the config loads
  const setUser = (name) => document.documentElement.style.setProperty('--site-user', JSON.stringify(name));
  try { const n = localStorage.getItem('sp:user'); if (n) setUser(n); } catch {}
  const rootPath = BASE.replace(window.location.origin, ''); // e.g. '/savepoint' or ''

  // ── Platform registry ──────────────────────────────────────────────────────
  // Maps config.json platform keys → display metadata + route
  const PLATFORM_META = {
    retroachievements: {
      label: 'RetroAchievements',
      key: 'ra',
      order: 2,
      short: 'RA',
      href: BASE + '/profile/ra/',
      icon: BASE + '/assets/icon-ra.png',
      color: '#e5b143',
      active: path.includes('/profile/ra'),
    },
    steam: {
      label: 'Steam',
      key: 'steam',
      order: 1,
      short: 'Steam',
      href: BASE + '/profile/steam/',
      icon: BASE + '/assets/icon-steam.png',
      color: '#66c0f4',
      active: path.includes('/profile/steam'),
    },
    xbox: {
      label: 'Xbox',
      key: 'xbox',
      order: 3,
      short: 'Xbox',
      href: BASE + '/profile/xbox/',
      icon: BASE + '/assets/icon-xbox.png',
      color: '#52b043',
      active: path.includes('/profile/xbox'),
    },
  };

  // The profile tab's icon on a profile page: the platform's logo as a one-colour silhouette in the tab colour,
  // so it sits with the line icons (the full-colour logos read as a photo beside them). RA and Xbox mask their
  // own icon (transparent around the shape); Steam's icon is a solid disc, so its mark is a path (Simple Icons, CC0)
  const STEAM_PATH = 'M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0zM7.54 18.21l-1.473-.61c.262.543.714.999 1.314 1.25 1.297.539 2.793-.076 3.332-1.375.263-.63.264-1.319.005-1.949s-.75-1.121-1.377-1.383c-.624-.26-1.29-.249-1.878-.03l1.523.63c.956.4 1.409 1.5 1.009 2.455-.397.957-1.497 1.41-2.454 1.012H7.54zm11.415-9.303c0-1.662-1.353-3.015-3.015-3.015-1.665 0-3.015 1.353-3.015 3.015 0 1.665 1.35 3.015 3.015 3.015 1.663 0 3.015-1.35 3.015-3.015zm-5.273-.005c0-1.252 1.013-2.266 2.265-2.266 1.249 0 2.266 1.014 2.266 2.266 0 1.251-1.017 2.265-2.266 2.265-1.253 0-2.265-1.014-2.265-2.265z';
  const platformMark = (p) => p.short === 'Steam'
    ? `<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="${STEAM_PATH}"/></svg>`
    : `<span class="mnav-plat${p.short === 'RA' ? ' wide' : ''}" style="--mark: url('${p.icon}')"></span>`;

  const isProfilePage = path.includes('/profile/');
  const currentPlatform = Object.values(PLATFORM_META).find(p => p.active);
  // Going back to a page the browser kept as it was, after the Preview switch (on the hub) changed: load it again in the other design
  const preview = () => { try { return localStorage.getItem('gh:profPreview') === '1'; } catch { return false; } };
  const drawnIn = preview();
  // The class every preview style hangs on, before the page's own code (the hub sets and clears it itself)
  if (drawnIn && !document.getElementById('preview-btn')) document.documentElement.classList.add('pv');
  if (!document.getElementById('preview-btn')) window.addEventListener('pageshow', e => { if (e.persisted && preview() !== drawnIn) location.reload(); });

  const profileActiveColor = currentPlatform ? currentPlatform.color : '#66c0f4';

  // The preview's icons: [outline, solid]. The tab you're on shows the solid one. Home is the app icon's save crystal
  const line = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SHARDS = [['c1', '50,12 62.4,30 37.6,30'], ['c2', '34.2,35 65.8,35 72,44 65.3,55 34.7,55 28,44'], ['c3', '37.8,60 62.2,60 50,80']];
  const crystal = (paint) => `<svg viewBox="20 9 60 74" aria-hidden="true">${SHARDS.map(([c, p], i) => `<polygon class="${c}" points="${p}" ${paint(i)}/>`).join('')}</svg>`;
  const cup = (fill) => line(`<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6M18 9h1.5a2.5 2.5 0 0 0 0-5H18M4 22h16M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path fill="${fill}" d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>`);
  const PAD = 'M17.32 5H6.68a4 4 0 0 0-3.978 3.59c-.006.052-.01.101-.017.152C2.604 9.416 2 14.456 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.414-1.414A2 2 0 0 1 9.828 16h4.344a2 2 0 0 1 1.414.586L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.545-.604-6.584-.685-7.258-.007-.05-.011-.1-.017-.151A4 4 0 0 0 17.32 5z';
  const PV_ICONS = {
    home: [crystal(() => 'fill="none" stroke="currentColor" stroke-width="5.5" stroke-linejoin="round"'), crystal(i => `fill="${['#e5b143', '#66c0f4', '#52b043'][i]}"`)],
    // On a console's page the tab shows that console's mark instead (platformMark)
    profile: [line(`<path d="${PAD}"/><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/>`)],
    activity: [line('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'), line('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>', 3.2)],
    completions: [cup('none'), cup('currentColor')],
    analytics: [line('<path d="M5 21v-7M12 21V4M19 21V10M3 21h18"/>'), line('<path d="M5 17v-3M12 17V5M19 17v-7" stroke-width="4.6"/><path d="M3 21.5h18"/>')],
  };

  // ── Nav tab definitions ───────────────────────────────────────────────────
  const tabs = [
    {
      id: 'home',
      label: 'Home',
      href: BASE + '/',
      active: path === rootPath + '/' || path === rootPath + '/index.html' || path === rootPath || path.includes('/series'),   // series/ is reached from the hub
      color: '#66c0f4',
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </svg>`,
    },
    {
      id: 'profile',
      label: 'Profile',
      pvLabel: 'Consoles',
      href: null, // opens popup instead
      active: isProfilePage,
      color: profileActiveColor,
      // On a profile page the tab shows that platform's logo; elsewhere a person (it's your profile on each platform)
      icon: currentPlatform
        ? platformMark(currentPlatform)
        : `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="8" r="5"/>
        <path d="M20 21a8 8 0 0 0-16 0"/>
      </svg>`,
    },
    {
      id: 'activity',
      label: 'Activity',
      href: BASE + '/activity/',
      active: path.includes('/activity'),
      color: '#66c0f4',
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
      </svg>`,
    },
    {
      id: 'completions',
      label: 'Done',
      pvLabel: 'Completions',
      href: BASE + '/completions/',
      active: path.includes('/completions'),
      color: '#e5b143',
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/>
        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/>
        <path d="M4 22h16"/>
        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/>
        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/>
        <path d="M18 2H6v7a6 6 0 0 0 12 0V2z"/>
      </svg>`,
    },
    {
      // The changelog is linked from the hub header on mobile instead
      id: 'analytics',
      label: 'Stats',
      pvLabel: 'Analytics',
      href: BASE + '/analytics/',
      active: path.includes('/analytics'),
      color: '#57cbde',
      icon: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 3v18h18"/>
        <path d="M18 17V9"/>
        <path d="M13 17V5"/>
        <path d="M8 17v-3"/>
      </svg>`,
    },
  ];

  // The wordmark font of the top bar (.sp-brand), loaded once for every page
  const font = document.createElement('link');
  font.rel = 'stylesheet';
  font.href = 'https://fonts.googleapis.com/css2?family=Oxanium:wght@700&display=swap';
  document.head.appendChild(font);

  // ── CSS ────────────────────────────────────────────────────────────────────
  const style = document.createElement('style');
  style.textContent = `
    [data-site-user]::before { content: var(--site-user, "Savepoint"); }
    .sp-brand { display: inline-flex; align-items: center; gap: 6px; font: 700 13px/1 Oxanium, 'Segoe UI', Arial, sans-serif; letter-spacing: .04em; color: #fff; text-transform: none; }
    .sp-brand:hover { color: #fff; }
    .sp-brand img { width: 15px; height: 15px; }
    .mnav {
      display: none;
      position: fixed;
      bottom: 0;
      left: 0;
      right: 0;
      z-index: 200;
      background: #131a22;
      border-top: 1px solid #2a475e;
      padding-bottom: env(safe-area-inset-bottom, 0px);
      /* Stays put while pages cross-fade (assets/motion.css) */
      view-transition-name: mobile-nav;
    }

    @media (max-width: 767px) {
      .mnav { display: flex; align-items: stretch; }
      body { padding-bottom: calc(60px + env(safe-area-inset-bottom, 0px)) !important; }
      .scroll-top-btn { bottom: calc(68px + env(safe-area-inset-bottom, 0px)) !important; }
      /* Hide topbar breadcrumb and footer on mobile — bottom nav replaces them */
      .page-topbar { display: none !important; }
      footer { display: none !important; }
    }

    .mnav-item {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
      padding: 8px 4px;
      min-height: 60px;
      min-width: 44px;
      text-decoration: none;
      color: #546270;
      background: none;
      border: none;
      cursor: pointer;
      position: relative;
      transition: color 0.15s, background 0.1s;
      -webkit-tap-highlight-color: transparent;
    }

    .mnav-item:active { background: rgba(102,192,244,0.06); }

    .mnav-icon {
      width: 20px;
      height: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: transform 100ms ease-out;
    }
    .mnav-item:active .mnav-icon { transform: scale(0.92); }
    .mnav-icon svg { transition: stroke 0.15s; }
    @media (prefers-reduced-motion: reduce) { .mnav-item:active .mnav-icon { transform: none; } }

    .mnav-label {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 9px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      line-height: 1;
      white-space: nowrap;
    }

    .mnav-item.mnav-active {
      color: var(--mnav-color, #66c0f4);
    }
    .mnav-item.mnav-active .mnav-icon svg {
      stroke: var(--mnav-color, #66c0f4);
    }
    /* The active tab's bar: a real element with its own view-transition-name, so on a page switch
       it glides from the old tab to the new one (assets/motion.css) instead of blinking over */
    .mnav-ind {
      position: absolute;
      top: 0;
      left: 15%;
      right: 15%;
      height: 2px;
      background: var(--mnav-color, #66c0f4);
      border-radius: 0 0 2px 2px;
      view-transition-name: mnav-ind;
    }

    /* Profile tab on a profile page: the platform logo as a silhouette in the tab colour (platformMark) */
    .mnav-plat {
      display: block; width: 20px; height: 20px; background: currentColor;
      -webkit-mask: var(--mark) center / contain no-repeat; mask: var(--mark) center / contain no-repeat;
    }
    .mnav-plat.wide { width: 22px; }
    /* The caret marks a tab that opens a menu (shown once there are 2+ platforms to pick); turns over while open */
    .mnav-lbl { position: relative; display: inline-flex; }
    .mnav-caret {
      position: absolute; left: 100%; top: 50%; margin-left: 2px;
      width: 8px; height: 8px; margin-top: -4px;
      opacity: 0; transition: opacity 0.2s, transform 0.2s;
    }
    .mnav-item.mnav-menu .mnav-caret { opacity: 1; }
    .mnav-item.mnav-open .mnav-caret { transform: rotate(180deg); }
    .mnav-item.mnav-open { color: var(--mnav-color, #66c0f4); }
    .mnav-item.mnav-open .mnav-icon svg { stroke: var(--mnav-color, #66c0f4); }

    /* ── Profile popup ── */
    /* The backdrop fades with the popup (opacity, not display, so it animates both ways) */
    .mnav-popup-backdrop {
      position: fixed;
      inset: 0;
      z-index: 198;
      background: rgba(0,0,0,0.45);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s;
    }
    .mnav-popup-backdrop.open { opacity: 1; pointer-events: auto; }

    .mnav-popup {
      position: fixed;
      left: 50%;
      transform: translateX(-50%) translateY(12px);
      bottom: calc(68px + env(safe-area-inset-bottom, 0px));
      z-index: 199;
      background: rgba(19,26,34,0.92);
      border: 1px solid #2a475e;
      border-radius: 14px;
      min-width: 160px;
      box-shadow: 0 4px 24px rgba(0,0,0,0.7);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      display: flex;
      flex-direction: column;
      gap: 3px;
      padding: 6px;
      opacity: 0;
      pointer-events: none;
      /* Grows out of the Profile tab (transform-origin set in placePopup) on a spring, folds back quicker */
      transform: translateX(-50%) translateY(10px) scale(0.86);
      transition: opacity 0.12s ease-in, transform 0.14s ease-in;
    }
    .mnav-popup.open {
      opacity: 1;
      pointer-events: auto;
      transform: translateX(-50%) translateY(0) scale(1);
      transition: opacity 0.14s ease-out, transform var(--spring-ms, 0.2s) var(--spring, ease);
    }
    @media (prefers-reduced-motion: reduce) {
      .mnav-popup, .mnav-popup-backdrop { transition: none; }
    }

    .mnav-popup-item {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 8px;
      height: 40px;
      padding: 0 14px 0 8px;
      border-radius: 9999px;
      text-decoration: none;
      color: #546270;
      transition: background 0.15s, color 0.15s;
      -webkit-tap-highlight-color: transparent;
      white-space: nowrap;
    }
    .mnav-popup-item:active { background: rgba(255,255,255,0.06); }

    .mnav-popup-item.mnav-popup-active {
      color: var(--item-color, #66c0f4);
      background: color-mix(in srgb, var(--item-color, #66c0f4) 13%, transparent);
    }

    .mnav-popup-icon {
      width: 20px;
      height: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .mnav-popup-icon img {
      width: 20px;
      height: 20px;
      object-fit: contain;
      filter: brightness(0.55);
      transition: filter 0.15s;
    }
    .mnav-popup-item.mnav-popup-active .mnav-popup-icon img {
      filter: none;
    }

    .mnav-popup-item-label {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      line-height: 1;
      color: currentColor;
    }

    .mnav-popup-loading {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 11px;
      color: #546270;
      padding: 12px 16px;
      white-space: nowrap;
    }
    /* Until config.json answers: the menu's rows as quiet placeholders, not "Loading…" */
    .mnav-popup-sk { display: flex; flex-direction: column; gap: 3px; }
    .mnav-popup-sk i { display: block; width: 148px; height: 40px; border-radius: 9999px; background: #1b2838; animation: mnav-sk 1.2s ease-in-out infinite alternate; }
    @keyframes mnav-sk { to { opacity: 0.45; } }
    @media (prefers-reduced-motion: reduce) { .mnav-popup-sk i { animation: none; } }

    /* ── The preview build's look (Preview switch, html.pv) ── */
    .mnav-std, .mnav-pi { display: contents; } .mnav-pi, .pv .mnav-std { display: none; } .pv .mnav-pi { display: contents; }
    .mnav-pv, .mnav-popup-last, .mnav-popup-art, .mnav-popup-ic, .tnav { display: none; }
    .pv .mnav { background: #12171f; border-top-color: #26323f; }
    .pv .mnav-item { gap: 5px; padding: 8px 0; color: #8f98a0; }
    .pv .mnav-label { font-size: 11px; text-transform: none; letter-spacing: 0; }
    .pv .mnav-label:has(.mnav-pv) > span:first-child { display: none; } .pv .mnav-pv { display: inline; }
    .pv .mnav-item.mnav-active, .pv .mnav-item.mnav-open { color: #fff; }
    .pv .mnav-icon, .pv .mnav-icon svg { width: 22px; height: 22px; } .pv .mnav-item .mnav-icon svg { stroke: none; } .pv .mnav-item .mnav-pi svg[stroke] { stroke: currentColor; }
    .pv .mnav-active .mnav-icon, .pv .mnav-open .mnav-icon { color: #66c0f4; } .pv .mnav .mnav-icon, .pv .mnav-label, .pv .mnav-lbl { position: relative; }
    .pv .mnav-ind { top: -1px; left: 0; right: 0; height: 3px; border-radius: 0; background: #66c0f4; }
    /* The marker is the line and the soft ground under the whole tab, one piece, so both glide to the next tab together */
    .pv .mnav .mnav-ind { bottom: 0; height: auto; border-top: 3px solid #66c0f4; background: linear-gradient(180deg, rgba(102,192,244,.2), rgba(102,192,244,.03)); }

    /* The consoles: a row each, sliding up from behind the bar; the one you're on tinted, the art of the others dimmed */
    .pv .mnav-popup {
      left: 0 !important; right: 0; bottom: calc(60px + env(safe-area-inset-bottom, 0px)); min-width: 0; padding: 0; gap: 0;
      background: #12171f; border: 0; border-top: 1px solid #2a475e; border-radius: 0; box-shadow: 0 -14px 40px rgba(0,0,0,.6), 0 30px 0 0 #12171f;
      backdrop-filter: none; -webkit-backdrop-filter: none;
      opacity: 1; visibility: hidden; transform: translateY(105%); transition: transform 160ms ease-in, visibility 0s 160ms;
    }
    .pv .mnav-popup.open { visibility: visible; transform: none; transition: transform var(--spring-ms, 0.25s) var(--spring, ease); }
    .pv .mnav-popup-item { position: relative; order: var(--order); gap: 14px; height: 76px; padding: 0 16px; border-radius: 0; border-top: 1px solid #0d1116; overflow: hidden; color: #fff; }
    .pv .mnav-popup-item:active { background: #1b2838; }
    .pv .mnav-popup-item.mnav-popup-active { background: #1d3345; color: #fff; } .pv .mnav-popup-item.mnav-popup-active:active { background: #264159; }
    .pv .mnav-popup-item.mnav-popup-active::before { content: ''; position: absolute; z-index: 2; left: 0; top: 0; bottom: 0; width: 4px; background: #66c0f4; }
    .pv .mnav-popup-icon, .pv .mnav-popup-icon img { position: relative; width: 34px; height: 34px; filter: none; }
    .pv .mnav-popup-tx { position: relative; flex: 1; min-width: 0; text-shadow: 0 1px 3px #000, 0 0 10px #12171f; }
    .pv .mnav-popup-item-label { display: block; font-size: 15px; font-weight: 700; line-height: 19px; text-transform: none; letter-spacing: 0; }
    .pv .mnav-popup-active .mnav-popup-item-label { color: #66c0f4; }
    .pv .mnav-popup-last { display: flex; max-width: 62vw; min-height: 17px; margin-top: 1px; font: 400 12.5px/17px 'Segoe UI', Arial, sans-serif; color: #c6d4df; animation: motion-fade 240ms ease-out backwards; }
    .pv .mnav-popup-last:not(.wait):empty { display: none; }
    .pv .mnav-popup-last b { font-weight: 400; overflow: hidden; text-overflow: ellipsis; } .pv .mnav-popup-last i { flex-shrink: 0; font-style: normal; color: #a9b3bc; white-space: pre; }
    .pv .mnav-popup-last.wait::before { content: ''; width: 130px; height: 10px; margin-top: 4px; border-radius: 2px; background: #22303e; animation: mnav-sk 1.2s ease-in-out infinite alternate; }
    .pv .mnav-popup-item:has(.mnav-popup-ic) .mnav-popup-tx { padding-right: 62px; }
    .pv .mnav-popup-art { display: block; position: absolute; inset: 0 0 0 auto; width: 62%; overflow: hidden; opacity: 0; transition: opacity 240ms ease-out; -webkit-mask-image: linear-gradient(90deg, transparent, rgba(0,0,0,.85) 62%); mask-image: linear-gradient(90deg, transparent, rgba(0,0,0,.85) 62%); }
    .pv .mnav-popup-art.ok { opacity: 1; } .pv .mnav-popup.on .mnav-popup-item:not(.mnav-popup-active) .mnav-popup-art.ok { opacity: .45; }
    .pv .mnav-popup-art img { display: block; width: 100%; height: 100%; max-width: none; object-fit: cover; } .pv .mnav-popup-art.blur img { filter: blur(5px); transform: scale(1.15); }
    .pv .mnav-popup-ic { display: block; position: absolute; right: 16px; top: 14px; width: 48px; height: 48px; border-radius: 2px; box-shadow: 0 0 0 1px #101214, 0 3px 12px #000; }
    .pv .mnav-popup-sk { gap: 0; } .pv .mnav-popup-sk i { width: 100%; height: 76px; border-radius: 0; }

    @media (min-width: 768px) {
      .pv .mnav-popup, .pv .mnav-popup-backdrop, .pv .page-topbar { display: none !important; }
      /* Over the page's art (its height is --nv in preview.css); on its own ground once the page moves under it */
      .pv .tnav {
        display: flex; position: fixed; z-index: 50; inset: 0 0 auto; height: 54px; box-sizing: border-box; padding: 0 max(32px, calc((100vw - 79rem) / 2 + 32px));
        font: 600 14px/1 'Segoe UI', Arial, sans-serif; view-transition-name: page-topbar;
      }
      .tnav::before { content: ''; position: absolute; z-index: -1; inset: 0; background: #12171f; border-bottom: 1px solid #2a475e; opacity: 0; transition: opacity 150ms; }
      .tnav.solid::before { opacity: 1; }
      .tnav a { position: relative; display: flex; align-items: center; height: 54px; color: #c6d4df; text-decoration: none; text-shadow: 0 1px 3px #000; transition: color 150ms, opacity 150ms; }
      .tnav a:focus-visible { outline: 2px solid #66c0f4; outline-offset: -4px; }
      .tnav a.sp-brand { gap: 9px; margin-right: 34px; font-size: 17px; color: #fff; } .tnav .sp-brand svg { width: 22px; height: 26px; overflow: visible; }
      /* A new version (update-notice.js): the crystal's pieces part, the notice rolls in where the name was. It hangs over the gap beside the name, so no link moves */
      .tnav .bw { position: relative; display: flex; align-items: center; height: 54px; clip-path: inset(0 -32px 0 0); } .tnav .bw span { white-space: nowrap; transition: transform 420ms cubic-bezier(.2,.8,.25,1), opacity 260ms; }
      .tnav .nt { position: absolute; left: 0; top: 10px; font: 600 13px/17px 'Segoe UI', Arial, sans-serif; letter-spacing: 0; transform: translateY(26px); opacity: 0; } .tnav .nt i { display: block; font-style: normal; font-weight: 400; font-size: 12px; color: #66c0f4; }
      .tnav .nw .wd { transform: translateY(-26px); opacity: 0; } .tnav .nw .nt { transform: none; opacity: 1; }
      .tnav .sp-brand polygon { transition: transform 480ms cubic-bezier(.3,1.35,.5,1); } .tnav .apart .c1 { transform: translate(-7px,-7px); } .tnav .apart .c2 { transform: translate(8px,0); } .tnav .apart .c3 { transform: translate(-6px,8px); }
      .tnav .met svg { animation: tnav-met 420ms cubic-bezier(.3,.6,.4,1); } @keyframes tnav-met { 40% { transform: scale(1.28); } 72% { transform: scale(.95); } }
      .tnav-l { margin-right: 28px; } .tnav a.on { color: #fff; } .tnav .mnav-ind { top: auto; bottom: 0; } .tnav-l[hidden] { display: none !important; }
      .tnav-c { display: flex; gap: 6px; margin: 0 -9px 0 auto; } .tnav-c a { justify-content: center; width: 40px; } .tnav-c img { width: 22px; height: 22px; object-fit: contain; }
      .tnav-c.some a:not(.on) { opacity: .5; }
    }
    @media (min-width: 768px) and (hover: hover) { .tnav a:hover { color: #fff; } .tnav-c.some a:not(.on):hover { opacity: 1; }
      .tnav .nw:hover .nt i { color: #fff; } .tnav .apart:hover .c1 { transform: translate(-3px,-3px); } .tnav .apart:hover .c2 { transform: translate(3px,0); } .tnav .apart:hover .c3 { transform: translate(-3px,3px); } }
    @media (prefers-reduced-motion: reduce) { .tnav .bw span { transition: opacity 150ms; transform: none !important; } .tnav .sp-brand polygon { transition: none; } .tnav .met svg { animation: none; } }
    @media (prefers-reduced-motion: reduce) { .pv .mnav-popup, .pv .mnav-popup.open { transform: none; transition: opacity 150ms, visibility 150ms; opacity: 0; } .pv .mnav-popup.open { opacity: 1; } .pv .mnav-popup-last.wait::before { animation: none; } }
  `;
  document.head.appendChild(style);

  // ── DOM: nav bar ───────────────────────────────────────────────────────────
  const nav = document.createElement('nav');
  nav.className = 'mnav';
  nav.setAttribute('aria-label', 'Main navigation');

  nav.innerHTML = tabs
    .map((t) => {
      const isBtn = t.href === null;
      const tag = isBtn ? 'button' : 'a';
      const hrefAttr = isBtn ? '' : `href="${t.href}"`;
      return `<${tag} ${hrefAttr}
          class="mnav-item${t.active ? ' mnav-active' : ''}"
          style="--mnav-color: ${t.color};"
          data-id="${t.id}"
          ${t.active ? 'aria-current="page"' : ''}
          aria-label="${drawnIn && t.pvLabel || t.label}"
        >
          ${t.active ? '<i class="mnav-ind" aria-hidden="true"></i>' : ''}<span class="mnav-icon"><span class="mnav-std">${t.icon}</span><span class="mnav-pi">${t.id === 'profile' && currentPlatform ? t.icon : PV_ICONS[t.id][t.active ? 1 : 0] ?? PV_ICONS[t.id][0]}</span></span>
          ${t.href === null
            ? `<span class="mnav-lbl"><span class="mnav-label"><span>${t.label}</span><span class="mnav-pv">${t.pvLabel}</span></span><svg class="mnav-caret" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 5.5 4 3l2.5 2.5"/></svg></span>`
            : `<span class="mnav-label">${t.pvLabel ? `<span>${t.label}</span><span class="mnav-pv">${t.pvLabel}</span>` : t.label}</span>`}
        </${tag}>`;
    })
    .join('');

  document.body.appendChild(nav);

  // ── DOM: the preview build's top bar (from 768px) ──────────────────────────
  // The hub, the four pages and the consoles, one tap from every page; the breadcrumb only led to the hub
  const isSeries = path.includes('/series'), isHome = tabs[0].active && !isSeries;
  const ind = '<i class="mnav-ind" aria-hidden="true"></i>';
  const link = (cls, href, on, inner, extra = '') => `<a class="${cls}${on ? ' on' : ''}" href="${href}"${on ? ' aria-current="page"' : ''}${extra}>${inner}${on ? ind : ''}</a>`;
  const tnav = document.createElement('nav');
  tnav.className = 'tnav';
  tnav.setAttribute('aria-label', 'Main navigation');
  tnav.innerHTML = `<a class="sp-brand" href="${BASE}/">${PV_ICONS.home[1]}<span class="bw"><span class="wd">Savepoint</span><span class="nt" aria-live="polite"></span></span></a>`
    + link('tnav-l', BASE + '/', isHome, 'Home')
    + tabs.slice(2).map(t => link('tnav-l', t.href, t.active, t.pvLabel ?? t.label)).join('')
    + link('tnav-l', BASE + '/series/', isSeries, 'Series', ' data-id="series"')
    + '<span class="tnav-c"></span>';
  document.body.prepend(tnav);
  const ground = () => tnav.classList.toggle('solid', window.scrollY > 8);
  window.addEventListener('scroll', ground, { passive: true });
  ground();

  // What the bar shows beside its fixed links, kept from the last page so it's there at once: the platforms, whether there are series
  const kept = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
  function drawConsoles(keys) {
    const c = tnav.querySelector('.tnav-c'), list = keys.map(k => PLATFORM_META[k]).filter(Boolean).sort((a, b) => a.order - b.order);
    c.innerHTML = list.map(p => link('', p.href, p.active, `<img src="${p.icon}" alt="">`, ` aria-label="${p.label}" title="${p.label}"`)).join('');
    c.classList.toggle('some', list.some(p => p.active));
  }
  const drawSeries = (n) => { tnav.querySelector('[data-id="series"]').hidden = n === 0 && !isSeries; };
  drawConsoles(kept('sp:platforms') ?? []);
  drawSeries(kept('sp:series'));

  // data/hub/nav.json (scripts/build-nav.js): the game played last on each platform, how many series there are
  let navFile = null;
  const loadNav = () => navFile ??= fetch(BASE + '/data/hub/nav.json').then(r => r.ok ? r.json() : Promise.reject())
    .then(d => { keep('sp:series', d.series); drawSeries(d.series); return d; }).catch(() => null);
  window.spNav = loadNav;   // assets/pull-refresh.js: what the page was drawn with
  const pvOn = () => document.documentElement.classList.contains('pv');
  if (preview() && window.matchMedia('(min-width: 768px)').matches) loadNav();
  document.getElementById('preview-btn')?.addEventListener('click', loadNav);   // the hub's switch turns it on without a reload

  // ── DOM: profile popup + backdrop ─────────────────────────────────────────
  const backdrop = document.createElement('div');
  backdrop.className = 'mnav-popup-backdrop';
  document.body.appendChild(backdrop);

  const popup = document.createElement('div');
  popup.className = 'mnav-popup';
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', 'Select platform');
  popup.innerHTML = `<span class="mnav-popup-sk" aria-busy="true"><i></i><i></i><i></i></span>`;
  document.body.appendChild(popup);

  // ── Popup open / close ────────────────────────────────────────────────────
  let popupOpen = false;
  const profileBtn = nav.querySelector('[data-id="profile"]');

  // The menu rises from the Profile tab (not the middle of the bar), kept 8px inside the screen
  function placePopup() {
    const b = profileBtn.getBoundingClientRect(), w = popup.offsetWidth, vw = document.documentElement.clientWidth;
    const x = Math.min(Math.max(b.left + b.width / 2, 8 + w / 2), vw - 8 - w / 2);
    popup.style.left = x + 'px';
    popup.style.transformOrigin = `${b.left + b.width / 2 - (x - w / 2)}px 100%`;
  }

  function openPopup() {
    popupOpen = true;
    fillLast();
    placePopup();
    popup.classList.add('open');
    backdrop.classList.add('open');
    profileBtn.classList.add('mnav-open');
    profileBtn.setAttribute('aria-expanded', 'true');
  }

  function closePopup() {
    popupOpen = false;
    popup.classList.remove('open');
    backdrop.classList.remove('open');
    profileBtn?.classList.remove('mnav-open');
    profileBtn?.setAttribute('aria-expanded', 'false');
  }

  backdrop.addEventListener('click', closePopup);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && popupOpen) { closePopup(); profileBtn?.focus(); } });

  // The console rows' second line and art, asked for when a finger lands on the tab and drawn once
  const ago = (t) => {
    const m = Math.max(0, (Date.now() - t) / 60000), d = m / 1440;
    return m < 60 ? `${Math.max(1, Math.floor(m))}m` : d < 1 ? `${Math.floor(m / 60)}h` : d < 7 ? `${Math.floor(d)}d` : d < 30 ? `${Math.floor(d / 7)}w` : d < 365 ? `${Math.floor(d / 30)}mo` : `${Math.floor(d / 365)}y`;
  };
  let filled = false;
  async function fillLast() {
    const rows = popup.querySelectorAll('.mnav-popup-item');
    if (filled || !pvOn() || !rows.length) return;
    filled = true;
    const last = (await loadNav())?.last ?? {};
    rows.forEach(row => {
      const g = last[row.dataset.key], line = document.createElement('span');
      line.className = 'mnav-popup-last';
      if (g) { const b = document.createElement('b'), i = document.createElement('i'); b.textContent = g.title; i.textContent = ` · ${ago(g.at)} ago`; line.append(b, i); }
      row.querySelector('.mnav-popup-last').replaceWith(line);
      if (!g) return;
      if (g.icon) { const ic = new Image(); ic.className = 'mnav-popup-ic'; ic.alt = ''; ic.onerror = () => ic.remove(); ic.src = g.icon; row.append(ic); }
      // Each picture that fails gives way to the next
      const box = row.querySelector('.mnav-popup-art'), img = new Image(), art = [...g.art];
      img.alt = '';
      if (g.focus) img.style.objectPosition = `${g.focus} 25%`; else img.style.objectPosition = '50% 25%';
      box.classList.toggle('blur', !!g.icon);
      img.onload = () => box.classList.add('ok');
      img.onerror = () => { const next = art.shift(); if (next) img.src = next; else img.remove(); };
      box.append(img);
      img.onerror();
    });
  }
  profileBtn?.addEventListener('pointerdown', () => { if (pvOn()) loadNav(); }, { passive: true });

  // Profile tab click
  if (profileBtn) {
    profileBtn.setAttribute('aria-haspopup', 'dialog');
    profileBtn.setAttribute('aria-expanded', 'false');
    profileBtn.addEventListener('click', (e) => {
      e.preventDefault();
      if (popupOpen) { closePopup(); return; }

      // If only 1 platform loaded, navigate directly
      const items = popup.querySelectorAll('.mnav-popup-item');
      if (items.length === 1) {
        window.location.href = items[0].href;
        return;
      }

      openPopup();
    });
  }

  // Close popup on nav link tap (navigating away)
  nav.querySelectorAll('.mnav-item[href]').forEach(a => {
    a.addEventListener('click', closePopup);
  });

  // Tapping the tab you're on scrolls the page back to the top instead of reloading it (as in phone apps).
  // Already at the top, it follows the link as before, which resets the page (drops ?view=, ?tab=).
  // Series sits under Home but isn't the hub: Home there still goes to the hub.
  const activeLinks = [nav.querySelector('a.mnav-item.mnav-active'), tnav.querySelector('.tnav-l.on')];
  for (const activeLink of activeLinks) {
    if (!activeLink || (activeLink.dataset.id === 'home' && path.includes('/series'))) continue;
    activeLink.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (window.scrollY < 4) return;
      e.preventDefault();
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
    });
  }

  // ── Fetch config + populate popup ─────────────────────────────────────────
  fetch(BASE + '/data/hub/config.json')
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(cfg => {
      if (cfg.username) {
        setUser(cfg.username);
        try { localStorage.setItem('sp:user', cfg.username); } catch {}
        if (!document.getElementById('page-title')) document.title = document.title.replace(/^[^·]+·/, `${cfg.username} ·`);
      }
      const platforms = cfg.platforms || {};
      const shown = Object.entries(platforms).filter(([, v]) => v.visible).map(([key]) => key);
      keep('sp:platforms', shown);
      drawConsoles(shown);
      const visible = shown
        .map(key => PLATFORM_META[key])
        .filter(Boolean); // skip unknown platforms

      popup.querySelector('.mnav-popup-sk')?.remove();
      if (visible.length === 0) {
        popup.innerHTML = '<span class="mnav-popup-loading">No platforms configured.</span>';
        return;
      }

      visible.forEach(p => {
        const a = document.createElement('a');
        a.href = p.href;
        a.className = 'mnav-popup-item' + (p.active ? ' mnav-popup-active' : '');
        if (p.active) { a.style.setProperty('--item-color', p.color); a.setAttribute('aria-current', 'page'); popup.classList.add('on'); }
        a.dataset.key = p.key;
        a.style.setProperty('--order', p.order);
        a.innerHTML = `
          <span class="mnav-popup-art" aria-hidden="true"></span>
          <span class="mnav-popup-icon">
            <img src="${p.icon}" alt="${p.short}" onerror="this.style.display='none'">
          </span>
          <span class="mnav-popup-tx"><span class="mnav-popup-item-label">${p.label}</span><span class="mnav-popup-last wait"></span></span>
        `;
        a.addEventListener('click', closePopup);
        popup.appendChild(a);
      });
      if (popupOpen) fillLast();   // opened before the platforms were known
      // One platform: the tab goes straight to it, so no menu caret
      if (visible.length > 1) profileBtn?.classList.add('mnav-menu');
    })
    .catch(() => {
      popup.innerHTML = '<span class="mnav-popup-loading">Could not load platforms.</span>';
    });
})();
