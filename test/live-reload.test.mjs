import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { setTimeout as delay } from 'node:timers/promises';
import { liveReload, injectLiveReload } from '../lib/live-reload.mjs';

test('content edits change revision; history and output do not', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'cb-reload-'));
  for (const dir of ['pages', 'data/history', 'output']) await fs.mkdir(path.join(root, dir), { recursive: true });
  const reload = liveReload(root);
  try {
    const initial = reload.revision();
    await fs.writeFile(path.join(root, 'pages/test.html'), 'test');
    for (let n = 0; n < 30 && reload.revision() === initial; n++) await delay(100);
    assert.notEqual(reload.revision(), initial);
    const next = reload.revision();
    await fs.writeFile(path.join(root, 'data/history/test.html'), 'history');
    await fs.writeFile(path.join(root, 'output/test.html'), 'export');
    await delay(600);
    assert.equal(reload.revision(), next);
  } finally { reload.close(); await fs.rm(root, { recursive: true, force: true }); }
});

test('HTTP injection and deferred reload preserve unsaved editor work', async () => {
  assert.match(injectLiveReload('<body>test</body>'), /live-reload.js.*<\/body>/);
  let version = 'a', dirty = true, reloads = 0, tick;
  const window = { dispatchEvent: () => !dirty }; window.top = window;
  vm.runInNewContext(await fs.readFile(new URL('../public/live-reload.js', import.meta.url), 'utf8'), {
    window, Event, location: { reload() { reloads++; } },
    fetch: async () => ({ ok: true, json: async () => ({ revision: version }) }),
    setTimeout(callback) { tick = callback; }
  });
  await delay(0);
  version = 'b'; await tick();
  assert.equal(reloads, 0);
  dirty = false; await tick();
  assert.equal(reloads, 1);
});
