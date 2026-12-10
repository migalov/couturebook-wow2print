(async()=>{
  const {setElementAppearance,setBlockBackground}=await import('/ui-appearance.js');
  const settings=new WeakMap();
  let toastTimer;
  document.querySelectorAll('.uikit-example').forEach(example=>{
    settings.set(example,{appearance:{},background:'default'});
    const canvas=example.querySelector('.uikit-example__canvas');
    const updateLink=()=>{
      const link=example.querySelector('.uikit-example__bar a'),value=settings.get(example);
      link.href=link.href.split('?')[0]+'?'+new URLSearchParams({appearance:JSON.stringify(value.appearance),background:value.background});
    };
    const background=example.querySelector('[data-block-background]');
    background.addEventListener('change',()=>{
      settings.get(example).background=background.value;
      setBlockBackground(canvas.querySelector('[data-cb-ui-block]'),background.value);
      updateLink();
    });
    const target=example.querySelector('[data-appearance-target]');
    if(!target)return;
    const color=example.querySelector('[data-appearance-color]'),style=example.querySelector('[data-appearance-style]'),fill=example.querySelector('[data-appearance-fill]');
    const sync=()=>{
      const state=settings.get(example).appearance[target.value]||{};
      color.value=state.color||'default';style.value=state.style||'default';fill.value=state.fill||'default';
      example.querySelector('[data-appearance-fill-label]').hidden=target.selectedOptions[0].dataset.button!=='true';
    };
    target.addEventListener('change',sync);
    [color,style,fill].forEach(select=>select.addEventListener('change',()=>{
      const value={color:color.value,style:style.value,fill:fill.value};
      settings.get(example).appearance[target.value]=value;
      const option=target.selectedOptions[0],index=Number(target.value.split(':')[1]);
      const element=example.querySelector('.uikit-example__canvas').querySelectorAll('.'+option.dataset.class)[index];
      setElementAppearance(element,option.dataset.class,value);
      updateLink();
    }));
    sync();
  });
  document.querySelectorAll('[data-copy-block]').forEach(button=>button.addEventListener('click',async()=>{
    const toast=document.querySelector('.uikit-toast');
    try{
      const {appearance,background}=settings.get(button.closest('.uikit-example'));
      const response=await fetch(`/api/ui-blocks/${button.dataset.copyBlock}/${button.dataset.variant}?`+new URLSearchParams({appearance:JSON.stringify(appearance),background}));
      if(!response.ok)throw new Error('Не удалось получить код блока');
      const block=await response.json();
      await navigator.clipboard.writeText(block.code);
      toast.textContent='Блок с выбранным оформлением скопирован';
    }catch(error){toast.textContent=error.message;}
    toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,3200);
  }));
})();
