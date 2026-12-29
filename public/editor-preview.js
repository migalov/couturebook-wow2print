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
    .tools[data-editing] > :not(.text-tools){display:none}
    .text-tools{display:flex;align-items:center;gap:inherit;flex-wrap:wrap}
    .text-tools button,[data-action=text]{min-height:calc(44px * var(--cb-tool-zoom,1))}
    .text-tools [aria-pressed=true]{background:#f3f1ec;border-color:#947e5a}
    button:disabled{opacity:.55;cursor:default}
    .block-grip{touch-action:none;cursor:grab;user-select:none;white-space:nowrap;color:#594527}
    .tools[data-moving]{opacity:0;pointer-events:none}
    .block-drop{position:fixed;height:3px;background:#806946;pointer-events:none;box-shadow:0 0 0 1px white;font-size:0}
    .block-drop::before{content:attr(data-caption);position:absolute;left:8px;bottom:0;padding:7px 12px;color:white;background:#594527;font:calc(12px * var(--cb-tool-zoom,1))/1.3 Arial,sans-serif}
    .block-drop[data-below=true]::before{bottom:auto;top:0}
    .width{position:fixed;pointer-events:none;--z:var(--cb-tool-zoom,1)}
    .grip{position:absolute;top:50%;transform:translateY(-50%);width:calc(22px * var(--z));height:calc(32px * var(--z));pointer-events:auto;cursor:ew-resize;touch-action:none;user-select:none}
    .grip::after{content:"";position:absolute;inset:15% 28%;background:#806946;border:2px solid white;border-radius:8px;box-shadow:0 1px 4px #0005}
    .grip:hover::after,.grip:active::after{background:#332b20}
    .width output{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);padding:4px 8px;background:#332b20;color:white;border-radius:4px;font:calc(12px * var(--z))/1.4 Arial,sans-serif;white-space:nowrap}
  </style><div class="outline"></div><div class="tools" role="toolbar" aria-label="Оформление выбранного элемента"><span class="name"></span><button data-action="block">Весь блок</button><button data-action="parent">Родитель</button><button data-action="text">Текст ✎</button><button data-action="widget" hidden>Открыть виджет ↗</button><label class="appearance">Текст <select name="color" aria-label="Цвет текста"></select></label><label class="appearance">Фон <select name="fill" aria-label="Цвет фона"></select></label><select class="appearance" name="style" aria-label="Начертание"><option value="default">Как в шаблоне</option><option value="normal">Прямой</option><option value="italic">Курсив</option></select><div class="text-tools" hidden><button data-action="italic" aria-pressed="false" aria-keyshortcuts="Control+i Meta+i"><i>Курсив</i></button><button data-action="done">Готово</button></div></div>`;
  const outline = shadow.querySelector('.outline'), tools = shadow.querySelector('.tools');
  tools.querySelector('[data-action=text]').insertAdjacentHTML('afterend',
    '<button data-action="add-paragraph" hidden>+ Абзац</button><button data-action="copy-element" hidden>Дублировать элемент</button><button data-action="remove-element" hidden>Удалить элемент</button>');
  const widthBox = document.createElement('div');
  widthBox.className = 'width';
  widthBox.hidden = true;
  widthBox.innerHTML = '<div class="grip" data-side="-1"></div><div class="grip" data-side="1"></div><output hidden></output>';
  shadow.append(widthBox);
  const grips = widthBox.querySelectorAll('.grip'), readout = widthBox.querySelector('output');
  let widthNode, drag;
  for (const grip of grips) {
    grip.title = 'Потяните, чтобы изменить максимальную ширину';
    grip.addEventListener('pointerdown', event => {
      if (drag || event.button !== 0 || !widthNode) return;
      event.preventDefault();
      grip.setPointerCapture(event.pointerId);
      const node = widthNode, rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);
      const width = parseFloat(style.width);
      const previous = node.style.getPropertyValue('max-width'), priority = node.style.getPropertyPriority('max-width');
      const oldWidth = node.style.getPropertyValue('width'), widthPriority = node.style.getPropertyPriority('width');
      const restore = () => {
        node.style.setProperty('width', oldWidth, widthPriority);
        node.style.setProperty('max-width', previous, priority);
      };
      // Auto-sized text can be narrower than its column even at max-width:100%.
      // Measure the full slot in this layout, then restore the authored width.
      node.style.setProperty('max-width', '100%', 'important');
      node.style.setProperty('width', '100%', 'important');
      const limit = Math.ceil(parseFloat(style.width));
      // Measure how the layout distributes a width change (auto margins, flex, grid).
      node.style.setProperty('max-width', Math.max(1,width-8)+'px', 'important');
      const probe = node.getBoundingClientRect();
      restore();
      const centered = rect.width-probe.width > 1 && Math.abs(rect.left+rect.right-probe.left-probe.right)<1;
      drag = {node, pointer:event.pointerId, x:event.clientX, width, limit, restore,
        factor:Number(grip.dataset.side)*(centered?2:1)};
    });
    grip.addEventListener('pointermove', event => {
      if (drag?.pointer !== event.pointerId) return;
      const delta = event.clientX-drag.x;
      if (Math.abs(delta)<2) {
        drag.restore();
        drag.value = null;
      } else {
        drag.value = Math.max(1,Math.min(drag.limit,Math.round(drag.width+delta*drag.factor)));
        drag.node.style.setProperty('width', '100%', 'important');
        drag.node.style.setProperty('max-width', 'min(100%, '+drag.value+'px)', 'important');
        readout.textContent = drag.value+' px';
      }
      readout.hidden = !drag.value;
      position();
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) {
      grip.addEventListener(type, event => {
        if (drag?.pointer === event.pointerId) endResize(type==='pointerup');
      });
    }
  }
  function endResize(commit=false) {
    if (!drag) return;
    const {node,value,restore} = drag;
    drag = null;
    // Keep capture until pointerup after Escape so the click stays on the grip.
    if (commit && value) send('width',{id:node.getAttribute(attr),width:value});
    else restore();
    readout.hidden = true;
    position();
  }
  addEventListener('blur', () => endResize());
  const textTools = tools.querySelector('.text-tools'), italicButton = textTools.querySelector('[data-action=italic]');
  italicButton.insertAdjacentHTML('afterend', '<button data-action="link" title="Ссылка (Ctrl+K)" aria-keyshortcuts="Control+k Meta+k">Ссылка</button><button data-action="nbsp">Неразрывный пробел</button>');
  const linkButton = textTools.querySelector('[data-action=link]');
  let pendingLink;
  italicButton.insertAdjacentHTML('beforebegin', `
    <button data-action="align" data-align="left">По левому краю</button>
    <button data-action="align" data-align="center">По центру</button>
    <button data-action="align" data-align="right">По правому краю</button>
    <button data-action="bold" aria-pressed="false" aria-keyshortcuts="Control+b Meta+b"><b>Жирный</b></button>`);
  const formatButtons = textTools.querySelectorAll('[data-action=bold],[data-action=italic]');
  const alignButtons = textTools.querySelectorAll('[data-align]');
  function alignmentTarget() {
    return editing.closest('h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption') ||
      (editing.matches('.cb-ui-copy--main,.cb-ui-copy--mobile') ? editing.parentElement : editing);
  }
  function showAlignment(node) {
    const {textAlign, direction} = getComputedStyle(node);
    const current = textAlign === 'start' || textAlign === 'end'
      ? ((textAlign === 'start') === (direction === 'ltr') ? 'left' : 'right') : textAlign;
    for (const button of alignButtons) button.setAttribute('aria-pressed', String(button.dataset.align === current));
  }
  const colors = [['default','Как в шаблоне'],['black','Черный'],['white','Белый'],['bronze','Бронза'],['bronze-fill','Бронза фон'],['gray','Серый'],['light','Светлый'],['red','Красный'],['green','Зеленый']];
  const options = list => list.map(([value, name]) => `<option value="${value}">${name}</option>`).join('');
  shadow.querySelector('[name=color]').innerHTML = options(colors.filter(([id]) => id !== 'bronze-fill'));
  shadow.querySelector('[name=fill]').innerHTML = options([...colors,['transparent','Прозрачный'],['tartan','Клетка']]);
  let selected, editing, original, lastHtml, textRange, session, initialized = false;
  const send = (type, extra = {}) => { if (initialized) parent.postMessage({ cbEditor: true, session, type, ...extra }, '*'); };
  const byId = id => [...document.querySelectorAll(`[${attr}]`)].find(e => e.getAttribute(attr) === id);
  // Only the editor iframe gains drag controls; authored HTML and CMS cards stay intact.
  const catalogDrag = (() => {
    let enabled=false,dragged=null,over=null,pending=false,timer,scrollFrame=0,scrollStep=0;
    const selector='.bg-content-site .widget-products .widget-products__items';
    const style=document.createElement('style');
    style.setAttribute('data-cb-preview-catalog-style','');
    style.textContent='[data-cb-preview-catalog-item]{cursor:grab!important}[data-cb-preview-catalog-item]:active{cursor:grabbing!important}[data-cb-preview-drop="before"]{box-shadow:inset 5px 0 #947e5a!important;outline:2px solid #947e5a!important}[data-cb-preview-drop="after"]{box-shadow:inset -5px 0 #947e5a!important;outline:2px solid #947e5a!important}[data-cb-preview-catalog-hint]{padding:12px 0;font:13px/1.5 Inter,Arial,sans-serif;color:#665439}';
    document.head.append(style);
    function grid(){return document.querySelector('.cb-idea-list .cb-native-catalog__grid')||document.querySelector(selector);}
    function items(){return [...(grid()?.children||[])].filter(n=>n.matches('.category-block,aside:has([data-catalog-promo])'));}
    function allowed(){
      return enabled&&!pending&&!editing&&Boolean(grid())&&
        !document.querySelector('.bg-content-site .tags-block input[data-tag]:checked')&&
        (document.querySelector('.cb-native-catalog__toolbar select')?.value||'recommended')==='recommended';
    }
    function clean(){
      dragged=null;over?.removeAttribute('data-cb-preview-drop');over=null;
      cancelAnimationFrame(scrollFrame);scrollFrame=0;scrollStep=0;
    }
    function update(){
      if(!enabled)return;
      const active=allowed();
      for(const item of items()){
        item.draggable=active;
        item.toggleAttribute('data-cb-preview-catalog-item',active);
      }
      const current=grid();if(!current)return;
      let hint=document.querySelector('[data-cb-preview-catalog-hint]');
      if(!hint){hint=document.createElement('div');hint.setAttribute('data-cb-preview-catalog-hint','');hint.setAttribute('role','status');}
      if(hint.nextElementSibling!==current)current.before(hint);
      const message=pending?'Обновляем порядок…':active?'Перетащите карточку или промоблок в нужное место. JSON обновится автоматически. Сохраните область после работы.':'Для перестановки сбросьте фильтры и выберите рекомендованную сортировку.';
      if(hint.textContent!==message)hint.textContent=message;
    }
    const observer=new MutationObserver(()=>update());
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    document.addEventListener('change',()=>queueMicrotask(update),true);
    function itemFor(event){
      const node=event.target instanceof Element?event.target:null;
      const item=node?.closest('.category-block,aside:has([data-catalog-promo])');
      return item?.parentElement===grid()?item:null;
    }
    function dropSide(item,event){
      const box=item.getBoundingClientRect();
      if(event.clientY<box.top+box.height*.2)return 'before';
      if(event.clientY>box.bottom-box.height*.2)return 'after';
      return event.clientX<box.left+box.width/2?'before':'after';
    }
    function scroll(){
      if(!dragged||!scrollStep){scrollFrame=0;return;}
      window.scrollBy(0,scrollStep);scrollFrame=requestAnimationFrame(scroll);
    }
    document.addEventListener('dragstart',event=>{
      const item=itemFor(event);if(!item)return;
      if(!allowed()){event.preventDefault();return;}
      clean();dragged=item;
      selected=null;position();
      event.stopImmediatePropagation();
      event.dataTransfer.effectAllowed='move';
      event.dataTransfer.setData('text/plain','cb-catalog-item');
      event.dataTransfer.setDragImage(item,16,16);
    },true);
    document.addEventListener('dragover',event=>{
      if(!dragged||!allowed())return;
      scrollStep=event.clientY<70?-16:event.clientY>innerHeight-70?16:0;
      if(!scrollFrame&&scrollStep)scrollFrame=requestAnimationFrame(scroll);
      const item=itemFor(event);
      if(!item||item===dragged){over?.removeAttribute('data-cb-preview-drop');over=null;return;}
      event.preventDefault();event.stopImmediatePropagation();event.dataTransfer.dropEffect='move';
      if(over!==item)over?.removeAttribute('data-cb-preview-drop');
      over=item;over.setAttribute('data-cb-preview-drop',dropSide(item,event));
    },true);
    document.addEventListener('drop',event=>{
      if(!dragged)return;
      event.preventDefault();event.stopImmediatePropagation();
      const target=itemFor(event);
      if(!allowed()||!target||target===dragged){clean();return;}
      const before=items();
      // Photocards sorts the CMS grid with CSS order, leaving DOM order intact.
      if(document.getElementById('cb-collection-catalog-settings')) before.sort((a,b)=>a.style.order-b.style.order);
      const ordered=before.slice(),from=ordered.indexOf(dragged);
      ordered.splice(from,1);
      ordered.splice(ordered.indexOf(target)+(dropSide(target,event)==='after'?1:0),0,dragged);
      const changed=ordered.some((item,index)=>item!==before[index]);
      clean();if(!changed)return;
      const layout=ordered.map(item=>{
        if(item.matches('aside'))return {type:'promo',id:item.querySelector('[data-catalog-promo]').dataset.catalogPromo};
        return {type:'product',visible:!item.hidden&&getComputedStyle(item).display!=='none',path:new URL(item.querySelector('.category-title').getAttribute('href'),document.baseURI).pathname.replace(/\/$/,'')};
      });
      pending=true;update();send('catalog-reorder',{layout});
      timer=setTimeout(()=>{pending=false;update();},5000);
    },true);
    document.addEventListener('dragend',clean,true);
    document.addEventListener('keydown',event=>{if(event.key==='Escape')clean();},true);
    return {
      configure(value){enabled=Boolean(value);update();},
      apply(data){
        clearTimeout(timer);pending=false;
        if(data.settings){
          const config=document.querySelector('#cb-status-product-data,#cb-collection-catalog-settings');
          if(config)config.textContent=JSON.stringify(data.settings);
          document.querySelector('[data-cb-native-catalog]')?.dispatchEvent(new CustomEvent('cb:catalog-layout',{detail:data.settings}));
        }
        update();
      }
    };
  })();
  // A dedicated handle keeps text selection, image editing and catalog dragging independent.
  const blockGrip=document.createElement('button');
  blockGrip.type='button';
  blockGrip.className='block-grip';
  blockGrip.textContent='⠿ Блок';
  blockGrip.title='Перетащите весь блок выше или ниже';
  blockGrip.hidden=true;
  tools.prepend(blockGrip);
  const marker=document.createElement('div');
  marker.className='block-drop';
  marker.hidden=true;
  shadow.append(marker);
  let blockIds=new Set(), movingBlock=null;
  function areaBlock(node){
    for(let n=node;n;n=n.parentElement){
      if(blockIds.has(n.getAttribute(attr))) return n;
    }
  }
  function showDestination(){
    const {x,y,block}=movingBlock;
    marker.hidden=true;
    movingBlock.destination=null;
    if(x<0 || y<0 || x>=innerWidth || y>=innerHeight) return;
    const target=areaBlock(document.elementFromPoint(x,y));
    if(!target || target===block) return;
    const rect=target.getBoundingClientRect();
    const before=y<rect.top+rect.height/2;
    const edge=before?rect.top:rect.bottom;
    movingBlock.destination={from:block.getAttribute(attr),to:target.getAttribute(attr),side:before?'before':'after'};
    marker.style.left=Math.max(0,rect.left)+'px';
    marker.style.width=(Math.min(innerWidth,rect.right)-Math.max(0,rect.left))+'px';
    marker.style.top=Math.max(2,Math.min(innerHeight-4,edge))+'px';
    marker.dataset.below=edge<48;
    marker.dataset.caption=before?'Вставить перед блоком':'Вставить после блока';
    marker.hidden=false;
  }
  function scrollForBlock(){
    if(!movingBlock) return;
    const {x,y}=movingBlock;
    if(x>=0 && x<innerWidth && y>=0 && y<innerHeight){
      const margin=Math.min(90,innerHeight/5);
      const delta=y<margin?y-margin:y>innerHeight-margin?y-innerHeight+margin:0;
      if(delta){
        scrollBy({top:delta/4,behavior:'instant'});
        showDestination();
      }
    }
    movingBlock.frame=requestAnimationFrame(scrollForBlock);
  }
  function finishMove(commit=false){
    if(!movingBlock) return;
    const {destination,frame}=movingBlock;
    movingBlock=null;
    cancelAnimationFrame(frame);
    // Let pointerup release capture so Escape cannot click the drop target.
    marker.hidden=true;
    tools.removeAttribute('data-moving');
    position();
    if(commit && destination) send('block-reorder',destination);
  }
  blockGrip.addEventListener('pointerdown',event=>{
    const block=areaBlock(selected);
    if(!block || editing || drag || movingBlock || event.button!==0) return;
    event.preventDefault();
    blockGrip.focus({preventScroll:true});
    blockGrip.setPointerCapture(event.pointerId);
    movingBlock={block,pointer:event.pointerId,x:event.clientX,y:event.clientY};
  });
  blockGrip.addEventListener('pointermove',event=>{
    if(event.pointerId!==movingBlock?.pointer) return;
    if(!movingBlock.frame){
      if(Math.hypot(event.clientX-movingBlock.x,event.clientY-movingBlock.y)<5) return;
      tools.setAttribute('data-moving','');
      movingBlock.frame=requestAnimationFrame(scrollForBlock);
      position();
    }
    movingBlock.x=event.clientX;
    movingBlock.y=event.clientY;
    showDestination();
  });
  blockGrip.addEventListener('pointerup',event=>{
    if(event.pointerId!==movingBlock?.pointer) return;
    if(movingBlock.frame){
      movingBlock.x=event.clientX;
      movingBlock.y=event.clientY;
      showDestination();
    }
    finishMove(true);
  });
  for(const name of ['pointercancel','lostpointercapture']) blockGrip.addEventListener(name,()=>finishMove());
  addEventListener('blur',()=>finishMove());
  document.addEventListener('keydown',event=>{
    if(movingBlock && event.key==='Escape'){event.preventDefault();finishMove();}
  },true);
  function position() {
    if(movingBlock?.frame){
      widthBox.hidden=true;
      const box=movingBlock.block.getBoundingClientRect();
      outline.style.cssText='display:block;left:'+box.left+'px;top:'+box.top+'px;width:'+box.width+'px;height:'+box.height+'px';
      return;
    }
    blockGrip.hidden=blockIds.size<2 || !areaBlock(selected);
    widthBox.hidden = editing || !selected?.isConnected || !widthNode?.isConnected;
    if (!widthBox.hidden) {
      const box = widthNode.getBoundingClientRect();
      widthBox.hidden = !box.width || !box.height || box.bottom<0 || box.top>innerHeight;
      widthBox.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
      const half = grips[0].offsetWidth/2;
      grips[0].style.left = Math.max(-half,-box.left)+'px';
      grips[1].style.right = Math.max(-half,box.right-document.documentElement.clientWidth)+'px';
    }
    if (!selected?.isConnected) { outline.style.display = tools.style.display = 'none'; return; }
    const r = (drag?.node || editing || selected).getBoundingClientRect();
    outline.style.cssText = `display:block;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    if (drag) { tools.style.display = 'none'; return; }
    tools.style.display = 'flex';
    const height = tools.offsetHeight;
    tools.style.left = `${Math.max(8, Math.min(r.left, innerWidth - tools.offsetWidth - 8))}px`;
    const top = r.top >= height + 16 ? r.top - height - 8 : r.bottom + 8;
    tools.style.top = `${Math.max(8, Math.min(top, innerHeight - height - 8))}px`;
    if (r.bottom < 0 || r.top > innerHeight) outline.style.display = tools.style.display = 'none';
  }
  function choose(node) {
    if (!node) return;
    endResize();
    widthNode = null;
    if (editing && !editing.contains(node)) finish();
    selected = node;
    send('select', { id: node.getAttribute(attr) });
    position();
  }
  function target(event) {
    const node = event.target instanceof Element ? event.target : event.target.parentElement;
    if (node === host || host.contains(node)) return null;
    const proxy=node.closest('[data-cb-preview-proxy]');
    if(proxy) return byId(proxy.dataset.cbPreviewProxy);
    return node.closest('[data-cb-preview-linked]') || node.closest(`[${attr}]`);
  }
  function editable(node) {
    return node && !node.closest('[data-cb-preview-linked],svg') && node.matches('h1,h2,h3,h4,h5,h6,p,span,a,li,em,strong,b,i,small,figcaption,blockquote,button,label') && !node.querySelector('section,article,div,p,ul,ol,input,button,table,img,svg') && node.textContent.trim();
  }
  function startText() {
    const visibleCopy = node => [...node.querySelectorAll(':scope > .cb-ui-copy--main, :scope > .cb-ui-copy--mobile')]
      .find(copy => getComputedStyle(copy).display !== 'none') || node;
    if (!selected) return;
    let node = visibleCopy(selected);
    if (node.matches('em,i,strong,b,small,span') && !node.matches('.cb-ui-copy--main,.cb-ui-copy--mobile')) {
      const container = node.parentElement.closest('.cb-ui-copy--main,.cb-ui-copy--mobile,h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,a,button,label');
      if (editable(container)) node = visibleCopy(container);
    }
    const inlineLink = node.matches('a') && editable(node.parentElement) ? node : null;
    if (inlineLink) node = inlineLink.parentElement;
    if (!editable(node) || editing === node) return;
    finish(); editing = node; lastHtml = original = editing.innerHTML;
    showAlignment(alignmentTarget());
    tools.setAttribute('data-editing',''); textTools.hidden = false;
    editing.setAttribute('contenteditable', 'true'); editing.focus();
    const range = document.createRange(); range.selectNodeContents(inlineLink || editing);
    const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    rememberSelection();
    position();
    send('editing', { active: true });
  }
  function rememberSelection() {
    if (!editing || pendingLink) return;
    const selection = getSelection();
    const range = selection.rangeCount ? selection.getRangeAt(0) : null;
    if (!range || !editing.contains(range.startContainer) || !editing.contains(range.endContainer)) return;
    textRange = range.cloneRange();
    const link = currentLink(range);
    linkButton.disabled = !!editing.closest('a,button') || (!link && !range.toString().trim());
    linkButton.setAttribute('aria-pressed', String(!!link));
    for (const button of formatButtons) {
      button.disabled = range.collapsed;
      button.setAttribute('aria-pressed', String(!range.collapsed && document.queryCommandState(button.dataset.action)));
    }
  }
  function currentLink(range) {
    const node = range.commonAncestorContainer;
    return (node.nodeType === 1 ? node : node.parentElement).closest('a[href]');
  }
  function requestLink() {
    rememberSelection();
    if (!textRange || pendingLink || linkButton.disabled) return;
    const link = currentLink(textRange);
    pendingLink = {range:textRange.cloneRange(), link};
    send('edit-link', {href:link?.getAttribute('href'),newTab:link?.target.toLowerCase()==='_blank'});
  }
  function applyLink(href,newTab) {
    if (!editing || !pendingLink) return;
    const {range,link} = pendingLink;
    pendingLink = null;
    editing.focus({preventScroll:true});
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    if (href === undefined) return;
    const setTarget = anchor => {
      if (newTab) anchor.target = '_blank';
      else anchor.removeAttribute('target');
    };
    if (link) {
      if (href) {
        link.setAttribute('href', href);
        setTarget(link);
      }
      else {
        if (selected === link) {
          selected = editing;
          send('select', {id:editing.getAttribute(attr)});
        }
        link.replaceWith(...link.childNodes);
      }
    } else if (href) {
      // Formatting across the selection can produce several anchors.
      const existing = new Set(editing.querySelectorAll('a'));
      document.execCommand('createLink', false, href);
      for (const anchor of editing.querySelectorAll('a')) {
        if (!existing.has(anchor) || selection.containsNode(anchor,true)) setTarget(anchor);
      }
    }
    textUpdate();
    rememberSelection();
    position();
  }
  function applyTextAction(action) {
    if (!editing || !textRange || (action !== 'nbsp' && textRange.collapsed)) return;
    const range = textRange.cloneRange();
    editing.focus({preventScroll:true});
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    // Keep Chrome from converting the space to a regular one on the next keystroke.
    if (action === 'nbsp') {
      document.execCommand('insertHTML', false, '<span data-cb-preview-space style="white-space:pre">&nbsp;</span>');
      const space = selection.focusNode?.parentElement?.closest('[data-cb-preview-space]');
      if (space) {
        range.setStartAfter(space);
        range.collapse(true);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    } else document.execCommand(action);
    textUpdate();
    rememberSelection();
  }
  function unwrapSpaces(root) {
    root.querySelectorAll('[data-cb-preview-space]').forEach(space => space.replaceWith(...space.childNodes));
  }
  function textUpdate() {
    if (!editing || editing.innerHTML === lastHtml) return;
    lastHtml = editing.innerHTML;
    let html = lastHtml;
    if (html.includes('data-cb-preview-space')) {
      const copy = editing.cloneNode(true);
      unwrapSpaces(copy);
      html = copy.innerHTML;
    }
    send('text', { id: editing.getAttribute(attr), html });
  }
  function finish(cancel = false) {
    if (!editing) return;
    if (cancel) editing.innerHTML = original;
    textUpdate();
    unwrapSpaces(editing);
    editing.removeAttribute('contenteditable'); editing = textRange = pendingLink = null;
    tools.removeAttribute('data-editing'); textTools.hidden = true;
    send('editing', { active: false }); position();
  }
  document.addEventListener('click', event => {
    if (event.composedPath().includes(host)) return;
    if (event.target.closest('.cb-club-form :is(input,label,button)')) return;
    event.stopImmediatePropagation();
    if(editing?.contains(event.target)||event.target===editing){
      if(event.target.closest('a'))event.preventDefault();
      return;
    }
    event.preventDefault();
    const node = target(event); if (node) choose(node); else { finish(); selected = null; position(); }
  }, true);
  document.addEventListener('dblclick', event => { if (event.composedPath().includes(host)) return; const node=target(event); if(node){event.preventDefault();event.stopImmediatePropagation();choose(node);startText();} }, true);
  document.addEventListener('submit', event => {
    event.preventDefault();
    if (!event.target.matches('.cb-club-form[action="#"]')) event.stopImmediatePropagation();
  }, true);
  document.addEventListener('input', event => { if (editing?.contains(event.target) || event.target === editing) textUpdate(); }, true);
  document.addEventListener('selectionchange', rememberSelection);
  document.addEventListener('keydown', event => {
    if (drag && event.key === 'Escape') { event.preventDefault(); endResize(); return; }
    if (!editing) return;
    if ((event.ctrlKey || event.metaKey) && event.code === 'KeyK') { event.preventDefault(); requestLink(); return; }
    if (event.key === 'Escape') { event.preventDefault(); finish(true); }
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); editing.blur(); finish(); }
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey &&
        (event.code === 'KeyB' || event.key.toLowerCase() === 'b')) {
      event.preventDefault(); applyTextAction('bold');
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'i') { event.preventDefault(); applyTextAction('italic'); }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); finish(); send('save'); }
  }, true);
  document.addEventListener('paste', event => {
    if (!editing) return;
    event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  }, true);
  document.addEventListener('focusout', event => { if(!pendingLink && event.target===editing && event.relatedTarget!==host)finish(); }, true);
  tools.addEventListener('pointerdown', event => {
    if (event.target.closest('button')) { rememberSelection(); event.preventDefault(); }
  });
  tools.addEventListener('click', event => {
    const action = event.target.closest('button')?.dataset.action;
    if (action === 'text') startText();
    else if (action === 'link') requestLink();
    else if (action === 'align' && editing) {
      const node = alignmentTarget(), value = event.target.closest('button').dataset.align;
      node.style.setProperty('text-align', value, 'important');
      showAlignment(node);
      send('alignment', { id: node.getAttribute(attr), value });
      position();
    }
    else if (action === 'bold' || action === 'italic' || action === 'nbsp') applyTextAction(action);
    else if (action === 'done') finish();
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
    if (data.type === 'init') { session = data.session; initialized = true; blockIds=new Set(data.blockIds || []); catalogDrag.configure(data.catalogReorder); host.style.setProperty('--cb-tool-zoom',String(1/(data.scale||1))); if(data.scroll)scrollTo(data.scroll.x,data.scroll.y); send('ready'); return; }
    if (!initialized || data.session !== session) return;
    if (data.type === 'link-result') { applyLink(data.href,data.newTab); return; }
    if(data.type==='catalog-reorder-result'){catalogDrag.apply(data);return;}
    if(data.type==='catalog-items'){
      const area=document.querySelector('.cb-idea-list')||document.querySelector('.bg-content-site');
      if(area?.querySelector('.tags-block input[data-tag]:checked')){
        send('catalog-items',{requestId:data.requestId,error:'Сбросьте фильтры каталога перед настройкой порядка.'});return;
      }
      const items=[...(area?.querySelectorAll('.widget-products .widget-products__items > .category-block:not([data-cb-extra-product])')||[])].map((card,index)=>{
        const title=card.querySelector('.category-title');
        let path;try{path=new URL(title?.getAttribute('href'),document.baseURI).pathname.replace(/\/$/,'');}catch{return null;}
        const original=title?.cloneNode(true);
        original?.querySelector('.cb-product-title-text')?.remove();
        return {path,title:original?.textContent.trim()||path,shortTitle:card.querySelector('.cb-book-name,.cb-product-title-text')?.textContent.trim(),index:Number(card.dataset.cbCatalogIndex??index)};
      }).filter(Boolean).sort((a,b)=>a.index-b.index);
      send('catalog-items',{requestId:data.requestId,items});return;
    }
    if(data.type==='slide'){
      byId(data.id)?.querySelector('[data-cb-slider]')?.dispatchEvent(new CustomEvent('cb:show-slide',{detail:data.index}));
    }
    if (data.type === 'selection') {
      endResize();
      widthNode = data.widthId ? byId(data.widthId) : null;
      selected = byId(data.id); if (!selected) return;
      tools.querySelector('.name').textContent = data.label;
      tools.querySelector('[data-action=text]').hidden = !editable(selected);
      for(const action of ['add-paragraph','copy-element','remove-element'])
        tools.querySelector('[data-action='+action+']').hidden=!data.actions?.includes(action);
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
