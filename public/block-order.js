// The only valid anchors are blocks collected from the active editable fragment.
export function blockBundle(block) {
  const type=block.dataset.cbUiBlock, scope=block.dataset.cbStyleScope;
  const nodes=[block];
  let before=block.previousElementSibling;
  while(before && ((type && before.getAttribute('data-cb-ui-style')===type) ||
    (scope && before.getAttribute('data-cb-editor-style')===scope))){
    nodes.unshift(before);
    before=before.previousElementSibling;
  }
  const after=block.nextElementSibling;
  if(type && after?.getAttribute('data-cb-ui-script')===type) nodes.push(after);
  return nodes;
}

export function faqNeighbor(block){
  if(!block?.matches('.cb-idea-faq > div > .widget-container:only-child')) return null;
  const column=block.parentElement,row=column.parentElement;
  if(row.children.length!==2) return null;
  const other=column.nextElementSibling || column.previousElementSibling;
  return other.querySelector(':scope > .widget-container:only-child');
}

export function reorderBlocks(blocks,from,to,side){
  if(!Number.isInteger(from)||!Number.isInteger(to)||!['before','after'].includes(side)) return false;
  const block=blocks[from],target=blocks[to];
  if(!block||!target||block===target||block.ownerDocument!==target.ownerDocument) return false;
  if(block.contains(target)||target.contains(block)) return false;
  if(faqNeighbor(block)===target){
    const column=block.parentElement,other=target.parentElement;
    if(side==='before') other.before(column);
    else other.after(column);
    return true;
  }
  const moving=blockBundle(block), anchor=blockBundle(target);
  if(side==='before'){
    if(anchor[0].previousElementSibling===moving.at(-1)) return false;
    anchor[0].before(...moving);
  }else{
    if(anchor.at(-1).nextElementSibling===moving[0]) return false;
    anchor.at(-1).after(...moving);
  }
  return true;
}

export function enableStructureDrag(list,move){
  let source,over;
  function clear(){
    source?.classList.remove('is-moving');
    over?.removeAttribute('data-drop');
    source=over=null;
  }
  function destination(event){
    const row=event.target.closest('button[data-block]');
    if(!row||row===source||!list.contains(source)) return null;
    const rect=row.getBoundingClientRect();
    const side=event.clientY<rect.top+rect.height/2?'before':'after';
    return {row,side};
  }
  list.addEventListener('dragstart',event=>{
    clear();
    source=event.target.closest('button[data-block]');
    if(!source) return;
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('application/x-cb-block',source.dataset.block);
    source.classList.add('is-moving');
  });
  list.addEventListener('dragover',event=>{
    if(!source) return;
    const target=destination(event);
    over?.removeAttribute('data-drop');
    if(!target) return;
    event.preventDefault();
    event.dataTransfer.dropEffect='move';
    over=target.row;
    over.dataset.drop=target.side;
  });
  list.addEventListener('dragleave',event=>{
    if(!list.contains(event.relatedTarget)) over?.removeAttribute('data-drop');
  });
  list.addEventListener('drop',event=>{
    if(!source) return;
    event.preventDefault();
    const target=destination(event), from=Number(source.dataset.block);
    clear();
    if(target) move(from,Number(target.row.dataset.block),target.side);
  });
  list.addEventListener('dragend',clear);
  list.addEventListener('keydown',event=>{
    const row=event.target.closest('button[data-block]');
    if(!row || !event.altKey || !['ArrowUp','ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const from=Number(row.dataset.block),up=event.key==='ArrowUp';
    if(move(from,from+(up?-1:1),up?'before':'after')) list.querySelector('.is-active')?.focus();
  });
}
