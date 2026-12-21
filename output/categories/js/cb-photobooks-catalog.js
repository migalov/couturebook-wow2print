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
// Adapted from the imported fotoknigi widget 496. Run after the CMS grid and promotions.
(() => {
  "use strict";
  function mount() {
    const install = document.getElementById("cb-catalog-install");
    const heading = document.querySelector(".main > .heading-line");
    const title = heading?.querySelector("h1");
    if (!install || !heading || !title) return;
    title.id = "cb-catalog-title";
    install.querySelector("[data-catalog-native-heading]").replaceWith(title);
    install.querySelectorAll(".cb-catalog-intro, .cb-catalog-controls, .cb-catalog-meta").forEach((section) => heading.before(section));
    const host = install.closest(".content-html-source");
    if (host) host.hidden = true;
  }

  function init() {
    const intro = document.querySelector(".cb-catalog-intro");
    const catalog = document.querySelector(".bg-content-site .widget-products");
    const nativeFilters = document.querySelector(".bg-content-site .tags-block");
    if (!intro || !catalog || !nativeFilters || intro.dataset.initialized) return;
    const root = intro.closest(".cb-fotoknigi") || intro.closest(".main") || document.body;
    root.classList.add("cb-fotoknigi");
    let metadata;
    try {
      metadata = JSON.parse(document.querySelector("#cb-catalog-metadata").textContent);
    } catch (error) {
      console.warn("Catalog metadata unavailable", error);
      return;
    }
    if (window.cbCardProducts) metadata.products = window.cbCardProducts;
    const promotions = [...document.querySelectorAll(".cb-catalog-promotions [data-catalog-promo]")];
    const defaultPromoPositions = { gift: { desktop: 6, mobile: 4 }, service: { desktop: 14, mobile: 9 } };
    const collections = metadata.collections || [];
    const collectionByTag = new Map(collections.map((c) => [c.tag, c]));
    const normalizeTitle = (text) => text.toLowerCase().replace(/\u0451/g, "е").replace(/[\u2010\u2011]/g, "-").replace(/\s+/g, " ").trim();
    const recommendedTitles = Array.isArray(metadata.recommendedTitles) ? metadata.recommendedTitles.filter((title) => typeof title === "string").map(normalizeTitle).filter(Boolean) : null;
    const recommendedOrder = /* @__PURE__ */ new Map();
    if (Array.isArray(metadata.recommendedOrder)) {
      metadata.recommendedOrder.forEach((path) => {
        if (typeof path === "string" && !recommendedOrder.has(path)) recommendedOrder.set(path, recommendedOrder.size);
      });
    }
    const inputs = [...nativeFilters.querySelectorAll("input[data-tag]")];
    const inputByTag = new Map(inputs.map((input) => [input.dataset.tag, input]));
    const humanText = (text) => text.replace(/\u0451/g, "е").replace(/\u0401/g, "Е").replace(/(^|[\s(«])(и|а|но|или|не|ни|в|во|на|с|со|к|ко|у|о|об|от|до|за|из|по|для|под|над|без|при|про|через|между|перед|после)[ \t]+(?=\S)/giu, "$1$2 ").replace(/\s+—/g, " —").replace(/(?<=\p{L})-(?=\p{L})/gu, "‑");
    const labelFor = (input) => humanText(input.closest("label").textContent.trim());
    const productName = (text) => humanText(text.split(/\s*[|/]\s*/u)[0].replace(/[«»„“”"]/g, "").trim());
    const groups = [...nativeFilters.querySelectorAll(".tag-block, .accordion")].map((group) => ({
      name: (group.querySelector('.block-title, [data-toggle="collapse"]')?.textContent || "").replace(/\s+/g, " ").trim(),
      inputs: [...group.querySelectorAll("input[data-tag]")]
    })).filter((group) => group.name && group.inputs.length);
    const collectionGroup = groups.find((group) => group.inputs.some((input) => collectionByTag.has(input.dataset.tag)));
    const rowGroups = ["События", "Праздники", "Темы"].map((name) => groups.find((group) => group.name.toLowerCase() === name.toLowerCase())).filter(Boolean);
    const parameterGroups = groups.filter((group) => group !== collectionGroup && !rowGroups.includes(group));
    const nativeCards = () => [...catalog.querySelectorAll(".category-block")];
    const pathFor = (card) => new URL(card.querySelector(".category-title").getAttribute("href"), location.href).pathname;
    const recommendationFor = (card) => {
      if (!recommendedTitles) return recommendedOrder.get(pathFor(card)) ?? Infinity;
      const title = normalizeTitle(card.querySelector(".category-title").textContent);
      const index = recommendedTitles.findIndex((part) => title.includes(part));
      return index < 0 ? Infinity : index;
    };
    const priceFor = (card) => Number((card.querySelector(".price")?.textContent || "").replace(/[^\d.,]/g, "").replace(",", "."));
    const mobile = window.matchMedia("(max-width: 700px)");
    let visibleLimit = 12;
    const formatPrice = (price) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(price) + " ₽";
    const selected = () => new Set(inputs.filter((input) => input.checked || input.classList.contains("active")).map((input) => input.dataset.tag));
    const node = (tag, cls, text) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== void 0) el.textContent = text;
      return el;
    };
    function button(cls, text, click) {
      const el = node("button", cls, text);
      el.type = "button";
      el.addEventListener("click", click);
      return el;
    }
    function tagButton(className, input, exclusive, label = labelFor(input)) {
      const tag = input.dataset.tag;
      const chip = button(className, label, () => toggle(tag, exclusive));
      chip.dataset.filterTag = tag;
      const count = metadata.tagCounts?.[tag];
      if (Number.isInteger(count)) chip.append(node("span", "cb-tag-count", count));
      return chip;
    }
    function applySelection(next) {
      visibleLimit = 12;
      const before = selected();
      const trigger = inputs.find((input) => before.has(input.dataset.tag) !== next.has(input.dataset.tag));
      if (!trigger) {
        sync();
        return;
      }
      inputs.forEach((input) => {
        const on = input === trigger ? !next.has(input.dataset.tag) : next.has(input.dataset.tag);
        input.checked = on;
        input.classList.toggle("active", on);
      });
      trigger.click();
      sync();
    }
    function toggle(tag, exclusive = []) {
      const next = selected();
      const wasSelected = next.has(tag);
      exclusive.forEach((value) => next.delete(value));
      if (wasSelected) next.delete(tag);
      else next.add(tag);
      applySelection(next);
    }
    const collectionTags = collections.map((c) => c.tag);
    const stats = root.querySelector(".cb-catalog-mobile-stats");
    const bookCount = (count) => count + " " + (count % 10 === 1 && count % 100 !== 11 ? "книга" : [2, 3, 4].includes(count % 10) && ![12, 13, 14].includes(count % 100) ? "книги" : "книг");
    // Manual starting prices in rubles for the collection buttons.
    const collectionPrices = {
      "legkaya-light": 1690,
      "minimalizm-minimalism": 4990,
      "klassika-classic": 6990,
      "premium-premium": 7990,
      "nasledie-heritage": 24990,
      "status-status": 7400
    };
    const books = Object.values(metadata.products || {}).filter((book) => collectionByTag.has(book.collection));
    const available = collections.filter((collection) => inputByTag.has(collection.tag));
    if (stats) {
      stats.append(node("span", "", bookCount(books.length)), node("span", "", available.length + " коллекций"));
      const prices = available.map((collection) => collectionPrices[collection.tag]).filter(Number.isFinite);
      if (prices.length) stats.append(node("span", "", "от " + formatPrice(Math.min(...prices))));
    }
    available.forEach((collection) => {
      const count = books.filter((book) => book.collection === collection.tag).length;
      const card = button("cb-collection", "", () => toggle(collection.tag, collectionTags));
      card.dataset.filterTag = collection.tag;
      card.append(node("span", "cb-collection__label", "Коллекция · " + bookCount(count)));
      const title = node("span", "cb-collection__title", collection.name);
      title.append(document.createElement("br"), document.createTextNode(collection.english));
      card.append(title, node("span", "cb-collection__description", collection.description));
      const price = collectionPrices[collection.tag];
      if (price) card.append(node("span", "cb-collection__price", "от " + formatPrice(price)));
      root.querySelector(".cb-collection-list").append(card);
    });
    const groupResetButtons = [];
    function groupReset(group, className) {
      const label = group === collectionGroup ? "Все" : "Все " + group.name.toLowerCase();
      const control = button(className, label, () => {
        const next = selected();
        group.inputs.forEach((input) => next.delete(input.dataset.tag));
        applySelection(next);
      });
      groupResetButtons.push({ group, control });
      return control;
    }
    const filterRows = root.querySelector(".cb-catalog-filter-rows");
    rowGroups.forEach((group) => {
      const row = node("div", "cb-theme-list");
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", group.name);
      row.append(groupReset(group, "cb-filter-chip"));
      const tags = group.inputs.map((input) => input.dataset.tag);
      group.inputs.forEach((input) => {
        row.append(tagButton("cb-filter-chip", input, tags));
      });
      filterRows.append(row);
    });
    const dropdowns = [];
    const allDropdowns = () => [...root.querySelectorAll(".cb-filter-dropdown")];
    function registerDropdown(details) {
      details.addEventListener("toggle", () => {
        if (details.open) allDropdowns().forEach((other) => {
          if (other !== details) other.open = false;
        });
      });
    }
    parameterGroups.forEach((group) => {
      if (group.inputs.length === 1) {
        const input = group.inputs[0];
        root.querySelector(".cb-parameter-list").append(tagButton("cb-filter-chip", input));
        return;
      }
      const details = node("details", "cb-filter-dropdown");
      const summary = node("summary", "", group.name);
      const appliedCount = node("span", "cb-applied-count");
      summary.append(appliedCount);
      const panel = node("div", "cb-filter-dropdown__panel cb-parameter-panel");
      const checks = [];
      group.inputs.forEach((input) => {
        const label = node("label", "cb-filter-option");
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.dataset.proxyTag = input.dataset.tag;
        checks.push(checkbox);
        label.append(checkbox, node("span", "", labelFor(input)));
        panel.append(label);
      });
      details.addEventListener("toggle", () => {
        if (details.open) {
          const active = selected();
          checks.forEach((check) => {
            check.checked = active.has(check.dataset.proxyTag);
          });
        }
      });
      const actions = node("div", "cb-parameter-actions");
      const clear = button("cb-parameter-clear", "Очистить", () => {
        checks.forEach((check) => {
          check.checked = false;
        });
      });
      const apply = button("cb-parameter-apply", "Применить", () => {
        const next = selected();
        checks.forEach((check) => {
          if (check.checked) next.add(check.dataset.proxyTag);
          else next.delete(check.dataset.proxyTag);
        });
        details.open = false;
        applySelection(next);
        summary.focus({ preventScroll: true });
      });
      actions.append(clear, apply);
      panel.append(actions);
      details.append(summary, panel);
      registerDropdown(details);
      root.querySelector(".cb-parameter-list").append(details);
      dropdowns.push({ details, group, appliedCount });
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".cb-filter-dropdown") && !nativeFilters.contains(event.target)) allDropdowns().forEach((d) => d.open = false);
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") allDropdowns().forEach((d) => {
        if (d.open) {
          d.open = false;
          d.querySelector("summary").focus();
        }
      });
    });
    function sync() {
      const active = selected();
      root.querySelectorAll("[data-filter-tag]").forEach((control) => control.setAttribute("aria-pressed", String(active.has(control.dataset.filterTag))));
      groupResetButtons.forEach(({ group, control }) => {
        control.setAttribute("aria-pressed", String(!group.inputs.some((input) => active.has(input.dataset.tag))));
      });
      dropdowns.forEach(({ details, group, appliedCount }) => {
        const count = group.inputs.filter((input) => active.has(input.dataset.tag)).length;
        appliedCount.textContent = count || "";
        details.classList.toggle("has-selection", count > 0);
      });
      const selection = root.querySelector(".cb-catalog-selection");
      selection.replaceChildren();
      active.forEach((tag) => {
        const input = inputByTag.get(tag);
        if (!input) return;
        const chip = button("cb-selected-filter", "", () => {
          const next = selected();
          next.delete(tag);
          applySelection(next);
        });
        chip.append(node("span", "", labelFor(input)), node("span", "", "×"));
        chip.setAttribute("aria-label", "Убрать фильтр: " + labelFor(input));
        selection.append(chip);
      });
      if (active.size) selection.append(button("cb-filter-reset", "Сбросить все", () => applySelection(/* @__PURE__ */ new Set())));
      syncSheet();
    }
    const sort = root.querySelector(".cb-catalog-sort select");
    const sortDropdown = node("details", "cb-filter-dropdown cb-sort-dropdown");
    const sortSummary = node("summary");
    const sortLabel = node("span", "cb-sort-label", "Сортировка:");
    const sortValue = node("span", "cb-sort-value", sort.selectedOptions[0].textContent);
    sortSummary.append(sortLabel, sortValue);
    const sortPanel = node("div", "cb-filter-dropdown__panel cb-sort-panel");
    sortPanel.setAttribute("role", "group");
    sortPanel.setAttribute("aria-label", "Сортировка книг");
    [...sort.options].forEach((option) => {
      const label = node("label", "cb-filter-option cb-sort-option");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "cb-catalog-sort";
      radio.value = option.value;
      radio.checked = option.selected;
      radio.addEventListener("change", () => {
        if (!radio.checked) return;
        sort.value = radio.value;
        sort.dispatchEvent(new Event("change", { bubbles: true }));
      });
      label.addEventListener("click", (event) => {
        if (event.detail) {
          sortDropdown.open = false;
          sortSummary.focus({ preventScroll: true });
        }
      });
      label.append(radio, node("span", "", option.textContent));
      sortPanel.append(label);
    });
    sortDropdown.append(sortSummary, sortPanel);
    registerDropdown(sortDropdown);
    function fitSortPanel() {
      if (!sortDropdown.open) return;
      const bottomSpace = window.innerWidth <= 700 ? 80 : 20;
      sortPanel.style.maxHeight = Math.max(132, window.innerHeight - sortSummary.getBoundingClientRect().bottom - bottomSpace - 6) + "px";
    }
    sortDropdown.addEventListener("toggle", fitSortPanel);
    window.addEventListener("resize", fitSortPanel);
    sort.closest(".cb-catalog-sort").hidden = true;
    sort.closest(".cb-catalog-sort").after(sortDropdown);
    const sheet = node("dialog", "cb-catalog-sheet");
    sheet.id = "cb-catalog-sheet";
    sheet.setAttribute("aria-labelledby", "cb-catalog-sheet-title");
    const sheetHandle = node("div", "cb-catalog-sheet__handle");
    sheetHandle.setAttribute("aria-hidden", "true");
    const sheetHeader = node("div", "cb-catalog-sheet__header");
    const sheetTitle = node("h2", "", "Фильтры и сортировка");
    sheetTitle.id = "cb-catalog-sheet-title";
    const sheetClose = button("cb-catalog-sheet__close", "", () => sheet.close());
    sheetClose.setAttribute("aria-label", "Закрыть фильтры");
    sheetHeader.append(sheetTitle, sheetClose);
    const sheetBody = node("div", "cb-catalog-sheet__body");
    const sheetGroups = [collectionGroup, ...rowGroups, ...parameterGroups].filter(Boolean);
    sheetGroups.forEach((group) => {
      const fieldset = node("fieldset", "cb-sheet-group");
      const name = group === collectionGroup ? "Коллекция" : humanText(group.name);
      fieldset.append(node("legend", "", name));
      const choices = node("div", "cb-sheet-choices");
      const exclusive = group === collectionGroup || rowGroups.includes(group) ? group.inputs.map((input) => input.dataset.tag) : [];
      if (exclusive.length) choices.append(groupReset(group, "cb-sheet-chip"));
      const orderedInputs = group === collectionGroup ? [...group.inputs].sort((a, b) => collectionTags.indexOf(a.dataset.tag) - collectionTags.indexOf(b.dataset.tag)) : group.inputs;
      orderedInputs.forEach((input) => {
        const collection = collectionByTag.get(input.dataset.tag);
        choices.append(tagButton("cb-sheet-chip", input, exclusive, collection?.name || labelFor(input)));
      });
      fieldset.append(choices);
      sheetBody.append(fieldset);
    });
    const sheetSort = node("fieldset", "cb-sheet-group cb-sheet-sort");
    sheetSort.id = "cb-sheet-sort";
    sheetSort.append(node("legend", "", "Сортировка"));
    [...sort.options].forEach((option) => {
      const label = node("label", "cb-sheet-sort-option");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = "cb-sheet-sort";
      radio.value = option.value;
      radio.addEventListener("change", () => {
        if (!radio.checked) return;
        sort.value = radio.value;
        sort.dispatchEvent(new Event("change", { bubbles: true }));
      });
      const text = option.textContent;
      label.append(radio, node("span", "", text.charAt(0).toUpperCase() + text.slice(1)));
      sheetSort.append(label);
    });
    sheetBody.append(sheetSort);
    const sheetError = node("p", "cb-sheet-error", "Не удалось обновить каталог. Попробуйте еще раз.");
    sheetError.setAttribute("role", "alert");
    sheetError.hidden = true;
    sheetBody.append(sheetError);
    const sheetFooter = node("div", "cb-catalog-sheet__footer");
    const resetSheet = button("cb-sheet-reset", "Сбросить", () => {
      sort.value = "recommended";
      sort.dispatchEvent(new Event("change", { bubbles: true }));
      applySelection(/* @__PURE__ */ new Set());
    });
    const showBooks = button("cb-sheet-apply", "", () => {
      if (!sheetError.hidden) restoreQuery();
      else sheet.close();
    });
    sheetFooter.append(resetSheet, showBooks);
    sheet.append(sheetHandle, sheetHeader, sheetBody, sheetFooter);
    intro.append(sheet);
    let sheetOpener;
    const openSheet = (opener, showSort = false) => {
      if (!mobile.matches) return;
      allDropdowns().forEach((details) => details.open = false);
      sheetOpener = opener;
      sheet.showModal();
      document.body.classList.add("cb-catalog-sheet-open");
      sheetBody.scrollTop = 0;
      if (showSort) {
        sheetBody.scrollTop = sheetSort.offsetTop - sheetBody.offsetTop;
        sheetSort.querySelector("input:checked")?.focus({ preventScroll: true });
      } else sheetClose.focus({ preventScroll: true });
    };
    const filterButton = button("cb-mobile-filter-button", "Фильтры", (event) => openSheet(event.currentTarget));
    const sortButton = button("cb-mobile-sort-button", "Сортировка", (event) => openSheet(event.currentTarget, true));
    [filterButton, sortButton].forEach((control) => {
      control.setAttribute("aria-haspopup", "dialog");
      control.setAttribute("aria-controls", sheet.id);
    });
    root.querySelector(".cb-catalog-mobile-actions")?.append(filterButton, sortButton);
    sheet.addEventListener("click", (event) => {
      if (event.target !== sheet) return;
      const rect = sheet.getBoundingClientRect();
      if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) sheet.close();
    });
    sheet.addEventListener("close", () => {
      document.body.classList.remove("cb-catalog-sheet-open");
      if (mobile.matches) sheetOpener?.focus({ preventScroll: true });
    });
    sheet.addEventListener("keydown", (event) => {
      if (event.key !== "Tab") return;
      const controls = [...sheet.querySelectorAll("button:not(:disabled), input:not(:disabled)")].filter((control) => control.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
    function syncSheet() {
      const active = selected();
      sheetSort.querySelectorAll("input").forEach((input) => input.checked = input.value === sort.value);
      const countText = root.querySelector(".cb-catalog-count").textContent;
      showBooks.textContent = "Показать " + countText;
      filterButton.textContent = "Фильтры" + (active.size ? " " + active.size : "");
      sortButton.classList.toggle("has-selection", sort.value !== "recommended");
      const busy = catalog.getAttribute("aria-busy") === "true";
      showBooks.disabled = busy;
      if (!sheetError.hidden) showBooks.textContent = "Повторить";
      if (busy) showBooks.textContent = "Обновляем каталог…";
    }
    const moreBooks = button("cb-catalog-more", "", () => {
      visibleLimit = Infinity;
      enhance();
    });
    catalog.after(moreBooks);
    mobile.addEventListener("change", () => {
      if (!mobile.matches && sheet.open) sheet.close();
      enhance();
    });
    function enhance() {
      const cards = nativeCards();
      cards.forEach((card, index) => {
        if (!card.dataset.catalogOrder) card.dataset.catalogOrder = String(index + 1);
        const title = card.querySelector(".category-title");
        const meta = metadata.products?.[pathFor(card)];
        const collection = collectionByTag.get(meta?.collection);
        if (!card.dataset.catalogEnhanced) {
          card.dataset.catalogEnhanced = "true";
          title.setAttribute("aria-label", productName(title.textContent.trim()));
          title.textContent = productName(meta?.shortTitle || title.textContent.trim());
          if (collection) title.before(node("span", "cb-book-collection", meta.collectionLabel || collection.name + " · " + collection.english));
          if (meta?.description) title.after(node("p", "cb-book-description", meta.description));
          card.querySelectorAll("img").forEach((image) => {
            ["alt", "title"].forEach((attribute) => {
              if (image.hasAttribute(attribute)) image.setAttribute(attribute, productName(image.getAttribute(attribute)));
            });
          });
        }
        const price = card.querySelector(".price");
        if (price?.firstChild?.nodeType === 3) price.firstChild.textContent = price.firstChild.textContent.replace(/\.00\b/, "");
      });
      const mode = sort.value;
      const groupFor = (card) => {
        const meta = metadata.products?.[pathFor(card)];
        return mode === "collection" ? collectionByTag.get(meta?.collection)?.name : meta?.binding;
      };
      const ranks = mode === "recommended" ? new Map(cards.map((card) => [card, recommendationFor(card)])) : null;
      const ordered = [...cards].sort((a, b) => {
        if (mode === "recommended") {
          const first = ranks.get(a);
          const second = ranks.get(b);
          if (first !== second) return first - second;
        }
        if (mode === "newest") {
          const isNew = (card) => /новинка/i.test(card.querySelector(".product-tags")?.textContent || "");
          const difference = Number(isNew(b)) - Number(isNew(a));
          if (difference) return difference;
        }
        if (mode === "price-asc") return priceFor(a) - priceFor(b);
        if (mode === "price-desc") return priceFor(b) - priceFor(a);
        if (mode === "name") return a.querySelector(".category-title").textContent.localeCompare(b.querySelector(".category-title").textContent, "ru");
        if (mode === "collection" || mode === "binding") {
          const first = groupFor(a), second = groupFor(b);
          const comparison = first && second ? first.localeCompare(second, "ru") : Number(!first) - Number(!second);
          if (comparison) return comparison;
        }
        return Number(a.dataset.catalogOrder) - Number(b.dataset.catalogOrder);
      });
      ordered.forEach((card, index) => {
        card.style.order = index * 2;
        card.classList.toggle("cb-catalog-paged-out", mobile.matches && index >= visibleLimit);
      });
      const remaining = Math.max(0, ordered.length - visibleLimit);
      moreBooks.hidden = !mobile.matches || !remaining;
      moreBooks.textContent = "Показать еще " + remaining;
      const items = catalog.querySelector(".widget-products__items");
      promotions.forEach((promo) => {
        const device = mobile.matches ? "mobile" : "desktop";
        const key = promo.dataset.catalogPromo;
        const configured = metadata.promoPositions?.[key]?.[device];
        const after = Number.isSafeInteger(configured) && configured >= 0 ? Math.min(configured, cards.length) : defaultPromoPositions[key]?.[device] ?? cards.length;
        const visibleCards = mobile.matches ? Math.min(cards.length, visibleLimit) : cards.length;
        promo.hidden = selected().size > 0 || mode !== "recommended" || cards.length < 14 || after > visibleCards;
        promo.style.order = after * 2 - 1;
        if (items && promo.parentElement !== items) items.append(promo);
      });
      catalog.querySelector("[data-catalog-empty]")?.remove();
      if (!cards.length) {
        const existingMessage = catalog.querySelector(".widget-products__items > p, :scope > .text-2.text-gray-700");
        if (existingMessage) {
          existingMessage.classList.add("cb-catalog-empty");
          existingMessage.textContent = humanText(existingMessage.textContent);
        }
        if (!existingMessage) {
          const empty = node("p", "cb-catalog-empty", "По выбранным параметрам книги не найдены. Измените фильтры или сбросьте их.");
          empty.dataset.catalogEmpty = "";
          catalog.append(empty);
        }
      }
      root.querySelector(".cb-catalog-count").textContent = bookCount(cards.length);
      sync();
    }
    let scheduled = false;
    new MutationObserver((records) => {
      if (!records.some((record) => [...record.addedNodes, ...record.removedNodes].some((n) => n.nodeType === 1 && (n.matches(".category-block, .widget-products__items") || n.querySelector(".category-block"))))) return;
      if (!scheduled) {
        scheduled = true;
        queueMicrotask(() => {
          scheduled = false;
          enhance();
        });
      }
    }).observe(catalog, { childList: true, subtree: true });
    nativeFilters.addEventListener("change", () => queueMicrotask(sync));
    sort.addEventListener("change", () => {
      visibleLimit = 12;
      sortValue.textContent = sort.selectedOptions[0].textContent;
      sortPanel.querySelectorAll("input").forEach((input) => input.checked = input.value === sort.value);
      enhance();
    });
    if (window.jQuery) {
      let pending;
      const isCatalog = (settings) => {
        const url = new URL(settings.url, location.href);
        return url.pathname === location.pathname && (url.searchParams.has("tags") || String(settings.data || "").includes("tags="));
      };
      jQuery(document).on("ajaxSend.cbCatalog", (_, xhr, settings) => {
        if (!isCatalog(settings)) return;
        if (pending && pending !== xhr && pending.readyState !== 4) pending.abort();
        pending = xhr;
        catalog.setAttribute("aria-busy", "true");
        root.querySelector(".cb-catalog-error").hidden = true;
        sheetError.hidden = true;
        syncSheet();
      }).on("ajaxComplete.cbCatalog", (_, xhr, settings) => {
        if (!isCatalog(settings) || pending !== xhr) return;
        catalog.setAttribute("aria-busy", "false");
        syncSheet();
      }).on("ajaxError.cbCatalog", (_, xhr, settings) => {
        if (!isCatalog(settings) || xhr.statusText === "abort") return;
        root.querySelector(".cb-catalog-error").hidden = false;
        sheetError.hidden = false;
        syncSheet();
        catalog.querySelector(".widget-products__items")?.style.removeProperty("opacity");
      });
    }
    enhance();
    intro.hidden = false;
    intro.dataset.initialized = "true";
    root.querySelectorAll(".cb-catalog-controls, .cb-catalog-meta").forEach((section) => section.hidden = false);
    root.classList.add("cb-catalog-ready");
    document.body.classList.add("cb-catalog-redesign");
    function restoreQuery() {
      if (!window.jQuery) return;
      const tags = new URLSearchParams(location.search).get("tags") || "";
      const active = new Set(tags.split(";").filter(Boolean));
      inputs.forEach((input) => {
        const on = active.has(input.dataset.tag);
        input.checked = on;
        input.classList.toggle("active", on);
      });
      sync();
      jQuery.ajax({ url: location.href, data: { tags }, success: (html) => jQuery(catalog).html(html) });
    }
    if ((location.protocol === "file:" || root.dataset.catalogPreview === "snapshot") && new URLSearchParams(location.search).has("tags")) restoreQuery();
    window.addEventListener("popstate", restoreQuery);
  }
  function start() {
    mount();
    init();
  }
  if (document.readyState === "loading" && !document.querySelector(".cb-catalog-promotions")) {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else start();
})();
