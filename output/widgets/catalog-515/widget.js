(() => {
  const selector = '.site-widget-instance[data-widget-id="515"] .container-widget';
  const money = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 0});
  function render(widget) {
    const slider = widget.querySelector('.slider-inner.slick-initialized');
    if (slider && window.jQuery?.fn.slick) window.jQuery(slider).slick('unslick');

    const products = window.cbCardProducts || JSON.parse(document.getElementById('cb-card-products')?.textContent || '{}');
    for (const card of widget.querySelectorAll('.category-block')) {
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

(() => {
  function init(widget) {
    const list = widget.querySelector('.filter-tags');
    if (!list || list.getAttribute('role') === 'tablist') return;
    const tabs = [...list.querySelectorAll('.catalog-link[data-category]')];
    const panels = [...widget.querySelectorAll('.catalog-rows[data-category]')];
    const panelFor = tab => panels.find(panel => panel.dataset.category === tab.dataset.category);
    if (!tabs.length || !tabs.every(panelFor)) return;
    const prefix = 'cb-tabs-' + crypto.randomUUID();
    list.setAttribute('role', 'tablist');
    list.setAttribute('aria-label', 'Категории товаров');
    function activate(tab, focus = false) {
      for (const button of tabs) {
        const selected = button === tab;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', String(selected));
        button.tabIndex = selected ? 0 : -1;
        const panel = panelFor(button);
        panel.hidden = !selected;
        panel.classList.toggle('active', selected);
        if (selected) panel.querySelectorAll('img[data-src]').forEach(image => {
          image.src = image.dataset.src;
          image.removeAttribute('data-src');
        });
      }
      if (focus) {
        tab.focus({preventScroll:true});
        tab.scrollIntoView({block:'nearest',inline:'nearest'});
        widget.dispatchEvent(new CustomEvent('cb-ui:filter-change', {bubbles:true, detail:{category:tab.dataset.category, occasion:null}}));
      }
    }
    tabs.forEach((tab, i) => {
      const panel = panelFor(tab);
      tab.id = prefix + '-tab-' + i;
      panel.id = prefix + '-panel-' + i;
      tab.parentElement.setAttribute('role', 'presentation');
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', panel.id);
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tab.id);
      tab.addEventListener('click', event => { event.preventDefault(); activate(tab, true); });
      tab.addEventListener('keydown', event => {
        const next = {ArrowLeft:i-1, ArrowRight:i+1, Home:0, End:tabs.length-1, Enter:i, ' ':i}[event.key];
        if (typeof next !== 'number') return;
        event.preventDefault();
        activate(tabs[(next+tabs.length)%tabs.length], true);
      });
    });
    activate(tabs.find(tab => tab.classList.contains('active')) || tabs[0]);
  }
  function boot() {
    document.querySelectorAll('.site-widget-instance[data-widget-id="515"] .catalog_product').forEach(init);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, {once:true});
  else boot();
})();
