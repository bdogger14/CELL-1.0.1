(() => {
  'use strict';

  const STORAGE_KEY = 'cell-workspace-v1';
  const DEFAULTS = {
    theme: 'dark', accent: 'violet', wallpaper: 'aurora', customWallpaper: '',
    searchEngine: 'bing', compact: false, lastOpened: null,
    bookmarks: [
      { title: 'Wikipedia', url: 'https://www.wikipedia.org/' },
      { title: 'YouTube', url: 'https://www.youtube.com/' },
      { title: 'Khan Academy', url: 'https://www.khanacademy.org/' },
      { title: 'Internet Archive', url: 'https://archive.org/' }
    ], history: [], notes: '', tasks: []
  };

  const ACCENTS = {
    violet: { color: '#7c83ff', rgb: '124,131,255', ink: '#0b1028' },
    cyan:   { color: '#53d6e7', rgb: '83,214,231', ink: '#06202a' },
    mint:   { color: '#4cddb0', rgb: '76,221,176', ink: '#06251c' },
    blue:   { color: '#64aaff', rgb: '100,170,255', ink: '#07172b' },
    orange: { color: '#ffad68', rgb: '255,173,104', ink: '#2a1808' },
    pink:   { color: '#ff83bd', rgb: '255,131,189', ink: '#2c1020' }
  };

  const ENGINES = {
    bing: { label: 'Bing', url: q => `https://www.bing.com/search?q=${encodeURIComponent(q)}` },
    duckduckgo: { label: 'DuckDuckGo', url: q => `https://duckduckgo.com/?q=${encodeURIComponent(q)}` },
    google: { label: 'Google', url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}` }
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[ch]);
  const makeId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const safeParse = text => { try { return JSON.parse(text); } catch { return {}; } };

  function loadState() {
    try {
      const saved = safeParse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        ...JSON.parse(JSON.stringify(DEFAULTS)), ...saved,
        bookmarks: Array.isArray(saved.bookmarks) ? saved.bookmarks : [...DEFAULTS.bookmarks],
        history: Array.isArray(saved.history) ? saved.history : [],
        tasks: Array.isArray(saved.tasks) ? saved.tasks : [],
        notes: typeof saved.notes === 'string' ? saved.notes : '',
        lastOpened: saved.lastOpened && typeof saved.lastOpened.url === 'string' ? saved.lastOpened : null
      };
    } catch (error) {
      console.warn('CELL: local storage is unavailable.', error);
      return JSON.parse(JSON.stringify(DEFAULTS));
    }
  }

  let state = loadState();
  let tabs = [];
  let activeTabId = '';
  let clockInterval = null;
  let timerInterval = null;
  let timerRemaining = 25 * 60;
  let timerRunning = false;
  let calculatorExpression = '';
  let focusMode = false;

  function createTab() {
    const initial = { view: 'home', data: {} };
    return {
      id: makeId(), title: 'New tab', view: initial.view, data: initial.data,
      stack: [initial], index: 0
    };
  }

  tabs.push(createTab());
  activeTabId = tabs[0].id;
  const tabNow = () => tabs.find(tab => tab.id === activeTabId) || tabs[0];
  const engineLabel = name => (ENGINES[name || state.searchEngine] || ENGINES.bing).label;
  const searchURL = (query, engine = state.searchEngine) => (ENGINES[engine] || ENGINES.bing).url(query);

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('CELL could not save settings:', error);
      toast('Could not save that change. Try a smaller wallpaper image.');
    }
  }

  function toast(message) {
    const host = $('#toastStack');
    if (!host) return;
    const item = document.createElement('div');
    item.className = 'toast';
    item.textContent = message;
    host.append(item);
    setTimeout(() => item.remove(), 3200);
  }

  function applyAppearance() {
    const accent = ACCENTS[state.accent] || ACCENTS.violet;
    const presets = {
      aurora: 'radial-gradient(ellipse at 78% 7%, rgba(65,110,170,.26), transparent 39%), linear-gradient(130deg, #090e1b, #171538 55%, #102d39)',
      violet: 'radial-gradient(ellipse at 75% 0, rgba(162,92,220,.25), transparent 40%), linear-gradient(130deg, #100b25, #29154a 55%, #10182f)',
      ocean: 'radial-gradient(ellipse at 78% 0, rgba(30,179,183,.24), transparent 42%), linear-gradient(130deg, #061927, #0b4052 56%, #0c1a35)',
      sunset: 'radial-gradient(ellipse at 72% 0, rgba(255,142,93,.25), transparent 42%), linear-gradient(130deg, #25112d, #57264e 55%, #34213a)',
      grid: 'linear-gradient(rgba(139,124,255,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(139,124,255,.07) 1px, transparent 1px), linear-gradient(130deg, #090e1d, #111a30)'
    };

    document.body.classList.toggle('light-theme', state.theme === 'light');
    document.body.dataset.wallpaper = state.wallpaper || 'aurora';
    document.body.classList.toggle('custom-wallpaper', Boolean(state.customWallpaper));
    document.body.classList.toggle('compact-mode', Boolean(state.compact));
    document.documentElement.style.setProperty('--accent', accent.color);
    document.documentElement.style.setProperty('--accent-rgb', accent.rgb);
    document.documentElement.style.setProperty('--accent-ink', accent.ink);

    // Set the actual body background directly. This avoids relying on a nested
    // CSS custom-property chain, which could report success without visibly
    // repainting the wallpaper on some browsers.
    const wallpaperOverlay = state.theme === 'light'
      ? 'linear-gradient(rgba(240,243,252,.34), rgba(240,243,252,.48))'
      : 'linear-gradient(rgba(5,8,20,.40), rgba(5,8,20,.56))';
    document.body.style.backgroundImage = state.customWallpaper
      ? `${wallpaperOverlay}, url("${state.customWallpaper}")`
      : (presets[state.wallpaper] || presets.aurora);
    document.body.style.backgroundSize = state.wallpaper === 'grid' && !state.customWallpaper
      ? '34px 34px, 34px 34px, cover'
      : 'cover';
    document.body.style.backgroundPosition = 'center';
    document.body.style.backgroundAttachment = 'fixed';
    document.body.style.backgroundRepeat = state.wallpaper === 'grid' && !state.customWallpaper
      ? 'repeat, repeat, no-repeat'
      : 'no-repeat';
    document.body.style.backgroundColor = state.theme === 'light' ? '#e9edf8' : '#080d19';

    const engineSelect = $('#engineSelectTop');
    const engineLabelNode = $('#activeEngineLabel');
    if (engineSelect) engineSelect.value = tabNow()?.view === 'search'
      ? (tabNow().data.engine || state.searchEngine)
      : state.searchEngine;
    if (engineLabelNode) engineLabelNode.textContent = engineLabel(
      tabNow()?.view === 'search' ? tabNow().data.engine : state.searchEngine
    );
  }

  function normalizeAddress(input) {
    const raw = String(input || '').trim();
    if (!raw) return null;
    if (/^(javascript|data|file|chrome|about|view-source):/i.test(raw)) return null;
    if (/^https?:\/\//i.test(raw)) {
      try {
        const parsed = new URL(raw);
        return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : null;
      } catch { return null; }
    }
    if (!/\s/.test(raw) && /^(localhost|[\w.-]+\.[a-z]{2,})(:\d+)?([/:?#].*)?$/i.test(raw)) {
      try { return new URL(`https://${raw}`).href; } catch { return null; }
    }
    return null;
  }

  function shortHost(url) {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
  }

  function recordHistory(title, url, extra = {}) {
    state.history = [{
      title: String(title || url).slice(0, 140), url, visitedAt: Date.now(), ...extra
    }, ...state.history.filter(item => item.url !== url)].slice(0, 100);
    saveState();
  }

  function setTabTitle(tab, title) {
    tab.title = title || 'New tab';
  }

  function navigate(view, data = {}, push = true) {
    const tab = tabNow();
    tab.view = view;
    tab.data = data;
    if (push) {
      tab.stack = tab.stack.slice(0, tab.index + 1);
      tab.stack.push({ view, data });
      tab.index = tab.stack.length - 1;
    }
    const titles = {
      home: 'New tab', search: `Search: ${data.query || ''}`,
      site: data.title || shortHost(data.url || ''), apps: 'Apps', games: 'Arcade',
      settings: 'Settings', bookmarks: 'Bookmarks', history: 'History',
      notes: 'Notes', calculator: 'Calculator', tasks: 'Tasks', clock: 'Clock', timer: 'Focus timer'
    };
    setTabTitle(tab, titles[view] || 'CELL');
    render();
  }

  function goToStack(index) {
    const tab = tabNow();
    if (index < 0 || index >= tab.stack.length) return;
    tab.index = index;
    const item = tab.stack[index];
    tab.view = item.view;
    tab.data = item.data;
    const titles = {
      home: 'New tab', search: `Search: ${item.data.query || ''}`,
      site: item.data.title || shortHost(item.data.url || ''), apps: 'Apps', games: 'Arcade',
      settings: 'Settings', bookmarks: 'Bookmarks', history: 'History',
      notes: 'Notes', calculator: 'Calculator', tasks: 'Tasks', clock: 'Clock', timer: 'Focus timer'
    };
    setTabTitle(tab, titles[tab.view] || 'CELL');
    render();
  }

  function openNewCellTab(view = 'home', data = {}) {
    const tab = createTab();
    tabs.push(tab);
    activeTabId = tab.id;
    if (view !== 'home') navigate(view, data);
    else render();
  }

  function closeTab(id) {
    if (tabs.length === 1) {
      const tab = tabs[0];
      tab.title = 'New tab'; tab.view = 'home'; tab.data = {};
      tab.stack = [{ view: 'home', data: {} }]; tab.index = 0;
    } else {
      const index = tabs.findIndex(tab => tab.id === id);
      if (index < 0) return;
      tabs = tabs.filter(tab => tab.id !== id);
      if (activeTabId === id) activeTabId = tabs[Math.max(0, index - 1)].id;
    }
    render();
  }


  function youtubeEmbedFor(url) {
    try {
      const parsed = new URL(url);
      let videoId = '';
      if (parsed.hostname === 'youtu.be') {
        videoId = parsed.pathname.split('/').filter(Boolean)[0] || '';
      } else if (/(^|\.)youtube\.com$/i.test(parsed.hostname)) {
        if (parsed.pathname === '/watch') videoId = parsed.searchParams.get('v') || '';
        else if (parsed.pathname.startsWith('/shorts/')) videoId = parsed.pathname.split('/')[2] || '';
        else if (parsed.pathname.startsWith('/embed/')) videoId = parsed.pathname.split('/')[2] || '';
      }
      return /^[A-Za-z0-9_-]{11}$/.test(videoId)
        ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`
        : '';
    } catch {
      return '';
    }
  }

  // CELL keeps browsing inside its own viewing panel. There is deliberately
  // no separate browser windows or top-level navigation from this code.
  // External pages are loaded in a sandboxed iframe. Sites that prohibit
  // embedding cannot be forced to display by a static GitHub Pages app.
  function openWebsite(url, title = '') {
    const safe = normalizeAddress(url);
    if (!safe) {
      toast('That website address is not valid.');
      return;
    }

    const pageTitle = title || shortHost(safe);
    state.lastOpened = { url: safe, title: pageTitle, kind: 'website' };
    recordHistory(pageTitle, safe, { kind: 'website' });
    saveState();
    navigate('site', { url: safe, title: pageTitle });
  }

  function submitAddress(value) {
    const raw = String(value || '').trim();
    if (!raw) return;
    const url = normalizeAddress(raw);
    if (url) {
      openWebsite(url, shortHost(url));
    } else {
      runSearch(raw, state.searchEngine);
    }
  }

  function runSearch(query, engine = state.searchEngine) {
    const clean = String(query || '').trim();
    if (!clean) return;
    if (!ENGINES[engine]) engine = 'bing';

    state.searchEngine = engine;
    const url = searchURL(clean, engine);
    state.lastOpened = {
      url,
      title: `${engineLabel(engine)} search: ${clean}`,
      kind: 'search',
      query: clean,
      engine
    };
    recordHistory(`${engineLabel(engine)}: ${clean}`, url, {
      kind: 'search', query: clean, engine
    });
    saveState();
    navigate('search', { query: clean, engine, url });
  }

  function renderTabs() {
    $('#tabs').innerHTML = tabs.map(tab => `
      <div class="tab ${tab.id === activeTabId ? 'active' : ''}" role="tab" aria-selected="${tab.id === activeTabId}" data-tab="${tab.id}">
        <span class="tab-icon">${tab.view === 'search' ? '⌕' : tab.view === 'site' ? '◉' : '◈'}</span>
        <span class="tab-title">${escapeHTML(tab.title)}</span>
        <button class="tab-close" data-close-tab="${tab.id}" aria-label="Close tab">×</button>
      </div>
    `).join('');
    $$('.tab', $('#tabs')).forEach(element => {
      element.addEventListener('click', event => {
        if (event.target.closest('[data-close-tab]')) return;
        activeTabId = element.dataset.tab;
        render();
      });
    });
    $$('[data-close-tab]', $('#tabs')).forEach(button => button.addEventListener('click', event => {
      event.stopPropagation(); closeTab(button.dataset.closeTab);
    }));
  }

  function updateChrome() {
    const tab = tabNow();
    $('#backButton').disabled = tab.index <= 0;
    $('#forwardButton').disabled = tab.index >= tab.stack.length - 1;
    $('#addressInput').value = tab.view === 'site' ? (tab.data.url || '') : tab.view === 'search' ? (tab.data.query || '') : '';
    const lastUrl = state.lastOpened?.url || '';
    const saved = Boolean(lastUrl && state.bookmarks.some(item => item.url === lastUrl));
    $('#bookmarkCurrent').textContent = saved ? '★' : '☆';
    $('#bookmarkCurrent').style.color = saved ? 'var(--accent)' : '';
    $('#bookmarkCurrent').title = lastUrl ? `Bookmark ${state.lastOpened.title || shortHost(lastUrl)}` : 'Bookmark the last opened website';
    $('#engineSelectTop').value = tab.data.engine || state.searchEngine;
    $('#activeEngineLabel').textContent = engineLabel(tab.data.engine || state.searchEngine);
    $$('.nav-item[data-view]').forEach(button => {
      const view = tab.view;
      const active = button.dataset.view === view || (['notes','calculator','tasks','clock','timer'].includes(view) && button.dataset.view === 'apps');
      button.classList.toggle('active', active);
    });
  }

  async function copyText(value) {
    try {
      await navigator.clipboard.writeText(String(value || ''));
      toast('Address copied.');
    } catch (_) {
      // Clipboard access can be unavailable in some browser contexts. Keep the
      // address visible/selectable in a prompt rather than opening another tab.
      window.prompt('Copy this address:', String(value || ''));
    }
  }

  function bindGeneralContent() {
    $$('[data-view]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => navigate(button.dataset.view)));
    $$('[data-open-url]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => {
      openWebsite(button.dataset.openUrl, shortHost(button.dataset.openUrl));
    }));
    $$('[data-copy-address]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => copyText(button.dataset.copyAddress)));
    $$('[data-open-external]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => {
      openWebsite(button.dataset.openExternal, shortHost(button.dataset.openExternal));
    }));
    $$('[data-reload-frame]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => {
      const frame = $('#cellContentFrame');
      if (frame) frame.src = frame.src;
    }));
    $$('[data-search-engine]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => {
      const query = tabNow().data.query || '';
      runSearch(query, button.dataset.searchEngine);
    }));
    $$('[data-engine]', $('#viewRoot')).forEach(button => button.addEventListener('click', () => {
      state.searchEngine = button.dataset.engine;
      saveState(); applyAppearance();
      const input = $('#homeSearchInput');
      if (input) input.focus();
      render();
    }));
  }

  function greeting() {
    const hour = new Date().getHours();
    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  }

  function renderHome() {
    const recent = state.history.slice(0, 4);
    const shortcuts = state.bookmarks.slice(0, 4);
    const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    return `
      <div class="page-wrap">
        <div class="home-meta"><span class="eyebrow">YOUR PERSONAL WEB WORKSPACE</span><span class="date-pill">${escapeHTML(date)}</span></div>
        <section class="hero">
          <div class="hero-content">
            <div class="eyebrow">${greeting()} · WELCOME TO CELL</div>
            <h1>Make the web<br>your <span>space.</span></h1>
            <p class="hero-copy">A cleaner place to search, organize your favorite sites, launch useful tools, and personalize your workspace.</p>
            <form class="hero-search" id="homeSearchForm">
              <input id="homeSearchInput" type="text" placeholder="What are you looking for?" aria-label="Search the web">
              <button class="primary-button" type="submit">Search the web ↗</button>
            </form>
            <div class="engine-pills">
              ${Object.entries(ENGINES).map(([key, engine]) => `<button class="engine-pill ${state.searchEngine === key ? 'selected' : ''}" data-engine="${key}">${engine.label}</button>`).join('')}
            </div>
          </div>
        </section>

        <div class="section-head"><div><h2>Quick launch</h2><p>Your favorite destinations, one click away.</p></div><button class="link-button" data-view="bookmarks">MANAGE BOOKMARKS ↗</button></div>
        <div class="shortcut-grid">
          ${shortcuts.map(item => `<button class="shortcut" data-open-url="${escapeHTML(item.url)}"><span class="shortcut-icon">↗</span><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(shortHost(item.url))}</small></button>`).join('')}
          <button class="shortcut" data-view="apps"><span class="shortcut-icon">▦</span><strong>Open apps</strong><small>Notes, calculator, timer</small></button>
          <button class="shortcut" data-view="games"><span class="shortcut-icon">▸</span><strong>Open arcade</strong><small>Your browser game library</small></button>
          ${shortcuts.length < 3 ? `<button class="shortcut" data-view="bookmarks"><span class="shortcut-icon">＋</span><strong>Add a shortcut</strong><small>Save a favorite website</small></button>` : ''}
        </div>

        <div class="dashboard-grid">
          <section class="panel"><h3>Recently opened</h3>
            ${recent.length ? recent.map(item => `<div class="list-row"><span class="row-icon">${item.kind === 'search' ? '⌕' : '↗'}</span><div class="row-main"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.url)}</small></div><button class="small-button" data-history-url="${escapeHTML(item.url)}" data-history-kind="${escapeHTML(item.kind || 'website')}" data-history-query="${escapeHTML(item.query || '')}" data-history-engine="${escapeHTML(item.engine || '')}">Open</button></div>`).join('') : `<div class="empty-state">Your recent searches and sites will appear here.</div>`}
          </section>
          <section class="panel"><h3>Tools at a glance</h3>
            <div class="list-row"><span class="row-icon">✎</span><div class="row-main"><strong>Notes</strong><small>Ideas saved as you type.</small></div><button class="small-button" data-view="notes">Open</button></div>
            <div class="list-row"><span class="row-icon">☑</span><div class="row-main"><strong>Tasks</strong><small>Keep track of what is next.</small></div><button class="small-button" data-view="tasks">Open</button></div>
            <div class="list-row"><span class="row-icon">◷</span><div class="row-main"><strong>Focus timer</strong><small>Start a 25-minute session.</small></div><button class="small-button" data-view="timer">Open</button></div>
          </section>
        </div>
      </div>`;
  }

  function renderSearch(data) {
    const query = data.query || '';
    const engine = data.engine || state.searchEngine;
    const url = data.url || searchURL(query, engine);
    return `
      <div class="page-wrap">
        <div class="search-summary">
          <div class="search-query">
            <div class="eyebrow">${escapeHTML(engineLabel(engine).toUpperCase())} SEARCH · INSIDE CELL</div>
            <h1>${escapeHTML(query)}</h1>
            <p>Search results are displayed in the CELL viewing panel. Use the address bar above to search again or enter another website.</p>
          </div>
          <div class="search-provider-switch">
            ${Object.entries(ENGINES).map(([key, item]) => `
              <button class="engine-pill ${engine === key ? 'selected' : ''}" data-search-engine="${key}">${item.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="site-frame-wrap">
          <div class="site-frame-head">
            <strong>${escapeHTML(engineLabel(engine))} · ${escapeHTML(query)}</strong>
            <button class="small-button" data-reload-frame>Refresh page</button>
          </div>
          <iframe
            id="cellContentFrame"
            class="site-frame"
            src="${escapeHTML(url)}"
            title="${escapeHTML(engineLabel(engine))} search results"
            loading="eager"
            referrerpolicy="strict-origin-when-cross-origin"
            sandbox="allow-forms allow-scripts allow-same-origin allow-downloads allow-modals allow-pointer-lock allow-presentation"
            allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
          ></iframe>
          <div class="site-frame-note">
            CELL keeps the page inside this panel. Some websites block embedding or deliberately open links in separate windows; those actions are restricted here rather than sending you out of CELL. A website that blocks embedding cannot be made to load by a static webpage.
          </div>
        </div>
      </div>`;
  }

  function renderSite(data) {
    const url = data.url || '';
    const title = data.title || shortHost(url);
    return `
      <div class="page-wrap">
        <div class="search-summary">
          <div class="search-query">
            <div class="eyebrow">WEBSITE · INSIDE CELL</div>
            <h1>${escapeHTML(title)}</h1>
            <p>${escapeHTML(url)}</p>
          </div>
          <button class="small-button" data-reload-frame>Refresh page</button>
        </div>
        <div class="site-frame-wrap">
          <div class="site-frame-head">
            <strong>${escapeHTML(title)}</strong>
            <span>${escapeHTML(shortHost(url))}</span>
          </div>
          <iframe
            id="cellContentFrame"
            class="site-frame"
            src="${escapeHTML(url)}"
            title="${escapeHTML(title)}"
            loading="eager"
            referrerpolicy="strict-origin-when-cross-origin"
            sandbox="allow-forms allow-scripts allow-same-origin allow-downloads allow-modals allow-pointer-lock allow-presentation"
            allow="fullscreen; autoplay; encrypted-media; picture-in-picture"
          ></iframe>
          <div class="site-frame-note">
            This website is running inside CELL. Links that try to open a popup or replace the whole CELL page are blocked so you stay here. Some websites require a full browser tab or disallow embedded viewing, so those pages or links may not work inside CELL.
          </div>
        </div>
      </div>`;
  }

  const APPS = [
    ['calculator','＋','Calculator','A clean everyday calculator.','UTILITY'],
    ['notes','✎','Notes','A notepad that saves automatically.','PRODUCTIVITY'],
    ['clock','◷','Clock','A live clock and date display.','UTILITY'],
    ['tasks','☑','Tasks','A checklist for the things you need to do.','PRODUCTIVITY'],
    ['timer','◴','Focus timer','A 25-minute focus session timer.','PRODUCTIVITY']
  ];

  function renderApps() {
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Your apps.</h1><p class="page-subtitle">Small tools built into your workspace. Your notes and tasks are stored locally in this browser.</p><div class="card-grid">${APPS.map(app => `<button class="app-card" data-view="${app[0]}"><span class="app-icon">${app[1]}</span><strong>${app[2]}</strong><p>${app[3]}</p><span class="category-tag">${app[4]}</span></button>`).join('')}</div><div class="notice"><strong>App library:</strong> These built-in tools work directly in CELL. An expandable app catalog can be added later for apps you have permission to use.</div></div>`;
  }

  function renderGames() {
    return `<div class="page-wrap"><div class="eyebrow">CELL ARCADE</div><h1 class="page-title">Game library.</h1><p class="page-subtitle">A dedicated place for browser games, with room for categories, favorites, and a growing catalog.</p><div class="empty-arcade"><div class="big">▸</div><h3>Your arcade is ready for games.</h3><p>The catalog interface is not populated yet. The game catalog can be expanded later with games that are allowed to be hosted and run in ChromeOS.</p></div></div>`;
  }

  function renderSettings() {
    return `
      <div class="page-wrap"><div class="eyebrow">PERSONALIZE YOUR WORKSPACE</div><h1 class="page-title">Settings.</h1><p class="page-subtitle">Adjust the look and behavior of CELL. Your preferences are saved in this browser.</p>
        <div class="settings-grid">
          <section class="setting-card"><h3>Appearance</h3><p>Choose a light or dark interface and your favorite accent color.</p>
            <label class="setting-row"><span>Color theme</span><select id="themeSelect"><option value="dark" ${state.theme==='dark'?'selected':''}>Dark</option><option value="light" ${state.theme==='light'?'selected':''}>Light</option></select></label>
            <div class="setting-row"><span>Accent color</span><div class="swatches">${Object.entries(ACCENTS).map(([key,item])=>`<button class="swatch ${state.accent===key?'selected':''}" style="background:${item.color}" data-accent="${key}" aria-label="${key} accent"></button>`).join('')}</div></div>
            <label class="setting-row"><span>Compact layout</span><input id="compactToggle" type="checkbox" ${state.compact?'checked':''}></label>
          </section>
          <section class="setting-card"><h3>Background</h3><p>Pick a preset or upload a picture for your own CELL wallpaper.</p>
            <div class="setting-row"><span>Wallpapers</span><div class="wallpapers">${['aurora','violet','ocean','sunset','grid'].map(key=>`<button class="wallpaper ${!state.customWallpaper&&state.wallpaper===key?'selected':''}" data-wall="${key}" aria-label="${key} wallpaper" title="${key}"></button>`).join('')}</div></div>
            <div class="setting-row"><span>Upload your image</span><label class="upload-label" for="wallpaperFile">＋ Choose image</label><input class="file-input" id="wallpaperFile" type="file" accept="image/png,image/jpeg,image/webp"></div>
            <div class="setting-row"><span>Remove custom image</span><button class="secondary-button" id="resetWallpaper">Reset</button></div>
          </section>
          <section class="setting-card"><h3>Search & browsing</h3><p>Choose the search provider used by the homepage and address bar.</p>
            <label class="setting-row"><span>Default search engine</span><select id="engineSelect"><option value="bing" ${state.searchEngine==='bing'?'selected':''}>Bing</option><option value="duckduckgo" ${state.searchEngine==='duckduckgo'?'selected':''}>DuckDuckGo</option><option value="google" ${state.searchEngine==='google'?'selected':''}>Google</option></select></label>
            <div class="setting-row"><span>Search results</span><strong>Try inside CELL</strong></div>
          </section>
          <section class="setting-card"><h3>Saved data</h3><p>These items are saved locally in this browser, not synced to an account.</p>
            <div class="setting-row"><span>Bookmarks</span><strong>${state.bookmarks.length}</strong></div><div class="setting-row"><span>History entries</span><strong>${state.history.length}</strong></div><div class="setting-row"><span>Tasks</span><strong>${state.tasks.length}</strong></div>
            <div class="setting-row"><span>Clear history</span><button class="secondary-button" id="clearHistory">Clear history</button></div>
            <div class="setting-row"><span>Clear notes and tasks</span><button class="danger-button" id="clearPersonalData">Clear data</button></div>
          </section>
          <section class="setting-card"><h3>About CELL</h3><p>A lightweight web workspace made with HTML, CSS, and JavaScript.</p><div class="setting-row"><span>Version</span><strong>1.0.3</strong></div><div class="setting-row"><span>Platform</span><strong>Chrome / ChromeOS</strong></div><div class="setting-row"><span>Storage</span><strong>This browser</strong></div></section>
        </div>
        <div class="notice"><strong>Browsing limitation:</strong> CELL tries to show search results and websites inside this workspace. Some sites deliberately block being embedded or restrict sign-ins, videos, and page navigation. A normal GitHub Pages site cannot override those rules or bypass network restrictions; when a site blocks embedding, it may not be viewable here.</div>
      </div>`;
  }

  function renderBookmarks() {
    return `<div class="page-wrap"><div class="eyebrow">YOUR SAVED PLACES</div><h1 class="page-title">Bookmarks.</h1><p class="page-subtitle">Keep the websites you visit most close at hand.</p>
      <form class="form-row" id="bookmarkForm"><input id="bookmarkName" placeholder="Bookmark name" aria-label="Bookmark name"><input id="bookmarkAddress" placeholder="https://example.com" aria-label="Website address"><button class="primary-button" type="submit">＋ Add bookmark</button></form>
      <div class="bookmark-list">${state.bookmarks.length?state.bookmarks.map((item,index)=>`<div class="list-row"><span class="row-icon">☆</span><div class="row-main"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.url)}</small></div><button class="small-button" data-open-url="${escapeHTML(item.url)}">Open</button><button class="small-button" data-remove-bookmark="${index}">Remove</button></div>`).join(''):'<div class="empty-state">No bookmarks saved yet. Add one above.</div>'}</div>
    </div>`;
  }

  function renderHistory() {
    return `<div class="page-wrap"><div class="eyebrow">RECENT ACTIVITY</div><h1 class="page-title">History.</h1><p class="page-subtitle">Searches and website pages opened inside CELL.</p><div class="bookmark-list">${state.history.length?state.history.map((item,index)=>`<div class="list-row"><span class="row-icon">${item.kind==='search'?'⌕':'◷'}</span><div class="row-main"><strong>${escapeHTML(item.title)}</strong><small>${escapeHTML(item.url)} · ${new Date(item.visitedAt).toLocaleString()}</small></div><button class="small-button" data-history-index="${index}">Open</button></div>`).join(''):'<div class="empty-state">Nothing here yet. Your recent activity will appear here.</div>'}</div>${state.history.length?'<div style="margin-top:14px"><button class="danger-button" id="clearHistoryPage">Clear history</button></div>':''}</div>`;
  }

  function renderCalculator() {
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Calculator.</h1><p class="page-subtitle">A quick calculator that stays in your CELL workspace.</p><div class="tool-panel"><input class="calc-display" id="calcDisplay" value="${escapeHTML(calculatorExpression)}" placeholder="0" aria-label="Calculator display" readonly><div class="calc-grid">${['C','(',')','÷','7','8','9','×','4','5','6','−','1','2','3','+','0','.','%','='].map(key=>`<button class="calc-key ${['÷','×','−','+','%'].includes(key)?'operator':''} ${key==='='?'equals':''}" data-calc="${key}">${key}</button>`).join('')}</div></div></div>`;
  }

  function renderNotes() {
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Notes.</h1><p class="page-subtitle">A simple scratchpad. Changes save automatically in this browser.</p><div class="tool-panel"><textarea class="notes-area" id="notesArea" placeholder="Start typing your notes…">${escapeHTML(state.notes)}</textarea><div class="section-head" style="margin:12px 0 0"><p id="notesSaveStatus">Saved on this device.</p><button class="link-button" id="clearNotes">CLEAR NOTES</button></div></div></div>`;
  }

  function renderClock() {
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Clock.</h1><p class="page-subtitle">Your device's local time and date.</p><div class="tool-panel clock-tool"><div class="clock-time" id="clockTime">--:--</div><div class="clock-date" id="clockDate"></div></div></div>`;
  }

  function renderTasks() {
    const remaining = state.tasks.filter(task=>!task.done).length;
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Tasks.</h1><p class="page-subtitle">${remaining} task${remaining===1?'':'s'} remaining. Your checklist is saved locally.</p><div class="tool-panel"><form class="form-row" id="taskForm"><input class="task-input" id="taskInput" maxlength="120" placeholder="Add a task…" aria-label="New task"><button class="primary-button" type="submit">＋ Add task</button></form><div>${state.tasks.length?state.tasks.map((task,index)=>`<div class="list-row"><input class="task-checkbox" type="checkbox" data-task-check="${index}" ${task.done?'checked':''}><div class="row-main"><strong class="${task.done?'task-done':''}">${escapeHTML(task.text)}</strong><small>${task.done?'Completed':'To do'}</small></div><button class="small-button" data-task-remove="${index}">Remove</button></div>`).join(''):'<div class="empty-state">No tasks yet. Add one above.</div>'}</div></div></div>`;
  }

  function formatTimer(value) {
    return `${Math.floor(value/60).toString().padStart(2,'0')}:${(value%60).toString().padStart(2,'0')}`;
  }
  function renderTimer() {
    return `<div class="page-wrap"><div class="eyebrow">CELL TOOLBOX</div><h1 class="page-title">Focus timer.</h1><p class="page-subtitle">A simple 25-minute focus session. The timer continues while you switch CELL views.</p><div class="tool-panel clock-tool"><div class="timer-display" id="timerDisplay">${formatTimer(timerRemaining)}</div><div class="timer-actions"><button class="primary-button" id="timerStart">${timerRunning?'Pause':'Start focus'}</button><button class="secondary-button" id="timerReset">Reset 25:00</button></div></div></div>`;
  }

  function tickClock() {
    const now = new Date();
    if ($('#clockTime')) $('#clockTime').textContent = now.toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',second:'2-digit'});
    if ($('#clockDate')) $('#clockDate').textContent = now.toLocaleDateString([], {weekday:'long',year:'numeric',month:'long',day:'numeric'});
  }

  function render() {
    if (clockInterval) { clearInterval(clockInterval); clockInterval = null; }
    renderTabs();
    updateChrome();
    const tab = tabNow();
    const root = $('#viewRoot');
    const renderers = {
      home: renderHome, search: () => renderSearch(tab.data), site: () => renderSite(tab.data),
      apps: renderApps, games: renderGames, settings: renderSettings,
      bookmarks: renderBookmarks, history: renderHistory, calculator: renderCalculator,
      notes: renderNotes, clock: renderClock, tasks: renderTasks, timer: renderTimer
    };
    root.innerHTML = (renderers[tab.view] || renderHome)();
    bindGeneralContent();
    bindCurrentView();
    root.scrollTop = 0;
    if (tab.view === 'clock') { tickClock(); clockInterval = setInterval(tickClock, 1000); }
  }

  function bindCurrentView() {
    const tab = tabNow();
    if (tab.view === 'home') {
      $('#homeSearchForm')?.addEventListener('submit', event => { event.preventDefault(); runSearch($('#homeSearchInput').value, state.searchEngine); });
      $$('[data-history-url]').forEach(button => button.addEventListener('click', () => {
        if (button.dataset.historyKind === 'search') runSearch(button.dataset.historyQuery, button.dataset.historyEngine || state.searchEngine);
        else openWebsite(button.dataset.historyUrl, shortHost(button.dataset.historyUrl));
      }));
    }

    if (tab.view === 'search' || tab.view === 'site') {
      const frame = $('#cellContentFrame');
      frame?.addEventListener('load', () => {
        // Cross-origin frame contents intentionally remain inaccessible to CELL.
        // The visible note explains that some providers refuse to be embedded.
      });
    }

    if (tab.view === 'settings') bindSettings();
    if (tab.view === 'bookmarks') bindBookmarks();
    if (tab.view === 'history') bindHistory();
    if (tab.view === 'calculator') bindCalculator();
    if (tab.view === 'notes') bindNotes();
    if (tab.view === 'tasks') bindTasks();
    if (tab.view === 'timer') bindTimer();
  }

  function bindSettings() {
    $('#themeSelect')?.addEventListener('change', event => { state.theme = event.target.value; saveState(); applyAppearance(); toast('Theme updated.'); });
    $('#engineSelect')?.addEventListener('change', event => { state.searchEngine = event.target.value; saveState(); applyAppearance(); toast(`Search engine set to ${engineLabel()}.`); });
    $('#compactToggle')?.addEventListener('change', event => { state.compact = event.target.checked; saveState(); document.body.classList.toggle('compact-mode', state.compact); });
    $$('[data-accent]').forEach(button => button.addEventListener('click', () => { state.accent = button.dataset.accent; saveState(); applyAppearance(); render(); }));
    $$('[data-wall]').forEach(button => button.addEventListener('click', () => { state.wallpaper = button.dataset.wall; state.customWallpaper = ''; saveState(); applyAppearance(); render(); toast('Background updated.'); }));
    $('#wallpaperFile')?.addEventListener('change', handleWallpaperUpload);
    $('#resetWallpaper')?.addEventListener('click', () => { state.customWallpaper = ''; state.wallpaper = 'aurora'; saveState(); applyAppearance(); render(); toast('Wallpaper reset.'); });
    $('#clearHistory')?.addEventListener('click', () => { state.history = []; saveState(); render(); toast('History cleared.'); });
    $('#clearPersonalData')?.addEventListener('click', () => {
      if (!confirm('Clear your notes and task list? Bookmarks and theme settings will stay.')) return;
      state.notes = ''; state.tasks = []; saveState(); render(); toast('Notes and tasks cleared.');
    });
  }

  function handleWallpaperUpload(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) { toast('Choose a PNG, JPG, or WEBP image.'); return; }
    const reader = new FileReader();
    reader.onerror = () => toast('CELL could not read that image.');
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => toast('That image could not be opened.');
      image.onload = () => {
        const scale = Math.min(1, 1500 / image.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        const data = canvas.toDataURL('image/jpeg', .72);
        if (data.length > 1_000_000) { toast('Image is still too large. Try a smaller image.'); return; }
        state.customWallpaper = data; saveState(); applyAppearance(); render(); toast('Custom wallpaper saved on this device.');
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function bindBookmarks() {
    $('#bookmarkForm')?.addEventListener('submit', event => {
      event.preventDefault();
      const title = $('#bookmarkName').value.trim();
      const url = normalizeAddress($('#bookmarkAddress').value);
      if (!title || !url) { toast('Enter a name and a valid website address.'); return; }
      if (state.bookmarks.some(item => item.url === url)) { toast('That address is already bookmarked.'); return; }
      state.bookmarks.push({title,url}); saveState(); render(); toast('Bookmark added.');
    });
    $$('[data-remove-bookmark]').forEach(button => button.addEventListener('click', () => {
      state.bookmarks.splice(Number(button.dataset.removeBookmark),1); saveState(); render();
    }));
  }

  function bindHistory() {
    const clear = $('#clearHistoryPage');
    clear?.addEventListener('click', () => { state.history = []; saveState(); render(); toast('History cleared.'); });
    $$('[data-history-index]').forEach(button => button.addEventListener('click', () => {
      const item = state.history[Number(button.dataset.historyIndex)];
      if (!item) return;
      if (item.kind === 'search' && item.query) runSearch(item.query, item.engine || state.searchEngine);
      else openWebsite(item.url, shortHost(item.url));
    }));
  }

  function bindCalculator() {
    $$('[data-calc]').forEach(button => button.addEventListener('click', () => {
      const key = button.dataset.calc;
      if (key === 'C') calculatorExpression = '';
      else if (key === '=') {
        try {
          const expression = calculatorExpression.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');
          if (!expression || !/^[0-9+\-*/().% ]+$/.test(expression)) throw new Error('Invalid');
          const result = Function(`"use strict";return (${expression})`)();
          if (!Number.isFinite(result)) throw new Error('Invalid');
          calculatorExpression = String(Number(result.toFixed(10)));
        } catch { calculatorExpression = 'Error'; }
      } else {
        if (calculatorExpression === 'Error') calculatorExpression = '';
        calculatorExpression += key;
      }
      $('#calcDisplay').value = calculatorExpression;
    }));
  }

  function bindNotes() {
    let timeout;
    $('#notesArea').addEventListener('input', event => {
      state.notes = event.target.value;
      $('#notesSaveStatus').textContent = 'Saving…';
      clearTimeout(timeout);
      timeout = setTimeout(() => { saveState(); if ($('#notesSaveStatus')) $('#notesSaveStatus').textContent = 'Saved on this device.'; }, 300);
    });
    $('#clearNotes').addEventListener('click', () => {
      if (!confirm('Clear your notes?')) return;
      state.notes = ''; saveState(); $('#notesArea').value = ''; $('#notesSaveStatus').textContent = 'Notes cleared.';
    });
  }

  function bindTasks() {
    $('#taskForm')?.addEventListener('submit', event => {
      event.preventDefault(); const text = $('#taskInput').value.trim(); if (!text) return;
      state.tasks.unshift({id:makeId(),text,done:false}); saveState(); render(); $('#taskInput')?.focus();
    });
    $$('[data-task-check]').forEach(input => input.addEventListener('change', () => {
      const task = state.tasks[Number(input.dataset.taskCheck)]; if (task) task.done = input.checked; saveState(); render();
    }));
    $$('[data-task-remove]').forEach(button => button.addEventListener('click', () => {
      state.tasks.splice(Number(button.dataset.taskRemove),1); saveState(); render();
    }));
  }

  function updateTimer() {
    if ($('#timerDisplay')) $('#timerDisplay').textContent = formatTimer(timerRemaining);
    if ($('#timerStart')) $('#timerStart').textContent = timerRunning ? 'Pause' : 'Start focus';
  }
  function bindTimer() {
    $('#timerStart')?.addEventListener('click', () => {
      timerRunning = !timerRunning;
      if (timerRunning && !timerInterval) {
        timerInterval = setInterval(() => {
          if (timerRemaining > 0) timerRemaining--;
          else { timerRunning = false; clearInterval(timerInterval); timerInterval = null; toast('Focus session complete. Nice work!'); }
          updateTimer();
        },1000);
      } else if (!timerRunning && timerInterval) { clearInterval(timerInterval); timerInterval = null; }
      updateTimer();
    });
    $('#timerReset')?.addEventListener('click', () => {
      timerRunning = false; if (timerInterval) clearInterval(timerInterval); timerInterval = null; timerRemaining = 25*60; updateTimer();
    });
  }

  // Persistent browser chrome controls.
  $$('[data-view]').forEach(button => button.addEventListener('click', () => navigate(button.dataset.view)));
  $('[data-action="home"]')?.addEventListener('click', () => navigate('home'));
  $('#homeButton').addEventListener('click', () => navigate('home'));
  $('#newTabButton').addEventListener('click', () => openNewCellTab());
  $('#backButton').addEventListener('click', () => goToStack(tabNow().index - 1));
  $('#forwardButton').addEventListener('click', () => goToStack(tabNow().index + 1));
  $('#refreshButton').addEventListener('click', () => {
    const frame = $('#cellContentFrame');
    if (frame && ['site', 'search'].includes(tabNow().view)) {
      frame.src = frame.src;
      toast('Page refreshed inside CELL.');
    } else {
      render();
      toast('CELL workspace refreshed.');
    }
  });
  $('#addressForm').addEventListener('submit', event => { event.preventDefault(); submitAddress($('#addressInput').value); });
  $('#engineSelectTop').addEventListener('change', event => {
    const selectedEngine = event.target.value;
    state.searchEngine = selectedEngine;
    saveState();
    if (tabNow().view === 'search') {
      runSearch(tabNow().data.query, selectedEngine);
    } else {
      applyAppearance();
      toast(`Default search engine: ${engineLabel()}`);
    }
  });
  $('#bookmarkCurrent').addEventListener('click', () => {
    const last = state.lastOpened;
    if (!last?.url || last.kind === 'search') {
      toast('Open a website first. Search result pages themselves cannot be bookmarked here.');
      return;
    }
    const index = state.bookmarks.findIndex(item => item.url === last.url);
    if (index >= 0) {
      state.bookmarks.splice(index, 1);
      toast('Bookmark removed.');
    } else {
      state.bookmarks.push({ title: last.title || shortHost(last.url), url: last.url });
      toast('Bookmark saved.');
    }
    saveState();
    updateChrome();
  });
  $('#focusButton').addEventListener('click', () => {
    focusMode = !focusMode; document.body.classList.toggle('focus-mode',focusMode);
    toast(focusMode ? 'Focus mode on. Click the focus icon again after exiting focus mode with browser refresh, or press Escape.' : 'Focus mode off.');
  });

  // Do not capture Chrome browser shortcuts. Ctrl+T, Ctrl+W, Ctrl+L, and refresh
  // remain native Chrome commands; CELL only handles its own on-screen controls.


  applyAppearance();
  render();
})();
