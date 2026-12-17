import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { restoreAssets } from '../lib/asset-restore.mjs';

test('restore rebuilds missing cache, localizes CSS, preserves existing files and retries failures', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'couturebook-assets-'));
  try {
    await fs.mkdir(path.join(root, 'data'));
    await fs.mkdir(path.join(root, 'public/assets/mirror'), { recursive: true });
    const assets = {
      'https://couturebook.ru/css/test.css': { local: '/assets/mirror/aaa.css' },
      'https://couturebook.ru/fonts/test.woff2': { local: '/assets/mirror/bbb.woff2' },
      'https://couturebook.ru/css/import.css': { local: '/assets/mirror/ccc.css' },
      'https://couturebook.ru/missing.js': { local: '/assets/mirror/ddd.js' }
    };
    const manifest = JSON.stringify({ assets });
    await fs.writeFile(path.join(root, 'data/assets.json'), manifest);
    await fs.writeFile(path.join(root, 'public/assets/mirror/ccc.css'), 'existing');
    const requests = [];
    const fetchAsset = async url => {
      requests.push(url);
      if (url.endsWith('missing.js')) return new Response('missing', { status: 404 });
      return new Response(url.endsWith('.css') ? '@import "import.css";a{src:url(../fonts/test.woff2);background:url(../photo.jpg)}' : 'font');
    };
    const result = await restoreAssets(root, { fetchAsset });
    assert.equal(result.restored, 2);
    assert.equal(result.failures.length, 1);
    const css = await fs.readFile(path.join(root, 'public/assets/mirror/aaa.css'), 'utf8');
    assert.match(css, /@import "\/assets\/mirror\/ccc.css"/);
    assert.match(css, /url\("\/assets\/mirror\/bbb.woff2"\)/);
    assert.match(css, /https:\/\/couturebook.ru\/photo.jpg/);
    assert.equal(await fs.readFile(path.join(root, 'public/assets/mirror/ccc.css'), 'utf8'), 'existing');
    assert.equal(await fs.readFile(path.join(root, 'data/assets.json'), 'utf8'), manifest);
    requests.length = 0;
    await restoreAssets(root, { fetchAsset });
    assert.deepEqual(requests, ['https://couturebook.ru/missing.js']);
    assert.deepEqual((await fs.readdir(path.join(root, 'public/assets/mirror'))).sort(), ['aaa.css', 'bbb.woff2', 'ccc.css']);
  } finally { await fs.rm(root, { recursive: true, force: true, maxRetries: 3 }); }
});

test('restore rejects HTML disguised as an asset and uses working Inter sources', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'couturebook-assets-'));
  try {
    await fs.mkdir(path.join(root, 'data'));
    await fs.writeFile(path.join(root, 'data/assets.json'), JSON.stringify({ assets: {
      'https://couturebook.ru/test.js': { local: '/assets/mirror/aaa.js' },
      'https://static0.wow2print.com/widgets/fd3eb6b0988042e44bb608725c44b501/assets/Inter-Light.ttf': { local: '/assets/mirror/bbb.ttf' }
    } }));
    const requests = [];
    const result = await restoreAssets(root, { fetchAsset: async url => {
      requests.push(url);
      return new Response(url.endsWith('.ttf') ? 'font' : '<html>', { headers: { 'Content-Type': url.endsWith('.ttf') ? 'font/ttf' : 'text/html' } });
    } });
    assert.equal(result.restored, 1);
    assert.equal(result.failures.length, 1);
    assert.ok(requests.includes('https://couturebook.ru/fonts/Inter-Light.ttf'));
    await assert.rejects(fs.access(path.join(root, 'public/assets/mirror/aaa.js')));
  } finally { await fs.rm(root, { recursive: true, force: true, maxRetries: 3 }); }
});
