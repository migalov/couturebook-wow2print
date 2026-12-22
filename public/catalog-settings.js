// Page-specific layout only; card content stays in the shared product widget.
export function validateCatalogSettings(value, promoIds) {
  const fail = message => { throw new Error(message); };
  if (!value || Array.isArray(value) || typeof value !== 'object') fail('JSON должен быть объектом.');
  for (const key of Object.keys(value)) {
    if (!['recommendedOrder','promoOrder','promoAfter','hiddenProductPaths','hiddenProductUrlFragments'].includes(key)) fail('Неизвестный параметр: '+key);
  }
  for (const key of ['recommendedOrder','promoOrder','hiddenProductPaths','hiddenProductUrlFragments']) {
    if (value[key] === undefined) continue;
    if (!Array.isArray(value[key]) || value[key].some(item => typeof item !== 'string')) fail(key+' должен быть массивом строк.');
    if (new Set(value[key].map(item => item.trim().toLocaleLowerCase('ru'))).size !== value[key].length) fail(key+': повторяющиеся значения.');
  }
  if (value.hiddenProductPaths?.some(path => !/^\/[^?#\s]+$/.test(path))) fail('Укажите путь товара без параметров.');
  if (value.hiddenProductUrlFragments?.some(key => !key.trim())) fail('Укажите непустой фрагмент адреса.');
  if (value.recommendedOrder?.some(key => !key.trim() || (/[/?:#]/.test(key) && !/^\/produkciya\/[^/?#\s]+$/.test(key)))) fail('Укажите часть заголовка, slug или путь /produkciya/адрес-товара.');
  if (value.promoOrder?.some(id => !promoIds.includes(id))) fail('В promoOrder есть неизвестный промоблок.');
  if (value.promoAfter !== undefined && (!Array.isArray(value.promoAfter) || value.promoAfter.length !== (value.promoOrder ?? promoIds).length || value.promoAfter.some(n => !Number.isSafeInteger(n) || n < -1))) fail('promoAfter: нужна одна целая позиция от -1 для каждого промоблока.');
  return value;
}

// Also embedded in the portable classic runtime by sync-collection-catalogs.mjs.
export function catalogProductRank(product, order = []) {
  const normalize = value => String(value || '').normalize('NFC').replace(/ё/gi, 'е').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru');
  const path = normalize(product.path).replace(/\/$/, '');
  const slug = path.split('/').pop();
  const titles = [product.title, product.shortTitle].map(normalize);
  const index = order.findIndex(value => {
    const key = normalize(value);
    if (!key) return false;
    if (key.startsWith('/')) return key === path;
    return key === slug || titles.some(title => title.includes(key));
  });
  return index < 0 ? Infinity : index;
}

export function catalogProductHidden(path, settings) {
  return settings.hiddenProductPaths?.includes(path) ||
    !!settings.hiddenProductUrlFragments?.some(key => path.toLowerCase().includes(key.trim().toLowerCase()));
}

export function toggleCatalogProduct(path, products, settings) {
  const paths = new Set(settings.hiddenProductPaths);
  const next = {...settings};
  if (catalogProductHidden(path, settings)) {
    paths.delete(path);
    // Keep siblings hidden when an old fragment matched several products.
    if (settings.hiddenProductUrlFragments) {
      next.hiddenProductUrlFragments = settings.hiddenProductUrlFragments.filter(key =>
        !path.toLowerCase().includes(key.trim().toLowerCase()));
      for (const product of products) {
        if (product.path !== path && catalogProductHidden(product.path, settings) &&
            !catalogProductHidden(product.path, next)) paths.add(product.path);
      }
    }
  } else paths.add(path);
  next.hiddenProductPaths = [...paths];
  return next;
}

export function catalogLayout(products, settings, promos) {
  const ordered = products.map((product,index) => ({...product,type:'product',index,visible:!catalogProductHidden(product.path,settings)}))
    .sort((a,b) => catalogProductRank(a,settings.recommendedOrder) - catalogProductRank(b,settings.recommendedOrder) || a.index - b.index);
  const ids = settings.promoOrder || promos.map(p => p.id);
  const promotions = ids.map(id => promos.find(p => p.id === id)).filter(Boolean);
  const result = [];
  const visible = ordered.filter(p => p.visible);
  const after = promotions.map((promo,i) => ({...promo,type:'promo',after:Math.min((settings.promoAfter || [5,7,11])[i],visible.length - 1)}));
  result.push(...after.filter(p => p.after === -1));
  let index = 0;
  for (const product of ordered) {
    result.push(product);
    if (product.visible) {
      result.push(...after.filter(p => p.after === index));
      index++;
    }
  }
  return result;
}

export function catalogSettingsFromLayout(layout, settings = {}) {
  const result = {...settings,recommendedOrder:[],promoOrder:[],promoAfter:[]};
  let count = 0;
  for (const item of layout) {
    if (item.type === 'product') { result.recommendedOrder.push(item.path.split('/').pop());if(item.visible!==false)count++; }
    else { result.promoOrder.push(item.id);result.promoAfter.push(count - 1); }
  }
  return result;
}

export const catalogSelector = 'script#cb-status-product-data,script#cb-collection-catalog-settings';

// Photocards stores presentation and product exclusions in the same JSON as the order.
export function catalogOrder(config) {
  const values = JSON.parse(config.textContent);
  if (config.id !== 'cb-collection-catalog-settings') return values;
  const {recommendedOrder, promoOrder, promoAfter, hiddenProductPaths, hiddenProductUrlFragments} = values;
  return {recommendedOrder, promoOrder, promoAfter, hiddenProductPaths, hiddenProductUrlFragments};
}

export function updateCatalogOrder(source, config, order) {
  const settings = config.id === 'cb-collection-catalog-settings'
    ? {...JSON.parse(config.textContent), recommendedOrder:undefined,
       ...('promoOrder' in order ? {promoAfter:undefined} : {}), ...order} : order;
  const json = JSON.stringify(settings,null,2).replaceAll('<','\\u003c');
  const html = source.replace(/(<script\b[^>]*\bid=["'](?:cb-status-product-data|cb-collection-catalog-settings)["'][^>]*>)[\s\S]*?(<\/script\s*>)/i,
    (_,open,close)=>open+'\n'+json+'\n'+close);
  return {html,json,settings};
}

// Keep the imported cards outside the CMS grid and the editable order JSON.
export function updateCatalogProducts(html,extraHtml,version) {
  html=html.replace(/<template data-cb-extra-products(?:="")?>[\s\S]*?<\/template>\s*/i,'');
  if(extraHtml)html=html.replace(/<script\b[^>]*\bid=["'](?:cb-status-product-data|cb-collection-catalog-settings)["'][^>]*>/i,
    tag=>`<template data-cb-extra-products>${extraHtml}</template>\n${tag}`);
  return html.replace(/(\/js\/cb-native-catalog\.js)\?v=[\w-]+/g,'$1?v='+version);
}
