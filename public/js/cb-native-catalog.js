// Collection and idea galleries keep their original, editable figures.
(() => {
  for (const track of document.querySelectorAll('.cb-status .cb-collection-gallery[data-cb-ui-variant="status"]')) {
    if (track.closest('.cb-gallery-slider') || track.children.length < 2) continue;
    const root = document.createElement('section');
    root.className = 'cb-gallery-slider';
    root.setAttribute('aria-label', 'Галерея фотографий');
    root.setAttribute('aria-roledescription', 'карусель');
    root.innerHTML = `
      <button type="button" class="cb-gallery-prev" aria-label="Предыдущее фото"></button>
      <button type="button" class="cb-gallery-next" aria-label="Следующее фото"></button>
      <div class="cb-gallery-controls">
        <div class="cb-gallery-pages"></div>
      </div>`;
    track.before(root);
    root.prepend(track);
    const pages = root.querySelector('.cb-gallery-pages');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let stops = [], current = 0;

    function move(index) {
      const target = (index + stops.length) % stops.length;
      track.scrollTo({left: stops[target], behavior: reduced.matches ? 'instant' : 'smooth'});
    }
    function update() {
      const x = track.scrollLeft;
      current = stops.reduce((best, pos, i) => Math.abs(pos - x) < Math.abs(stops[best] - x) ? i : best, 0);
      pages.querySelector('[aria-current]')?.removeAttribute('aria-current');
      pages.children[current]?.setAttribute('aria-current', 'true');
    }
    function measure() {
      const end = track.scrollWidth - track.clientWidth;
      const start = track.firstElementChild?.offsetLeft ?? 0;
      stops = [...new Set([...track.children].map(card => Math.min(end, card.offsetLeft - start)))];
      root.classList.toggle('has-overflow', stops.length > 1);
      if (pages.children.length !== stops.length) {
        pages.replaceChildren();
        stops.forEach((_, i) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', 'Страница ' + (i + 1) + ' из ' + stops.length);
          button.onclick = () => move(i);
          pages.append(button);
        });
      }
      update();
    }
    root.querySelector('.cb-gallery-prev').onclick = () => move(current - 1);
    root.querySelector('.cb-gallery-next').onclick = () => move(current + 1);
    root.onkeydown = event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      move(current + (event.key === 'ArrowLeft' ? -1 : 1));
    };
    track.addEventListener('scroll', update, {passive:true});
    new ResizeObserver(measure).observe(track);
    new MutationObserver(measure).observe(track, {childList:true});
    measure();
  }
})();

