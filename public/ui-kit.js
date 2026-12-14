(async()=>{
  const {setElementAppearance,setBlockBackground}=await import('/ui-appearance.js');
  const {setMobileText}=await import('/ui-mobile-text.js');
  const settings=new WeakMap();
  let toastTimer;
  document.querySelectorAll('.uikit-example').forEach(example=>{
    settings.set(example,{appearance:{},background:'default'});
    const canvas=example.querySelector('.uikit-example__canvas');
    const frame=canvas.querySelector('[data-catalog-preview]');
    if(frame){
      let observer;
      const resize=()=>{
        observer?.disconnect();
        const panel=frame.contentDocument?.querySelector('.cb-ui-catalog-controls');
        if(!panel)return;
        observer=new ResizeObserver(()=>{frame.style.height=Math.ceil(panel.getBoundingClientRect().height)+'px';});
        observer.observe(panel);
      };
      frame.addEventListener('load',resize);
      resize();
    }
    const updateLink=()=>{
      const link=example.querySelector('.uikit-example__bar a'),value=settings.get(example);
      link.href=link.href.split('?')[0]+'?'+new URLSearchParams({appearance:JSON.stringify(value.appearance),background:value.background});
      if(frame)frame.src=link.href;
    };
    const background=example.querySelector('[data-block-background]');
    background.addEventListener('change',()=>{
      settings.get(example).background=background.value;
      if(!frame)setBlockBackground(canvas.querySelector('[data-cb-ui-block]'),background.value);
      updateLink();
    });
    const target=example.querySelector('[data-appearance-target]');
    if(!target)return;
    const color=example.querySelector('[data-appearance-color]'),style=example.querySelector('[data-appearance-style]'),fill=example.querySelector('[data-appearance-fill]');
    const mobile=example.querySelector('[data-mobile-text]');
    const visibility=example.querySelector('[data-visibility]');
    const sync=()=>{
      const state=settings.get(example).appearance[target.value]||{};
      color.value=state.color||'default';style.value=state.style||'default';fill.value=state.fill||'default';
      const data=target.selectedOptions[0].dataset;
      mobile.parentElement.hidden=data.mobile!=='true';
      mobile.value=state.mobileText||'';
      example.querySelector('[data-appearance-fill-label]').hidden=data.button!=='true'&&data.class!=='cb-ui-steps__item';
      example.querySelector('[data-visibility-label]').hidden=data.optional!=='true';
      visibility.value=(state.hidden??(data.hidden==='true'))?'hide':'show';
    };
    target.addEventListener('change',sync);
    mobile.addEventListener('input',()=>{
      const option=target.selectedOptions[0],index=Number(target.value.split(':')[1]);
      const state=settings.get(example).appearance[target.value]??={};
      state.mobileText=mobile.value;
      setMobileText(canvas.querySelectorAll('.'+option.dataset.class)[index],mobile.value);
      updateLink();
    });
    [color,style,fill,visibility].forEach(select=>select.addEventListener('change',()=>{
      const value={...settings.get(example).appearance[target.value],color:color.value,style:style.value,fill:fill.value};
      settings.get(example).appearance[target.value]=value;
      if(frame){updateLink();return;}
      const option=target.selectedOptions[0],index=Number(target.value.split(':')[1]);
      const element=example.querySelector('.uikit-example__canvas').querySelectorAll('.'+option.dataset.class)[index];
      if(option.dataset.optional==='true')element.hidden=value.hidden=visibility.value==='hide';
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
