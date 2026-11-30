(() => {
  const storageKey = 'share-landing-theme';
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  let preference = null;
  let toggle;

  function readPreference() {
    try {
      const stored = localStorage.getItem(storageKey);
      return stored === 'dark' || stored === 'light' ? stored : null;
    } catch {
      return null;
    }
  }

  function applyTheme() {
    const theme = preference || (system.matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#000000' : '#f5f5f7';
    if (toggle) toggle.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  // Apply before the stylesheet loads to avoid a flash of the wrong theme.
  preference = readPreference();
  applyTheme();
  system.addEventListener('change', () => { if (!preference) applyTheme(); });
  window.addEventListener('storage', event => {
    if (event.key === storageKey || event.key === null) {
      preference = readPreference();
      applyTheme();
    }
  });
  document.addEventListener('DOMContentLoaded', () => {
    toggle = document.getElementById('themeToggle');
    applyTheme();
    toggle.addEventListener('click', () => {
      preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(storageKey, preference); } catch { /* Theme still works when storage is unavailable. */ }
      applyTheme();
    });
  });
})();