/* production-dates:start */
(() => {
  if (window.cbProductionDatesActive) return;
  window.cbProductionDatesActive = true;
  const style = document.createElement('style');
  style.dataset.cbProductionDates = '';
  style.textContent = `
  .product-min-price-container > [data-cb-date-source] {display:none!important}
  .category-block .product-min-price-container > .cb-installments {
    display:inline-block!important; vertical-align:baseline; margin-left:6px;
    color:#848381!important; font:400 14px/1.45 Inter,Arial,sans-serif!important;
    white-space:normal!important;
  }
  @media(max-width:767px) {
    .category-block .product-min-price-container > .cb-installments {
      display:block!important; margin:2px 0 0; font-size:12px!important;
    }
  }
  .category-block .cb-production-date {
    display:block; margin:4px 0 0; color:#848381; font:400 13px/1.45 Inter,Arial,sans-serif;
  }
  .category-block .cb-production-date strong { font-weight:700 }
  @media(max-width:767px) {
    .category-block .cb-production-date { font-size:12px }
  }
`;
  document.head.append(style);
  const selector = '.category-block';
  function updateInstallments(container) {
    const price = container.querySelector('.price');
    const raw = price?.textContent.replace(/\s/g, '').match(/^([\d]+(?:[.,]\d+)?)/);
    const amount = raw && Math.round(Number(raw[1].replace(',', '.')) / 4);
    let label = container.querySelector('.cb-installments');
    if (!amount) {
      label?.remove();
      return;
    }
    if (!label) {
      label = document.createElement('span');
      label.className = 'cb-installments';
      price.after(label);
    }
    const sum = String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
    const text = 'или 4 × ' + sum + ' ₽ с Долями';
    if (label.textContent !== text) label.textContent = text;
  }
  function updateProductionDate(card) {
    const price = card.querySelector('.product-min-price-container');
    if (price) updateInstallments(price);
    const source = price && [...price.querySelectorAll(':scope > div, :scope > span:not(.price,.quantity), :scope > p')]
      .find(el => /^Изготовим\s*:/i.test(el.textContent.trim()));
    const date = source?.textContent.replace(/^\s*Изготовим\s*:/i, '').trim().replace(/\s+/g, '\u00a0');
    for (const previous of card.querySelectorAll('[data-cb-date-source]')) {
      if (previous !== source || !date) previous.removeAttribute('data-cb-date-source');
    }
    let line = card.querySelector('.cb-production-date');
    if (!date) {
      line?.remove();
      return;
    }
    if (!source.hasAttribute('data-cb-date-source')) source.setAttribute('data-cb-date-source', '');
    if (!line) {
      line = document.createElement('div');
      line.className = 'cb-production-date';
    }
    let value = line.querySelector('strong');
    if (!value) {
      value = document.createElement('strong');
      line.replaceChildren('Изготовим ', value);
    }
    if (value.textContent !== date) value.textContent = date;
    const description = price.parentElement.querySelector(':scope > .additional-description');
    if (!description) {
      if (price.previousElementSibling !== line) price.before(line);
      return;
    }
    if (description.nextElementSibling !== line) description.after(line);
  }
  function start() {
    document.querySelectorAll(selector).forEach(updateProductionDate);
    new MutationObserver(records => {
      const cards = new Set();
      for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const card = target?.closest(selector);
        if (card) cards.add(card);
        for (const node of record.addedNodes) {
          if (node.nodeType !== 1) continue;
          if (node.matches(selector)) cards.add(node);
          else node.querySelectorAll(selector).forEach(item => cards.add(item));
        }
      }
      cards.forEach(updateProductionDate);
    }).observe(document.body, {subtree:true, childList:true, characterData:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
/* production-dates:end */
/* Enhance only the CMS product area. The wishlist uses the same presentation without controls. */
(() => {
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  function button(cls, text, click) {
    const el = node('button', cls, text);
    el.type = 'button';
    el.addEventListener('click', click);
    return el;
  }
  const pathFor = card => {
    const href = card.querySelector('.category-title')?.getAttribute('href');
    try { return href ? new URL(href, document.baseURI).pathname.replace(/\/$/, '') : ''; } catch { return ''; }
  };
  /* catalog-product-rank:start */
  function catalogProductRank(product, order = []) {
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
  /* catalog-product-rank:end */
  const formattedPrices = new WeakMap();
  const priceFor = card => {
    const price = card.querySelector('.price');
    const saved = formattedPrices.get(price);
    const raw = (saved?.display === price?.textContent ? saved?.original : price?.textContent)
      ?.replace(/[^\d.,]/g, '').replace(',', '.');
    return raw ? Number(raw) : NaN;
  };
  function displayWholePrice(card) {
    const price = card.querySelector('.price');
    if (!price || formattedPrices.get(price)?.display === price.textContent) return;
    const original = price.textContent;
    const value = priceFor(card);
    if (!Number.isFinite(value)) return;
    const text = [...price.childNodes].find(node => node.nodeType === 3 && /\d[.,]\d{2}(?!\d)/.test(node.data));
    if (!text) return;
    text.data = text.data.replace(/\d(?:[\d\s\u00a0\u202f]*\d)?[.,]\d{2}(?!\d)/, new Intl.NumberFormat('ru-RU', {maximumFractionDigits:0}).format(value));
    formattedPrices.set(price, {original, display:price.textContent});
  }
  const clean = text => text.replace(/[«»„“”"]/g, '').trim();
  function present(card, products) {
    const title = card.querySelector('.category-title');
    const path = pathFor(card);
    const info = products[path] || (path?.startsWith('/produkciya/') && title ? {
      shortTitle: title.textContent.trim().replace(/\s+/g, ' '),
      description: card.closest('.cb-idea-tabs, .cb-idea-list')
        ? card.querySelector('.additional-description')?.textContent.trim() : ''
    } : null);
    let presentation = card.querySelector('.cb-native-catalog__presentation');
    if (!title || ![info?.shortTitle, info?.collectionLabel, info?.description].some(value => typeof value === 'string' && value)) {
      presentation?.remove();
      title?.classList.remove('cb-native-catalog__original-title');
      return;
    }
    const href = title.getAttribute('href');
    if (!presentation) {
      presentation = node('div', 'cb-native-catalog__presentation');
      (title.closest('h3') || title).after(presentation);
    }
    if (presentation.dataset.source !== href) {
      presentation.dataset.source = href;
      presentation.replaceChildren();
      if (info.collectionLabel) presentation.append(node('span', 'cb-book-collection', info.collectionLabel));
      const link = node('a', 'cb-book-name', info.shortTitle ? clean(info.shortTitle) : title.textContent.trim());
      link.href = href;
      link.setAttribute('aria-label', title.textContent.trim());
      presentation.append(link);
      if (info.description) presentation.append(node('p', 'cb-book-description', info.description));
    }
    title.classList.add('cb-native-catalog__original-title');
  }

  // Match the photobook catalog, including exclusive rows, multi-select parameters and mobile sheet.
  function controls(root, nativeFilters, widget, sort, refresh, signal) {
    const mobile = matchMedia('(max-width: 700px)');
    const humanText = text => text.trim().replace(/\s+/g,' ').replace(/\u0451/g,'е').replace(/\u0401/g,'Е')
      .replace(/(^|\s)(и|с|в|на|для|по|от|до|без|к|из|не) (?=\S)/giu,'$1$2\u00a0');
    const labelFor = input => humanText(input.closest('label')?.textContent || input.getAttribute('aria-label') || input.dataset.tag);
    const groups = [...(nativeFilters?.querySelectorAll('.tag-block, .accordion') || [])].map(group => ({
      name: humanText(group.querySelector('.block-title, [data-toggle="collapse"]')?.textContent || ''),
      inputs: [...group.querySelectorAll('input[data-tag]')]
    })).filter(group => group.name && group.inputs.length);
    const inputs = groups.flatMap(group => group.inputs);
    const inputByTag = new Map(inputs.map(input => [input.dataset.tag, input]));
    const rowGroups = ['События', 'Праздники', 'Темы'].map(name => groups.find(group => group.name === name)).filter(Boolean);
    const parameterGroups = groups.filter(group => !rowGroups.includes(group) &&
      !(group.name === 'Коллекции фотокниг' && group.inputs.length === 1));
    const selected = () => new Set(inputs.filter(input => input.checked).map(input => input.dataset.tag));
    const activate = (input, on) => {
      input.checked = on;
      input.classList.toggle('active', on);
    };
    function applySelection(next) {
      const trigger = inputs.find(input => input.checked !== next.has(input.dataset.tag));
      if (!trigger) return;
      // One click delegates the complete selection to wow2print, including its URL and AJAX behavior.
      inputs.forEach(input => activate(input, input === trigger ? !next.has(input.dataset.tag) : next.has(input.dataset.tag)));
      trigger.click();
      sync();
    }
    function toggle(tag, exclusive = []) {
      const next = selected(), remove = next.has(tag);
      exclusive.forEach(value => next.delete(value));
      if (remove) next.delete(tag);
      else next.add(tag);
      applySelection(next);
    }
    function tagButton(className, input, exclusive) {
      const chip = button(className, labelFor(input), () => toggle(input.dataset.tag, exclusive));
      chip.dataset.filterTag = input.dataset.tag;
      return chip;
    }
    root.querySelector('.cb-catalog-parameters').hidden = !parameterGroups.length;
    root.classList.toggle('cb-sort-only', !rowGroups.length && !parameterGroups.length);
    const count = root.querySelector('.cb-catalog-count');
    const error = root.querySelector('.cb-catalog-error');
    const groupResetButtons = [];
    function groupReset(group, className) {
      const label = 'Все ' + group.name.toLowerCase();
      const control = button(className, label, () => {
        const next = selected();
        group.inputs.forEach(input => next.delete(input.dataset.tag));
        applySelection(next);
      });
      groupResetButtons.push({group, control});
      return control;
    }
    const filterRows = root.querySelector('.cb-catalog-filter-rows');
    rowGroups.forEach(group => {
      const row = node('div', 'cb-theme-list');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', group.name);
      row.append(groupReset(group, 'cb-filter-chip'));
      const tags = group.inputs.map(input => input.dataset.tag);
      group.inputs.forEach(input => {
        row.append(tagButton('cb-filter-chip', input, tags));
      });
      filterRows.append(row);
    });
    const dropdowns = [];
    const allDropdowns = () => [...root.querySelectorAll('.cb-filter-dropdown')];
    function registerDropdown(details) {
      details.addEventListener('toggle', () => { if (details.open) allDropdowns().forEach(other => { if (other !== details) other.open = false; }); });
    }
    parameterGroups.forEach(group => {
      if (group.inputs.length === 1) {
        const input = group.inputs[0];
        root.querySelector('.cb-parameter-list').append(tagButton('cb-filter-chip', input)); return;
      }
      const details = node('details', 'cb-filter-dropdown');
      const summary = node('summary', '', group.name);
      const appliedCount = node('span', 'cb-applied-count');
      summary.append(appliedCount);
      const panel = node('div', 'cb-filter-dropdown__panel cb-parameter-panel');
      const checks = [];
      group.inputs.forEach(input => {
        const label = node('label', 'cb-filter-option');
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.dataset.proxyTag = input.dataset.tag;
        checks.push(checkbox);
        label.append(checkbox, node('span', '', labelFor(input))); panel.append(label);
      });
      details.addEventListener('toggle', () => {
        if (details.open) {
          panel.style.left = '0';
          const overflow = panel.getBoundingClientRect().right - innerWidth + 16;
          if (overflow > 0) panel.style.left = -overflow + 'px';
          const active = selected();
          checks.forEach(check => { check.checked = active.has(check.dataset.proxyTag); });
        }
      });
      const actions = node('div', 'cb-parameter-actions');
      const clear = button('cb-parameter-clear', 'Очистить', () => {
        checks.forEach(check => { check.checked = false; });
      });
      const apply = button('cb-parameter-apply', 'Применить', () => {
        const next = selected();
        checks.forEach(check => {
          if (check.checked) next.add(check.dataset.proxyTag);
          else next.delete(check.dataset.proxyTag);
        });
        details.open = false;
        applySelection(next);
        summary.focus({preventScroll: true});
      });
      actions.append(clear, apply);
      panel.append(actions);
      details.append(summary, panel);
      registerDropdown(details);
      root.querySelector('.cb-parameter-list').append(details);
      dropdowns.push({details, group, appliedCount});
    });
    document.addEventListener('click', event => { if (!event.target.closest('.cb-filter-dropdown') && !nativeFilters?.contains(event.target)) allDropdowns().forEach(d => d.open = false); }, {signal});
    document.addEventListener('keydown', event => { if (event.key === 'Escape') allDropdowns().forEach(d => { if (d.open) { d.open = false; d.querySelector('summary').focus(); } }); }, {signal});
    function sync() {
      const active = selected();
      root.querySelectorAll('[data-filter-tag]').forEach(control => control.setAttribute('aria-pressed', String(active.has(control.dataset.filterTag))));
      groupResetButtons.forEach(({group, control}) => {
        control.setAttribute('aria-pressed', String(!group.inputs.some(input => active.has(input.dataset.tag))));
      });
      dropdowns.forEach(({details, group, appliedCount}) => {
        const count = group.inputs.filter(input => active.has(input.dataset.tag)).length;
        appliedCount.textContent = count || '';
        details.classList.toggle('has-selection', count > 0);
      });
      const selection = root.querySelector('.cb-catalog-selection'); selection.replaceChildren();
      active.forEach(tag => {
        const input = inputByTag.get(tag); if (!input) return;
        const chip = button('cb-selected-filter', '', () => { const next = selected(); next.delete(tag); applySelection(next); });
        chip.append(node('span', '', labelFor(input)), node('span', '', '×'));
        chip.setAttribute('aria-label', 'Убрать фильтр: ' + labelFor(input)); selection.append(chip);
      });
      if (active.size) selection.append(button('cb-filter-reset', 'Сбросить все', () => applySelection(new Set())));
      syncSheet();
    }

    const sortDropdown = node('details', 'cb-filter-dropdown cb-sort-dropdown');
    const sortSummary = node('summary');
    const sortLabel = node('span', 'cb-sort-label', 'Сортировка:');
    const sortValue = node('span', 'cb-sort-value', sort.selectedOptions[0].textContent);
    sortSummary.append(sortLabel, sortValue);
    const sortPanel = node('div', 'cb-filter-dropdown__panel cb-sort-panel');
    sortPanel.setAttribute('role', 'group');
    sortPanel.setAttribute('aria-label', 'Сортировка товаров');
    [...sort.options].forEach(option => {
      const label = node('label', 'cb-filter-option cb-sort-option');
      const radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'cb-catalog-sort'; radio.value = option.value; radio.checked = option.selected;
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        sort.value = radio.value;
        sort.dispatchEvent(new Event('change', {bubbles: true}));
      });
      // Arrow keys retain focus in the native radio group; pointer selection closes it.
      label.addEventListener('click', event => {
        if (event.detail) { sortDropdown.open = false; sortSummary.focus({preventScroll: true}); }
      });
      label.append(radio, node('span', '', option.textContent)); sortPanel.append(label);
    });
    sortDropdown.append(sortSummary, sortPanel);
    registerDropdown(sortDropdown);
    function fitSortPanel() {
      if (!sortDropdown.open) return;
      const bottomSpace = window.innerWidth <= 700 ? 80 : 20;
      sortPanel.style.maxHeight = Math.max(132, window.innerHeight - sortSummary.getBoundingClientRect().bottom - bottomSpace - 6) + 'px';
    }
    sortDropdown.addEventListener('toggle', fitSortPanel);
    window.addEventListener('resize', fitSortPanel, {signal});
    sort.closest('.cb-catalog-sort').hidden = true;
    sort.closest('.cb-catalog-sort').after(sortDropdown);
    // Both server layouts share the original inputs and their delegated AJAX handler.
    const sheet = node('dialog', 'cb-catalog-sheet');
    sheet.id = 'cb-catalog-sheet';
    sheet.setAttribute('aria-labelledby', 'cb-catalog-sheet-title');
    const sheetHandle = node('div', 'cb-catalog-sheet__handle');
    sheetHandle.setAttribute('aria-hidden', 'true');
    const sheetHeader = node('div', 'cb-catalog-sheet__header');
    const sheetTitle = node('h2', '', root.classList.contains('cb-sort-only') ? 'Сортировка' : 'Фильтры и\u00a0сортировка');
    sheetTitle.id = 'cb-catalog-sheet-title';
    const sheetClose = button('cb-catalog-sheet__close', '', () => sheet.close());
    sheetClose.setAttribute('aria-label', 'Закрыть');
    sheetHeader.append(sheetTitle, sheetClose);
    const sheetBody = node('div', 'cb-catalog-sheet__body');
    const sheetGroups = [...rowGroups, ...parameterGroups];
    sheetGroups.forEach(group => {
      const fieldset = node('fieldset', 'cb-sheet-group');
      const name = humanText(group.name);
      fieldset.append(node('legend', '', name));
      const choices = node('div', 'cb-sheet-choices');
      const exclusive = rowGroups.includes(group) ? group.inputs.map(input => input.dataset.tag) : [];
      if (exclusive.length) choices.append(groupReset(group, 'cb-sheet-chip'));
      group.inputs.forEach(input => {
        choices.append(tagButton('cb-sheet-chip', input, exclusive));
      });
      fieldset.append(choices); sheetBody.append(fieldset);
    });
    const sheetSort = node('fieldset', 'cb-sheet-group cb-sheet-sort');
    sheetSort.id = 'cb-sheet-sort';
    sheetSort.append(node('legend', '', 'Сортировка'));
    [...sort.options].forEach(option => {
      const label = node('label', 'cb-sheet-sort-option');
      const radio = document.createElement('input');
      radio.type = 'radio'; radio.name = 'cb-sheet-sort'; radio.value = option.value;
      radio.addEventListener('change', () => {
        if (!radio.checked) return;
        sort.value = radio.value; sort.dispatchEvent(new Event('change', {bubbles: true}));
      });
      const text = option.textContent;
      label.append(radio, node('span', '', text.charAt(0).toUpperCase() + text.slice(1)));
      sheetSort.append(label);
    });
    sheetBody.append(sheetSort);
    const sheetError = node('p', 'cb-sheet-error', 'Не\u00a0удалось обновить каталог. Попробуйте еще раз.');
    sheetError.setAttribute('role', 'alert'); sheetError.hidden = true;
    sheetBody.append(sheetError);
    const sheetFooter = node('div', 'cb-catalog-sheet__footer');
    const resetSheet = button('cb-sheet-reset', 'Сбросить', () => {
      sort.value = 'recommended'; sort.dispatchEvent(new Event('change', {bubbles: true}));
      applySelection(new Set());
    });
    const showBooks = button('cb-sheet-apply', '', () => { sheet.close(); });
    sheetFooter.append(resetSheet, showBooks);
    sheet.append(sheetHandle, sheetHeader, sheetBody, sheetFooter);
    root.append(sheet);
    let sheetOpener;
    const openSheet = (opener, showSort = false) => {
      if (!mobile.matches) return;
      allDropdowns().forEach(details => details.open = false);
      sheetOpener = opener;
      sheet.showModal(); document.body.classList.add('cb-catalog-sheet-open');
      sheetBody.scrollTop = 0;
      if (showSort) {
        sheetBody.scrollTop = sheetSort.offsetTop - sheetBody.offsetTop;
        sheetSort.querySelector('input:checked')?.focus({preventScroll: true});
      } else sheetClose.focus({preventScroll: true});
    };
    const filterButton = button('cb-mobile-filter-button', 'Фильтры', event => openSheet(event.currentTarget));
    const sortButton = button('cb-mobile-sort-button', 'Сортировка', event => openSheet(event.currentTarget, true));
    [filterButton, sortButton].forEach(control => {
      control.setAttribute('aria-haspopup', 'dialog'); control.setAttribute('aria-controls', sheet.id);
    });
    root.querySelector('.cb-catalog-mobile-actions')?.append(filterButton, sortButton);
    sheet.addEventListener('click', event => {
      if (event.target !== sheet) return;
      const rect = sheet.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) sheet.close();
    });
    sheet.addEventListener('close', () => {
      document.body.classList.remove('cb-catalog-sheet-open');
      if (mobile.matches) sheetOpener?.focus({preventScroll: true});
    });
    sheet.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;
      const controls = [...sheet.querySelectorAll('button:not(:disabled), input:not(:disabled)')].filter(control => control.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    });
    function syncSheet() {
      const active = selected();
      sheetSort.querySelectorAll('input').forEach(input => input.checked = input.value === sort.value);
      const countText = count.textContent;
      showBooks.textContent = 'Показать ' + countText;
      filterButton.textContent = 'Фильтры' + (active.size ? '\u00a0' + active.size : '');
      sortButton.classList.toggle('has-selection', sort.value !== 'recommended');
      const busy = widget.getAttribute('aria-busy') === 'true';
      showBooks.disabled = busy;
      sheetError.hidden = error.hidden;
      if (busy) showBooks.textContent = 'Обновляем каталог…';
    }

    sort.addEventListener('change', () => {
      sortValue.textContent = sort.selectedOptions[0].textContent;
      sortPanel.querySelectorAll('input').forEach(input => input.checked = input.value === sort.value);
      refresh();
    });
    mobile.addEventListener('change', () => { if (!mobile.matches && sheet.open) sheet.close(); }, {signal});
    signal.addEventListener('abort', () => { if (sheet.open) sheet.close(); });
    nativeFilters?.addEventListener('change', sync, {signal});
    let pending;
    if (window.jQuery && inputs.length && !nativeFilters.closest('.cb-idea-list')) {
      const $doc = window.jQuery(document);
      $doc.on('ajaxSend.cbCollection', (_, xhr, options) => {
        const url = new URL(options.url, location.href);
        if (url.pathname !== location.pathname || !(url.searchParams.has('tags') || String(options.data).includes('tags='))) return;
        const previous = pending;
        pending = xhr;
        previous?.abort();
        widget.setAttribute('aria-busy','true');
        error.hidden = true;
        syncSheet();
      }).on('ajaxComplete.cbCollection', (_, xhr) => {
        if (xhr !== pending) return;
        pending = null;
        widget.removeAttribute('aria-busy');
        error.hidden = xhr.statusText === 'abort' || (xhr.status >= 200 && xhr.status < 400);
        if (!error.hidden) widget.querySelector('.widget-products__items')?.style.removeProperty('opacity');
        syncSheet();
      });
      signal.addEventListener('abort', () => $doc.off('.cbCollection'));
      window.addEventListener('popstate', () => {
        const tags = new URLSearchParams(location.search).get('tags') || '';
        const active = new Set(tags.split(';'));
        inputs.forEach(input => activate(input, active.has(input.dataset.tag)));
        sync();
        window.jQuery.ajax({url:location.pathname, data:{tags}, success:html => window.jQuery(widget).html(html)});
      }, {signal});
    }
    return {
      update(total) {
        // A CMS response can replace the grid before a legacy inline script interrupts ajaxComplete.
        if (pending?.readyState === 4 && pending.status >= 200 && pending.status < 400) {
          widget.removeAttribute('aria-busy');
          pending = null;
        }
        const unit = root.dataset.products === 'photocards' ? ['товар','товара','товаров'] : ['книга','книги','книг'];
        const index = total % 100 >= 11 && total % 100 <= 14 ? 2 : total % 10 === 1 ? 0 : [2,3,4].includes(total % 10) ? 1 : 2;
        count.textContent = total + '\u00a0' + unit[index];
        sync();
      },
      active: () => selected().size > 0
    };
  }

  // Idea pages store overlapping topic selections in the lower editable area.
  function ideaCatalog(install, buildList) {
    const source = document.querySelector('.cb-idea-tabs');
    if (!source) return;
    const area = document.querySelector('.cb-idea-list') || node('div', 'cb-idea-products cb-idea-list');
    if (buildList && !area.isConnected) install.after(area);
    const filters = node('div', 'tags-block');
    filters.hidden = true;
    const group = node('div', 'tag-block');
    group.append(node('span', 'block-title', 'Темы'));
    filters.append(group);
    const widget = node('div', 'widget-products');
    const grid = node('div', 'widget-products__items');
    widget.append(grid);
    const topics = new Map();
    const reveal = root => root.querySelectorAll('img[data-src]').forEach(img => {
      img.src = img.dataset.src;
      img.removeAttribute('data-src');
    });
    const rows = [...source.querySelectorAll('.catalog-rows')];
    const links = [...source.querySelectorAll('.catalog-link')];
    for (const link of links) {
      const input = node('input');
      input.type = 'checkbox';
      input.dataset.tag = link.dataset.category;
      input.setAttribute('aria-label', link.textContent.trim());
      group.append(input);
      link.href = '#';
      link.addEventListener('click', event => {
        event.preventDefault();
        links.forEach(item => item.classList.toggle('active', item === link));
        rows.forEach(row => {
          const active = row.dataset.category === link.dataset.category;
          row.classList.toggle('active', active);
          if (active) reveal(row);
        });
      });
    }
    source.classList.add('cb-native-catalog');
    for (const row of rows) {
      const cards = [...row.querySelectorAll('.category-block')];
      const list = node('div', 'cb-native-catalog__grid');
      for (const card of cards) {
        const path = pathFor(card);
        if (!path) continue;
        card.querySelector('.category-block-images')?.classList.add('card-image');
        present(card, window.cbCardProducts || {});
        displayWholePrice(card);
        list.append(card);
        if (!buildList) continue;
        if (!topics.has(path)) {
          topics.set(path, new Set());
          const copy = card.cloneNode(true);
          copy.removeAttribute('id');
          copy.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
          grid.append(copy);
        }
        topics.get(path).add(row.dataset.category);
      }
      if (list.childElementCount) {
        const wrapper = row.querySelector('.row, .cb-idea-grid');
        if (wrapper) wrapper.replaceWith(list);
        else row.prepend(list);
      }
      if (row.classList.contains('active')) reveal(row);
    }
    if (!buildList) return;
    reveal(grid);
    filters.addEventListener('change', () => {
      const selected = [...filters.querySelectorAll(':checked')].map(input => input.dataset.tag);
      for (const card of grid.querySelectorAll('.category-block')) {
        card.hidden = selected.length > 0 && !selected.some(tag => topics.get(pathFor(card))?.has(tag));
      }
    });
    area.replaceChildren(filters, widget);
    return area;
  }


  function boot() {
    const install = document.querySelector('[data-cb-native-catalog]');
    if (!install || install.dataset.ready) return;
    const ideas = ideaCatalog(install, install.hasAttribute('data-idea-topics'));
    const photo = install.dataset.cbCategoryId === 'photocards';
    const settings = JSON.parse(document.getElementById(photo ? 'cb-collection-catalog-settings' : 'cb-status-product-data').textContent);
    const products = window.cbCardProducts || settings.products || {};
    const extraCards = document.querySelector('template[data-cb-extra-products]')?.content.querySelectorAll('.category-block') || [];
    function syncExtraCards(grid, filtered) {
      if (!grid || !extraCards.length) return;
      const paths = new Set([...grid.querySelectorAll(':scope > .category-block:not([data-cb-extra-product])')].map(pathFor));
      const existing = new Map([...grid.querySelectorAll(':scope > [data-cb-extra-product]')].map(card => [pathFor(card), card]));
      if (!filtered) for (const source of extraCards) {
        const path = pathFor(source);
        if (!path || paths.has(path)) continue;
        paths.add(path);
        if (existing.delete(path)) continue;
        const card = source.cloneNode(true);
        card.setAttribute('data-cb-extra-product', '');
        grid.append(card);
      }
      for (const card of existing.values()) card.remove();
    }
    const visibilityStyle = node('style');
    visibilityStyle.textContent = '.cb-native-catalog__grid > [data-cb-excluded]{display:none!important}';
    document.head.append(visibilityStyle);
    const template = install.querySelector('template[data-controls]');
    const heading = document.querySelector('[data-cb-catalog-heading]');
    const promotions = [...install.querySelectorAll('aside:has([data-catalog-promo])')];
    function orderPromotions() {
      if (!Array.isArray(settings.promoOrder)) return;
      const rank = promo => {
        const index = settings.promoOrder.indexOf(promo.querySelector('[data-catalog-promo]').dataset.catalogPromo);
        return index < 0 ? Infinity : index;
      };
      promotions.sort((a,b) => rank(a) - rank(b));
    }
    const original = new WeakMap();
    let sequence = 0, pending = false;
    let catalog, widget, filters, toolbar, sort, ui, controller, filterNodes = [];
    const observer = new MutationObserver(records => {
      if (records.some(record => !toolbar?.contains(record.target))) schedule();
    });
    function schedule() {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => { pending = false; refresh(); });
    }
    function refresh() {
      const area = ideas || document.querySelector('.bg-content-site');
      const target = area?.querySelector('.widget-products');
      if (!target) return;
      observer.disconnect();
      orderPromotions();
      const native = area.querySelector('.tags-block');
      const current = [...(native?.querySelectorAll('input[data-tag],.block-title,[data-toggle="collapse"]') || [])];
      if (target !== widget || native !== filters || !toolbar?.isConnected ||
          current.length !== filterNodes.length || current.some((el,i) => el !== filterNodes[i])) {
        controller?.abort();
        controller = new AbortController();
        const previousMode = sort?.value;
        toolbar?.remove();
        catalog = area;
        widget = target;
        filters = native;
        filterNodes = current;
        toolbar = template.content.firstElementChild.cloneNode(true);
        sort = toolbar.querySelector('select');
        if (previousMode) sort.value = previousMode;
        widget.before(toolbar);
        ui = controls(toolbar, filters, widget, sort, refresh, controller.signal);
        catalog.classList.add('cb-native-catalog');
        if (heading) widget.before(heading);
      }
      const grid = widget.querySelector('.widget-products__items');
      syncExtraCards(grid, ui.active());
      const cards = [...(grid?.querySelectorAll(':scope > .category-block') || [])];
      const meta = card => products[pathFor(card)] || {};
      const rank = card => catalogProductRank({path:pathFor(card),
        title:card.querySelector('.category-title')?.textContent,
        shortTitle:meta(card).shortTitle}, settings.recommendedOrder);
      const isNew = card => Number(/новинка/i.test(card.querySelector('.product-tags')?.textContent || ''));
      const compare = (a,b) => {
        const mode = sort.value;
        if (mode === 'recommended') return rank(a) - rank(b);
        if (mode === 'newest') return isNew(b) - isNew(a);
        if (mode === 'price-asc' || mode === 'price-desc') {
          const x = priceFor(a), y = priceFor(b);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return Number.isFinite(y) - Number.isFinite(x);
          return mode === 'price-asc' ? x - y : y - x;
        }
        const value = card => mode === 'name' ? clean(meta(card).shortTitle || card.querySelector('.category-title')?.textContent.trim() || '') :
          mode === 'collection' ? meta(card).collectionLabel : meta(card).binding;
        const x = value(a), y = value(b);
        return x && y ? x.localeCompare(y,'ru',{numeric:true}) : Number(!x) - Number(!y);
      };
      if (grid) {
        grid.classList.add('cb-native-catalog__grid');
        grid.querySelectorAll('aside:has([data-catalog-promo])').forEach(el => { if (!promotions.includes(el)) el.remove(); });
        for (const card of cards) {
          if (!original.has(card)) original.set(card, sequence++);
          const path = pathFor(card);
          const excluded = settings.hiddenProductPaths?.includes(path) ||
            settings.hiddenProductUrlFragments?.some(key => key.trim() && path.toLowerCase().includes(key.trim().toLowerCase()));
          card.toggleAttribute('data-cb-excluded', !!excluded);
          card.dataset.cbCatalogIndex = original.get(card);
          present(card, products);
          displayWholePrice(card);
        }
        const ordered = cards.slice().sort((a,b) => compare(a,b) || original.get(a) - original.get(b));
        if (photo) ordered.forEach((card,i) => { card.style.order = i; });
        else if (ordered.some((card,i) => card !== cards[i])) ordered.forEach(card => grid.append(card));
        const visible = ordered.filter(card => !card.hidden && getComputedStyle(card).display !== 'none');
        const lastAtAnchor = new Map();
        const showPromotions = visible.length && !ui.active() && sort.value === 'recommended';
        promotions.forEach((promo,i) => {
          const position = (settings.promoAfter || [5,7,11])[i];
          const anchor = visible[Math.min(position, visible.length - 1)];
          if (showPromotions && position === -1) {
            const previous = lastAtAnchor.get(null);
            if (previous) { if (previous.nextElementSibling !== promo) previous.after(promo); }
            else if (grid.firstElementChild !== promo) grid.prepend(promo);
            lastAtAnchor.set(null,promo);
          } else if (anchor && showPromotions) {
            const after = lastAtAnchor.get(anchor) || anchor;
            if (after.nextElementSibling !== promo) after.after(promo);
            lastAtAnchor.set(anchor, promo);
          } else promo.remove();
        });
        ui.update(visible.length);
      } else {
        ui.update(0);
      }
      observer.observe(catalog, {subtree:true, childList:true, characterData:true, attributes:true,
        attributeFilter:['class','style','hidden','src','href','checked','aria-busy','data-tag']});
    }
    // The local editor can apply a new layout without rebuilding or serializing CMS cards.
    if (window.parent !== window) install.addEventListener('cb:catalog-layout', event => {
      for (const key of ['recommendedOrder','promoOrder','promoAfter','hiddenProductPaths','hiddenProductUrlFragments']) settings[key] = event.detail[key];
      refresh();
    });
    install.dataset.ready = 'true';
    refresh();
    let wishlist;
    function connectWishlist() {
      wishlist = document.querySelector(photo ? '#cb-photocards-archive-widget' : '.cb-status-related');
      if (!wishlist) return;
      if (photo) wishlist.classList.add('cb-native-catalog');
      const decorate = () => {
        changes.disconnect();
        wishlist.querySelectorAll('.category-block').forEach(card => {
          present(card, products);
          displayWholePrice(card);
        });
        changes.observe(wishlist, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['href']});
      };
      const changes = new MutationObserver(decorate);
      decorate();
    }
    connectWishlist();
    // The wishlist can arrive later. CMS updates can replace the whole catalog.
    new MutationObserver(() => {
      if (!wishlist?.isConnected) connectWishlist();
      if (!catalog?.isConnected || !widget?.isConnected) schedule();
    }).observe(document.body, {subtree:true, childList:true});
  }
  // A following sibling means the parser has closed the CMS area, including all cards.
  const parsed = () => document.querySelector('.bg-content-site')?.nextElementSibling;
  if (document.readyState === 'loading' && !parsed()) {
    const start = () => {
      waiting.disconnect();
      document.removeEventListener('DOMContentLoaded', start);
      boot();
    };
    const waiting = new MutationObserver(() => {
      if (parsed()) start();
    });
    waiting.observe(document.body, {childList:true, subtree:true});
    document.addEventListener('DOMContentLoaded', start, {once:true});
  }
  else boot();
})();
