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
