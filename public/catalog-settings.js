// Page-specific layout only; card content stays in the shared product widget.
export function validateCatalogSettings(value, promoIds) {
  const fail = message => { throw new Error(message); };
  if (!value || Array.isArray(value) || typeof value !== 'object') fail('JSON должен быть объектом.');
  for (const key of Object.keys(value)) {
    if (!['recommendedOrder','promoOrder','promoAfter'].includes(key)) fail('Неизвестный параметр: '+key);
  }
  for (const key of ['recommendedOrder','promoOrder']) {
    if (value[key] === undefined) continue;
    if (!Array.isArray(value[key]) || value[key].some(item => typeof item !== 'string')) fail(key+' должен быть массивом строк.');
    if (new Set(value[key].map(item => item.trim().toLocaleLowerCase('ru'))).size !== value[key].length) fail(key+': повторяющиеся значения.');
  }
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

export function catalogLayout(products, settings, promos) {
  const ordered = products.map((product,index) => ({...product,type:'product',index}))
    .sort((a,b) => catalogProductRank(a,settings.recommendedOrder) - catalogProductRank(b,settings.recommendedOrder) || a.index - b.index);
  const ids = settings.promoOrder || promos.map(p => p.id);
  const promotions = ids.map(id => promos.find(p => p.id === id)).filter(Boolean);
  const result = [];
  const after = promotions.map((promo,i) => ({...promo,type:'promo',after:Math.min((settings.promoAfter || [5,7,11])[i],ordered.length - 1)}));
  result.push(...after.filter(p => p.after === -1));
  ordered.forEach((product,index) => { result.push(product,...after.filter(p => p.after === index)); });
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
