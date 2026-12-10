// Runs only in the opaque-origin draft iframe. It never writes to the filesystem.
(() => {
  if (window.parent === window) return;
  const attr = 'data-cb-preview-node';
  const host = document.createElement('div');
  host.setAttribute('data-cb-preview-tools', '');
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483647!important;pointer-events:none!important';
  document.body.append(host);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
    *{box-sizing:border-box}[hidden]{display:none!important} .outline{position:fixed;border:2px solid #947e5a;pointer-events:none;display:none}
    .tools{position:fixed;display:none;align-items:center;gap:6px;max-width:calc(100vw - 16px);flex-wrap:wrap;padding:8px;background:#fff;color:#252a2b;border:1px solid #ddd;border-radius:7px;box-shadow:0 4px 20px #0003;pointer-events:auto;font:12px/1.3 Arial,sans-serif}
    button,select{font:12px Arial,sans-serif;border:1px solid #ddd;border-radius:4px;padding:7px;background:#fff;color:#252a2b;cursor:pointer;max-width:170px}
    label{display:flex;align-items:center;gap:4px} .name{max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}button:hover{background:#f3f1ec}
    .tools{font-size:calc(12px * var(--cb-tool-zoom,1));padding:calc(8px * var(--cb-tool-zoom,1));gap:calc(6px * var(--cb-tool-zoom,1))}
    button,select{font-size:calc(12px * var(--cb-tool-zoom,1));padding:calc(7px * var(--cb-tool-zoom,1));max-width:calc(170px * var(--cb-tool-zoom,1))}.name{max-width:calc(180px * var(--cb-tool-zoom,1))}
  </style><div class="outline"></div><div class="tools" role="toolbar" aria-label="Оформление выбранного элемента"><span class="name"></span><button data-action="block">Весь блок</button><button data-action="parent">Родитель</button><button data-action="text">Текст ✎</button><button data-action="widget" hidden>Открыть виджет ↗</button><label class="appearance">Текст <select name="color" aria-label="Цвет текста"></select></label><label class="appearance">Фон <select name="fill" aria-label="Цвет фона"></select></label><select class="appearance" name="style" aria-label="Начертание"><option value="default">Как в шаблоне</option><option value="normal">Прямой</option><option value="italic">Курсив</option></select></div>`;
  const outline = shadow.querySelector('.outline'), tools = shadow.querySelector('.tools');
  const colors = [['default','Как в шаблоне'],['black','Черный'],['white','Белый'],['bronze','Бронза'],['bronze-fill','Бронза фон'],['gray','Серый'],['light','Светлый'],['red','Красный'],['green','Зеленый']];
  const options = list => list.map(([value, name]) => `<option value="${value}">${name}</option>`).join('');
  shadow.querySelector('[name=color]').innerHTML = options(colors.filter(([id]) => id !== 'bronze-fill'));
  shadow.querySelector('[name=fill]').innerHTML = options([...colors,['transparent','Прозрачный'],['tartan','Клетка']]);
  let selected, editing, original, session, initialized = false;
  const send = (type, extra = {}) => { if (initialized) parent.postMessage({ cbEditor: true, session, type, ...extra }, '*'); };
  const byId = id => [...document.querySelectorAll(`[${attr}]`)].find(e => e.getAttribute(attr) === id);
  function position() {
    if (!selected?.isConnected) { outline.style.display = tools.style.display = 'none'; return; }
    const r = selected.getBoundingClientRect();
    outline.style.cssText = `display:block;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    tools.style.display = 'flex';
    const height = tools.offsetHeight;
    tools.style.left = `${Math.max(8, Math.min(r.left, innerWidth - tools.offsetWidth - 8))}px`;
    tools.style.top = `${Math.max(8, Math.min(r.top - height - 8, innerHeight - height - 8))}px`;
    if (r.bottom < 0 || r.top > innerHeight) outline.style.display = tools.style.display = 'none';
  }
  function choose(node) {
    if (!node) return;
    if (editing && !editing.contains(node)) finish();
    selected = node;
    send('select', { id: node.getAttribute(attr) });
    position();
  }
  function target(event) {
    const node = event.target instanceof Element ? event.target : event.target.parentElement;
    if (node === host || host.contains(node)) return null;
    return node.closest('[data-cb-preview-linked]') || node.closest(`[${attr}]`);
  }
  function editable(node) {
    return node && !node.closest('[data-cb-preview-linked],svg') && node.matches('h1,h2,h3,h4,h5,h6,p,span,a,li,em,strong,b,i,small,figcaption,blockquote,button,label') && !node.querySelector('section,article,div,p,ul,ol,input,button,table,img,svg') && node.textContent.trim();
  }
  function startText() {
    if (!editable(selected)) return;
    if (editing === selected) return;
    finish(); editing = selected; original = editing.innerHTML;
    editing.setAttribute('contenteditable', 'true'); editing.focus();
    const range = document.createRange(); range.selectNodeContents(editing);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    send('editing', { active: true });
  }
  function textUpdate() { if (editing) send('text', { id: editing.getAttribute(attr), html: editing.innerHTML }); }
  function finish(cancel = false) {
    if (!editing) return;
    if (cancel) editing.innerHTML = original;
    textUpdate(); editing.removeAttribute('contenteditable'); editing = null;
    send('editing', { active: false }); position();
  }
  document.addEventListener('click', event => {
    if (event.composedPath().includes(host)) return;
    event.stopImmediatePropagation();
    if(editing?.contains(event.target)||event.target===editing)return;
    event.preventDefault();
    const node = target(event); if (node) choose(node); else { finish(); selected = null; position(); }
  }, true);
  document.addEventListener('dblclick', event => { if (event.composedPath().includes(host)) return; const node=target(event); if(node){event.preventDefault();event.stopImmediatePropagation();choose(node);startText();} }, true);
  document.addEventListener('submit', event => { event.preventDefault(); event.stopImmediatePropagation(); }, true);
  document.addEventListener('input', event => { if (editing?.contains(event.target) || event.target === editing) textUpdate(); }, true);
  document.addEventListener('keydown', event => {
    if (!editing) return;
    if (event.key === 'Escape') { event.preventDefault(); finish(true); }
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); editing.blur(); finish(); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); finish(); send('save'); }
  }, true);
  document.addEventListener('paste', event => {
    if (!editing) return;
    event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  }, true);
  document.addEventListener('focusout', event => { if(event.target===editing)finish(); }, true);
  tools.addEventListener('pointerdown', event => { if (event.target.closest('button')) event.preventDefault(); });
  tools.addEventListener('click', event => {
    const action = event.target.dataset.action;
    if (action === 'text') startText();
    else if (action === 'parent') { finish(); choose(selected?.parentElement?.closest(`[${attr}]`)); }
    else if (action) { finish(); send(action, { id: selected?.getAttribute(attr) }); }
  });
  tools.addEventListener('change', event => {
    finish(); send('appearance', { id: selected?.getAttribute(attr), property: event.target.name, value: event.target.value });
  });
  addEventListener('scroll', position, true); addEventListener('resize', position);
  new ResizeObserver(position).observe(document.body);
  addEventListener('message', event => {
    if (event.source !== parent || !event.data?.cbEditor) return;
    const data = event.data;
    if (data.type === 'init') { session = data.session; initialized = true; host.style.setProperty('--cb-tool-zoom',String(1/(data.scale||1))); if(data.scroll)scrollTo(data.scroll.x,data.scroll.y); send('ready'); return; }
    if (!initialized || data.session !== session) return;
    if (data.type === 'selection') {
      selected = byId(data.id); if (!selected) return;
      tools.querySelector('.name').textContent = data.label;
      tools.querySelector('[data-action=text]').hidden = !editable(selected);
      tools.querySelector('[data-action=widget]').hidden = !data.linked;
      tools.querySelectorAll('.appearance').forEach(e => e.hidden = data.linked);
      for (const key of ['color','fill','style']) tools.querySelector(`[name=${key}]`).value = data[key] || 'default';
      position();
    }
    if (data.type === 'patch') {
      const node = byId(data.id), block = byId(data.blockId);
      if(node)node.className = data.classes;
      if(block)block.setAttribute('data-cb-style-scope', data.scope);
      let style = document.querySelector('style[data-cb-preview-appearance]');
      if (!style) { style = document.createElement('style'); style.setAttribute('data-cb-preview-appearance',''); document.head.append(style); }
      style.textContent = data.css; position();
    }
    if(data.type==='finish')finish();
    if(data.type==='scale'){host.style.setProperty('--cb-tool-zoom',String(1/(data.scale||1)));position();}
    if(data.type==='locate'){ const node=byId(data.id); if(node){choose(node);node.scrollIntoView({block:'center',behavior:'smooth'});} }
  });
  addEventListener('scroll', () => send('scroll', { x: scrollX, y: scrollY }), { passive: true });
})();
