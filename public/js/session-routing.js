(() => {
  const isDashboard = window.location.pathname === '/dashboard';

  function enforceSessionRoute() {
    let payload = null;
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '=')));
      } catch { /* Malformed sessions should use the sign-in flow. */ }
    }
    const signedIn = !!payload && Number.isFinite(payload.exp) && Date.now() < payload.exp * 1000;
    if (token && !signedIn) {
      localStorage.removeItem('token');
      localStorage.removeItem('currentFolder');
    }
    if (!isDashboard && signedIn) {
      // Returning from browser history always enters the library root.
      localStorage.removeItem('currentFolder');
      document.documentElement.style.visibility = 'hidden';
      window.location.replace('/dashboard');
    } else if (isDashboard && !signedIn) {
      document.documentElement.style.visibility = 'hidden';
      window.location.replace('/');
    } else {
      document.documentElement.style.visibility = '';
    }
  }

  // Run before rendering and when Back/Forward restores a cached document.
  enforceSessionRoute();
  window.addEventListener('pageshow', enforceSessionRoute);
  window.addEventListener('storage', event => {
    if (event.key === 'token' || event.key === null) enforceSessionRoute();
  });
})();
