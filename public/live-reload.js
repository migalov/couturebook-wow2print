(() => {
  // The parent admin/UI-kit page owns refreshes of its preview frames.
  if (window.top !== window) return;
  let revision, pending = false;
  async function check() {
    try {
      const response = await fetch('/api/live-reload', { cache: 'no-store' });
      if (!response.ok) return;
      const next = (await response.json()).revision;
      if (revision && revision !== next) pending = true;
      revision = next;
      if (pending && window.dispatchEvent(new Event('cb:before-live-reload', { cancelable: true }))) location.reload();
    } catch { /* Retry after a server restart. */ }
    finally { setTimeout(check, 1000); }
  }
  check();
})();
