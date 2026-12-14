// wow2print: the page owns the kicker, the widget supplies the heading and products.
(() => {
  function mount(section) {
    const header = section.querySelector(':scope > .cb-collection-heading');
    const instance = section.querySelector(':scope > .site-widget-instance');
    const widget = instance?.querySelector('.widget-products');
    if (!header || !widget || section.querySelector(':scope > .cb-native-catalog')) return;
    const slider = widget.querySelector('.slider-inner.slick-initialized');
    if (slider && window.jQuery?.fn.slick) window.jQuery(slider).slick('unslick');
    const cards = [...widget.querySelectorAll('.widget-products__item')].filter(card => !card.closest('.slick-cloned'));
    if (!cards.length) return;
    const title = widget.querySelector('.widget-products-title');
    if (title && !header.querySelector('h2')) {
      const heading = document.createElement('h2');
      heading.append(...title.childNodes);
      header.append(heading);
    }
    const catalog = document.createElement('div');
    catalog.className = 'cb-native-catalog';
    const grid = document.createElement('div');
    grid.className = 'cb-native-catalog__grid';
    catalog.append(grid);
    for (const card of cards) {
      // The mobile template puts the product URL on the image only.
      const mobile = card.querySelector('h3.category-title');
      const href = card.querySelector('.widget-products__item-image a[href]')?.getAttribute('href');
      if (mobile && href) {
        const link = document.createElement('a');
        link.className = 'category-title';
        link.href = href;
        link.textContent = mobile.textContent.trim();
        mobile.className = '';
        mobile.replaceChildren(link);
      }
      card.classList.remove('col');
      card.querySelectorAll('script,style,.cb-widget-copy,.cb-card-override').forEach(node => node.remove());
      card.querySelector('.widget-products__item-image a[id]')?.removeAttribute('id');
      grid.append(card);
    }
    instance.replaceWith(catalog);
  }
  function boot() {
    document.querySelectorAll('.cb-status-related').forEach(mount);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
})();
