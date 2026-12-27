/**
 * Mobile bottom navigation bar
 * Injected into every page via a <script> tag in index.html.
 * Visible only on screens < 768px (md breakpoint).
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
      short: 'RA',
      href: BASE + '/profile/ra/',
      icon: BASE + '/assets/icon-ra.png',
      color: '#e5b143',
      active: path.includes('/profile/ra'),
    },
    steam: {
      label: 'Steam',
      short: 'Steam',
      href: BASE + '/profile/steam/',
      icon: BASE + '/assets/icon-steam.png',
      color: '#66c0f4',
      active: path.includes('/profile/steam'),
    },
    xbox: {
      label: 'Xbox',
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
  if (!document.getElementById('preview-btn')) window.addEventListener('pageshow', e => { if (e.persisted && preview() !== drawnIn) location.reload(); });

  const profileActiveColor = currentPlatform ? currentPlatform.color : '#66c0f4';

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
          aria-label="${t.label}"
        >
          ${t.active ? '<i class="mnav-ind" aria-hidden="true"></i>' : ''}<span class="mnav-icon">${t.icon}</span>
          ${t.href === null
            ? `<span class="mnav-lbl"><span class="mnav-label">${t.label}</span><svg class="mnav-caret" viewBox="0 0 8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 5.5 4 3l2.5 2.5"/></svg></span>`
            : `<span class="mnav-label">${t.label}</span>`}
        </${tag}>`;
    })
    .join('');

  document.body.appendChild(nav);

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
  const activeLink = nav.querySelector('a.mnav-item.mnav-active');
  if (activeLink && !(activeLink.dataset.id === 'home' && path.includes('/series'))) {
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
      const visible = Object.entries(platforms)
        .filter(([, v]) => v.visible)
        .map(([key]) => PLATFORM_META[key])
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
        if (p.active) a.style.setProperty('--item-color', p.color);
        a.innerHTML = `
          <span class="mnav-popup-icon">
            <img src="${p.icon}" alt="${p.short}" onerror="this.style.display='none'">
          </span>
          <span class="mnav-popup-item-label">${p.label}</span>
        `;
        a.addEventListener('click', closePopup);
        popup.appendChild(a);
      });
      // One platform: the tab goes straight to it, so no menu caret
      if (visible.length > 1) profileBtn?.classList.add('mnav-menu');
    })
    .catch(() => {
      popup.innerHTML = '<span class="mnav-popup-loading">Could not load platforms.</span>';
    });
})();
