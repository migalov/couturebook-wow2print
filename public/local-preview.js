// This code runs only in local previews. Exported CMS areas keep their original code.
document.addEventListener('submit',event => event.preventDefault(),true);
document.addEventListener('click',event => {
  const calculator = event.target.closest('.btn-create-layout,.product-add-cart,#create-order-button,.btn-add-cart');
  if (calculator) { event.preventDefault(); event.stopImmediatePropagation(); }
},true);
document.querySelectorAll('input[name="YUPE_TOKEN"]').forEach(input => input.remove());
document.querySelectorAll('.cookie-container,.b24-widget-button-wrapper').forEach(element => element.remove());
document.documentElement.toggleAttribute('data-cbh-home',Boolean(document.getElementById('cb-hero-main')));

// The product snapshot contains the paper descriptions but omits the CMS popover script.
if (document.querySelector('.cb-proof-start')) {
  const options = document.querySelector('.card-calculation-container[data-product-id="93"] .select-material-module .radio-modules-container');
  if (options) {
    const tip = document.createElement('div');
    tip.className = 'popover calc-popover';
    const copy = document.createElement('p');
    tip.append(copy);
    function showPaper(event) {
      const label = event.target.closest('label[data-desc]');
      const description = label?.dataset.desc.trim();
      if (!description) return tip.remove();
      copy.textContent = description;
      tip.style.top = (label.getBoundingClientRect().top - options.parentElement.getBoundingClientRect().top) + 'px';
      options.after(tip);
    }
    options.addEventListener('mouseover', showPaper);
    options.addEventListener('focusin', showPaper);
    options.addEventListener('click', showPaper);
    options.addEventListener('mouseleave', () => tip.remove());
    options.addEventListener('focusout', () => tip.remove());
  }
}

document.querySelectorAll('.cb-local-form[data-preview-form]').forEach(placeholder => {
  const frame = document.createElement('iframe');
  const key = placeholder.dataset.previewForm;
  frame.title = placeholder.closest('.request-section')?.querySelector('h2')?.textContent.trim() || 'Форма заявки';
  frame.sandbox = 'allow-scripts';
  frame.style.cssText = 'display:block;border:0;box-sizing:border-box;width:100%!important;min-width:100%!important;max-width:100%!important;height:680px;max-height:none!important';
  window.addEventListener('message', ({source,data}) => {
    if (source !== frame.contentWindow || data?.type !== 'cb-form-height') return;
    if (Number.isInteger(data.height) && data.height > 0 && data.height < 5000)
      frame.style.setProperty('height', data.height + 'px', 'important');
  });
  frame.src = '/preview-forms/' + encodeURIComponent(key) + '?embedded';
  placeholder.replaceWith(frame);
});

// Local shells omit the remote AJAX handler. Use one real CMS response per selection.
(() => {
  const marker = document.querySelector('[data-cb-native-catalog]');
  const install = document.querySelector('#cb-catalog-install');
  if (install) install.dataset.localPreview = 'true';
  const categoryId = install?.dataset.cbCategoryId || marker?.dataset.cbCategoryId ||
    (marker ? 'status-collection' : install ? 'fotoknigi' : null);
  if (!categoryId) return;
  document.addEventListener('click', event => {
    if (!event.target.matches('.bg-content-site .tag-item')) return;
    event.stopImmediatePropagation();
    event.target.classList.toggle('active', event.target.checked);
  }, true);
  let request = 0;
  document.addEventListener('change', async event => {
    if (!event.target.matches('.bg-content-site .tag-item')) return;
    const current = ++request;
    const catalog = event.target.closest('.bg-content-site');
    const widget = catalog.querySelector('.widget-products');
    let status = document.getElementById('cb-local-catalog-status');
    if (!status) {
      status = document.createElement('p');
      status.id = 'cb-local-catalog-status';
      status.setAttribute('role','status');
      catalog.prepend(status);
    }
    const tags = [...catalog.querySelectorAll('.tag-item:checked')].map(n => n.dataset.tag).join(';');
    status.textContent = 'Загружаем каталог из CMS…';
    widget.setAttribute('aria-busy','true');
    try {
      const response = await fetch('/api/category-catalog/'+encodeURIComponent(categoryId)+'?tags='+encodeURIComponent(tags));
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Ошибка CMS');
      if (current !== request) return;
      widget.innerHTML = data.html;
      status.textContent = '';
    } catch (error) {
      if (current === request) status.textContent = 'Не удалось получить каталог из CMS. ' + error.message;
    } finally {
      if (current === request) widget.removeAttribute('aria-busy');
    }
  });
})();
