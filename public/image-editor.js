export function createImageEditor(container, changed) {
  const panel = document.createElement('div');
  panel.hidden = true;
  panel.innerHTML = `
    <label class="admin-label">Изображение<select id="image-target"></select></label>
    <label class="admin-label">Версия<select id="image-version"></select></label>
    <label class="admin-label">Ссылка на изображение<input id="image-url" inputmode="url" spellcheck="false" placeholder="https://… или /…"></label>
    <button class="admin-button admin-button--light" type="button" id="apply-image">Заменить изображение</button>`;
  container.prepend(panel);
  const [target, version] = panel.querySelectorAll('select');
  const input = panel.querySelector('input');
  let images = [], variants = [];
  const mobileMedia = '(max-width: 767px)';

  function displayUrl() {
    const node = version.value === 'all' ? variants[0] : variants[Number(version.value)];
    input.setCustomValidity('');
    input.value = node?.getAttribute('data-src') || node?.getAttribute('src') ||
      node?.getAttribute('data-srcset') || node?.getAttribute('srcset') || '';
  }

  function displayImage() {
    const img = images[target.selectedIndex];
    const picture = img.closest('picture');
    const hero = picture && img.closest('#cb-hero-main,.cb-collection-hero,[data-cb-ui-block="hero"]');
    const sources = picture?.querySelectorAll(':scope > source') || [];
    variants = [img, ...sources];
    version.parentElement.hidden = !hero && !sources.length;
    version.replaceChildren(new Option('Все версии', 'all'), new Option(hero ? 'Для ПК' : 'Основная (img)', '0'));
    if (hero) version.value = '0';
    let hasMobile = false;
    sources.forEach((source, i) => {
      const mobile = hero && source.media.replace(/\s/g, '') === mobileMedia.replace(/\s/g, '');
      hasMobile ||= Boolean(mobile);
      const label = [mobile ? 'Для телефона' : source.media, source.type].filter(Boolean).join(' · ');
      version.add(new Option(label || 'Вариант ' + (i + 1), i + 1));
    });
    if (hero && !hasMobile) version.add(new Option('Для телефона (добавить)', variants.length));
    displayUrl();
  }

  function choose(node) {
    const index = images.indexOf(node?.matches('picture') ? node.querySelector('img') : node);
    if (index < 0) return;
    target.selectedIndex = index;
    displayImage();
    panel.scrollIntoView({block:'nearest'});
  }

  function apply() {
    const url = input.value.trim();
    if (!/^(https?:\/\/|\/)/i.test(url) || /[\s\\]/.test(url) || !URL.canParse(url, location.href)) {
      input.setCustomValidity('Введите ссылку http://, https:// или путь от корня сайта /…');
      input.reportValidity();
      return;
    }
    const index = Number(version.value);
    if (index === variants.length) {
      const source = variants[0].ownerDocument.createElement('source');
      source.media = mobileMedia;
      source.setAttribute('srcset', url);
      variants[0].closest('picture').prepend(source);
      displayImage();
      version.value = '1';
      displayUrl();
      changed();
      return;
    }
    const nodes = version.value === 'all' ? variants : [variants[index]];
    for (const node of nodes) {
      const attribute = node.matches('img') ? 'src' : 'srcset';
      if (node.hasAttribute(attribute) || !node.hasAttribute('data-' + attribute)) node.setAttribute(attribute, url);
      for (const name of ['data-src', 'srcset', 'data-srcset']) {
        if (node.hasAttribute(name)) node.setAttribute(name, url);
      }
    }
    displayUrl();
    changed();
  }
  target.addEventListener('change', displayImage);
  version.addEventListener('change', displayUrl);
  input.addEventListener('input', () => input.setCustomValidity(''));
  input.addEventListener('keydown', event => { if (event.key === 'Enter') apply(); });
  panel.querySelector('button').addEventListener('click', apply);
  return {
    choose,
    select(scope, node) {
      images = [scope, ...scope.querySelectorAll('img')].filter(img =>
        img.matches('img') && !img.closest('.cb-slider,.widget-container[data-local-widget],.widget-container[data-hash]'));
      panel.hidden = !images.length;
      if (panel.hidden) return;
      target.replaceChildren(...images.map((img, i) =>
        new Option((i + 1) + ' · ' + (img.alt || img.getAttribute('src')?.split('/').pop() || 'Изображение'), i)));
      displayImage();
      choose(node);
    }
  };
}
