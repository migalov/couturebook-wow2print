import fs from 'node:fs/promises';
import path from 'node:path';

const hosts = new Set(['couturebook.ru', 'static0.wow2print.com', 'code.jquery.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);
// These retired widget URLs return a 77-byte HTML page, even with HTTP 200.
const replacements = new Map(['Light', 'Regular'].map(weight => [
  `https://static0.wow2print.com/widgets/fd3eb6b0988042e44bb608725c44b501/assets/Inter-${weight}.ttf`,
  `https://couturebook.ru/fonts/Inter-${weight}.ttf`
]));
function validateUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !hosts.has(url.hostname) || url.port || url.username || url.password) throw Error('Unsupported asset URL');
  return url.href;
}

// Rebuild the ignored cache from its manifest without importing pages or changing authoring files.
export async function restoreAssets(root, { fetchAsset = fetch, onProgress = () => {} } = {}) {
  const { assets } = JSON.parse(await fs.readFile(path.join(root, 'data/assets.json'), 'utf8'));
  const missing = [];
  for (const [url, entry] of Object.entries(assets)) {
    if (!/^\/assets\/(?:mirror\/)?[a-z0-9_-]+\.[a-z0-9]+$/i.test(entry.local)) throw Error('Invalid mirror path');
    const filename = path.join(root, 'public', entry.local);
    try { await fs.access(filename); } catch { missing.push({ url, filename }); }
  }
  const result = { missing: missing.length, restored: 0, failures: [] };
  if (!missing.length) return result;
  onProgress(`Отсутствует ресурсов: ${missing.length}. Восстанавливаю локальные копии…`);
  await fs.mkdir(path.join(root, 'public/assets/mirror'), { recursive: true });
  function localizeCss(css, base) {
    const resolve = value => {
      if (/^(data:|blob:|#)/i.test(value)) return value;
      const url = new URL(value, base).href;
      return assets[url]?.local || url;
    };
    return css.replace(/url\(\s*(['"]?)([^'"\)]+)\1\s*\)/gi, (_, quote, value) => `url("${resolve(value.trim())}")`)
      .replace(/(@import\s+)(['"])([^'"]+)\2/gi, (_, prefix, quote, value) => `${prefix}${quote}${resolve(value)}${quote}`);
  }
  async function restore({ url, filename }) {
    try {
      const signal = AbortSignal.timeout(30000);
      let current = validateUrl(replacements.get(url) || url), response;
      for (let redirects = 0; redirects < 5; redirects++) {
        response = await fetchAsset(current, { signal, redirect: 'manual' });
        if (![301, 302, 303, 307, 308].includes(response.status)) break;
        await response.body?.cancel();
        current = validateUrl(new URL(response.headers.get('location'), current).href);
      }
      if (!response.ok) throw Error(`HTTP ${response.status}`);
      if (/text\/html/i.test(response.headers.get('content-type') || '')) throw Error('Получен HTML вместо ресурса');
      let bytes = Buffer.from(await response.arrayBuffer());
      if (filename.endsWith('.css')) bytes = Buffer.from(localizeCss(bytes.toString('utf8'), current));
      const temporary = filename + '.tmp';
      try {
        await fs.writeFile(temporary, bytes);
        await fs.rename(temporary, filename);
      } finally { await fs.rm(temporary, { force: true }); }
      result.restored++;
    } catch (error) {
      result.failures.push({ url, error: error.cause?.code || error.message });
    }
  }
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(8, missing.length) }, async () => {
    while (cursor < missing.length) {
      await restore(missing[cursor++]);
      const completed = result.restored + result.failures.length;
      if (completed % 100 === 0) onProgress(`Проверено ресурсов: ${completed}/${missing.length}`);
    }
  }));
  return result;
}
