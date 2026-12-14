import { watch } from 'node:fs';
import { randomUUID } from 'node:crypto';

export function liveReload(root) {
  let revision = randomUUID(), timer;
  const watcher = watch(root, { recursive: true }, (_event, filename) => {
    const name = String(filename || '').replaceAll('\\', '/');
    if (!/^(public|pages|products|widgets|layout|data|ui-blocks|imports)\//.test(name)) return;
    if (/^(data\/history|data\/catalog-snapshots|imports\/.*\/source\.html)(\/|$)/.test(name) || name.endsWith('.tmp')) return;
    clearTimeout(timer);
    timer = setTimeout(() => { revision = randomUUID(); }, 250);
  });
  watcher.unref();
  return {
    revision: () => revision,
    close() { clearTimeout(timer); watcher.close(); }
  };
}

// Added only to local HTTP responses, never to stored or exported CMS code.
export function injectLiveReload(html) {
  const script = '<script src="/live-reload.js" defer></script>';
  return html.includes('</body>') ? html.replace('</body>', script + '</body>') : html + script;
}
