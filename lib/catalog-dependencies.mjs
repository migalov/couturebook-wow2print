// Keep the native CMS catalog instead of the site's catalog-page replacement.
export function removeCatalogDependencies($, assets = {}) {
  const isCatalog = value => {
    try { return /\/catalog-page\.(css|js)$/i.test(new URL(value, 'https://couturebook.ru/').pathname); }
    catch { return false; }
  };
  const mirrored = new Set(Object.entries(assets).filter(([url]) => isCatalog(url)).map(([, asset]) => asset.local));
  $('link[href],script[src]').each((i, node) => {
    const element = $(node), value = element.attr(node.tagName === 'link' ? 'href' : 'src');
    if (isCatalog(value) || mirrored.has(value?.split(/[?#]/)[0])) element.remove();
  });
}
