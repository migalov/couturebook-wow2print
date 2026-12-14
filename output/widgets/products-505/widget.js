(() => {
  const selector = '.site-widget-instance[data-widget-id="505"] .widget-products';
  const money = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 0});
  function render(widget) {
    const slider = widget.querySelector('.slider-inner.slick-initialized');
    if (slider && window.jQuery?.fn.slick) window.jQuery(slider).slick('unslick');

    const products = window.cbCardProducts || JSON.parse(document.getElementById('cb-card-products')?.textContent || '{}');
    for (const card of widget.querySelectorAll('.widget-products__item')) {
      const title = card.querySelector('.category-title');
      const link = card.querySelector('a.category-title[href], .widget-products__item-image a[href]');
      const item = link && products[link.pathname.replace(/\/$/, '')];
      if (title && item && (item.shortTitle || item.collectionLabel || item.description)) {
        const copy = document.createElement('div');
        copy.className = 'cb-widget-copy';
        function append(tag, className, value) {
          const element = document.createElement(tag);
          element.className = className;
          element.textContent = value.replace(/[ \t]+/g, ' ').replace(/(^|\s)(и|в|во|к|с|со|на|для|по|от|до|без|из|не|или|под|за) (?=\S)/giu, '$1$2\u00a0');
          copy.append(element);
          return element;
        }
        if (item.collectionLabel) append('span', 'cb-book-collection', item.collectionLabel);
        append('a', 'cb-book-name', item.shortTitle || title.textContent.trim()).href = link.href;
        if (item.description) append('p', 'cb-book-description', item.description);
        const previous = card.querySelector('.cb-widget-copy');
        if (previous) previous.replaceWith(copy);
        else (title.closest('h3') || title).after(copy);
      }
      const price = card.querySelector('.price');
      const amount = price && [...price.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.data));
      if (!amount) continue;
      const number = Number(amount.data.replace(/\s/g, '').replace(',', '.'));
      if (Number.isFinite(number)) amount.data = money.format(number) + '\u00a0';
    }
  }
  function boot() {
    document.querySelectorAll(selector).forEach(widget => {
      render(widget);
      // CMS may initialize Slick after DOMContentLoaded.
      const track = widget.querySelector('.slider-inner');
      if (track) new MutationObserver(() => {
        if (track.classList.contains('slick-initialized')) render(widget);
      }).observe(track, {attributes: true, attributeFilter: ['class']});
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
})();
