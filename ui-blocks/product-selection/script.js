(()=>{
  // This initializer is included only with a standalone UI-kit pattern. Full
  // imported pages retain their original scripts, data and integration contracts.
  for(const root of document.querySelectorAll('[data-cb-ui-block="product-selection"]')){
    if(root.dataset.cbPatternReady)continue;root.dataset.cbPatternReady='true';
    const tracks=root.querySelectorAll('.ny-carousel,.ny-story-track,.home-hero__viewport,.hm-collection-grid');
    for(const track of tracks){
      const owner=track.closest('section')||root;
      const dots=owner.querySelectorAll('.ny-carousel-pagination button');
      const cards=[...track.children];
      dots.forEach((button,index)=>button.addEventListener('click',()=>{
        const card=cards[index];if(card)track.scrollTo({left:card.offsetLeft-cards[0].offsetLeft,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
      }));
    }
    const tabs=[...root.querySelectorAll('[data-tab]')];
    const groups=[...root.querySelectorAll('[data-occasion-group]')];
    const panels=[...root.querySelectorAll('[data-selection-group]')];
    function choose(index,occasion=0){
      tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(index===i));tab.tabIndex=index===i?0:-1;});
      groups.forEach((group,i)=>{group.hidden=index!==i;group.querySelectorAll('[data-occasion-choice]').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.occasionChoice)===occasion)));});
      panels.forEach(panel=>panel.hidden=Number(panel.dataset.selectionGroup)!==index||Number(panel.dataset.selectionOccasion)!==occasion);
    }
    tabs.forEach((tab,index)=>{
      tab.addEventListener('click',()=>choose(index));
      tab.addEventListener('keydown',event=>{
        const keys={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1};
        if(keys[event.key]===undefined)return;event.preventDefault();choose(keys[event.key]);tabs[keys[event.key]].focus();
      });
    });
    groups.forEach((group,index)=>group.addEventListener('click',event=>{const button=event.target.closest('[data-occasion-choice]');if(button)choose(index,Number(button.dataset.occasionChoice));}));
    if(tabs.length&&panels.length)choose(0);
  }
})();
