export function createSlideEditor(container,{show,changed,rebuild}){
  const panel=document.createElement('div');
  panel.className='admin-slides';panel.hidden=true;
  panel.innerHTML=`<label class="admin-label">Слайд<select id="slide-index"></select></label>
    <div class="admin-slide-actions"><button type="button" data-move="-1">Раньше</button><button type="button" data-move="1">Позже</button>
    <button type="button" data-copy>Дублировать</button><button type="button" data-remove>Удалить</button></div>
    <div class="admin-slide-fields"></div>`;
  container.prepend(panel);
  const select=panel.querySelector('select'),fields=panel.querySelector('.admin-slide-fields');
  let root,index=0,slides=[];
  function field(label,node,attr){
    if(!node)return;
    const wrap=document.createElement('label'),input=document.createElement('input');
    wrap.className='admin-label';wrap.textContent=label;
    input.value=node.getAttribute(attr)||'';
    input.dataset.slideField=attr;
    input.addEventListener('change',()=>{
      const value=input.value.trim();
      if(attr!=='alt'&&(!value||!URL.canParse(value,location.href)||!/^https?:$/.test(new URL(value,location.href).protocol))){
        input.value=node.getAttribute(attr)||'';return;
      }
      node.setAttribute(attr,value);changed();
    });
    wrap.append(input);fields.append(wrap);
  }
  function display(){
    const slide=slides[index];if(!slide)return;
    select.value=String(index);fields.replaceChildren();
    const img=slide.querySelector('picture img'),source=slide.querySelector('picture source');
    field('Изображение · ПК',img,img?.hasAttribute('data-home-hero-src')?'data-home-hero-src':'src');
    field('Изображение · телефон',source,source?.hasAttribute('data-home-hero-srcset')?'data-home-hero-srcset':'srcset');
    field('Описание изображения',img,'alt');
    slide.querySelectorAll('a[href]').forEach((a,i)=>field('Ссылка '+(i+1),a,'href'));
    panel.querySelector('[data-move="-1"]').disabled=!index;
    panel.querySelector('[data-move="1"]').disabled=index===slides.length-1;
    panel.querySelector('[data-remove]').disabled=slides.length===1;
    show(root,index);
  }
  select.onchange=()=>{index=Number(select.value);rebuild(false);};
  panel.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const slide=slides[index];
    if(button.hasAttribute('data-copy')){
      const copy=slide.cloneNode(true);
      copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
      slide.after(copy);index++;
    }else if(button.hasAttribute('data-remove')){
      if(slides.length<2||!confirm('Удалить выбранный слайд из черновика?'))return;
      slide.remove();index=Math.min(index,slides.length-2);
    }else{
      const move=Number(button.dataset.move),other=slides[index+move];
      if(!other)return;
      if(move<0)other.before(slide);else other.after(slide);
      index+=move;
    }
    const list=root.querySelectorAll('.home-hero__slide');
    list.forEach((s,i)=>{
      s.setAttribute('aria-label',(i+1)+' из '+list.length);
      s.classList.toggle('is-current',i===0);s.toggleAttribute('inert',!!i);
      s.setAttribute('aria-hidden',String(!!i));
    });
    root.querySelector('.home-hero__progress').style.setProperty('--home-hero-count',list.length);
    rebuild(true);
  };
  return {
    select(block,node){
      const next=block?.matches('.cb-slider')?block:null;
      if(!next){panel.hidden=true;root=null;return block;}
      if(!root||root!==next&&root.ownerDocument===next.ownerDocument)index=0;
      root=next;panel.hidden=false;
      slides=[...root.querySelectorAll('.home-hero__slide')];
      const position=slides.indexOf(node?.closest('.home-hero__slide'));
      index=position>=0?position:Math.min(index,slides.length-1);
      select.replaceChildren(...slides.map((slide,i)=>new Option((i+1)+' · '+slide.querySelector('h1,h2')?.textContent.trim().replace(/\s+/g,' ').slice(0,55),i)));
      display();
      return slides[index]||block;
    },
    ready(){if(root&&!panel.hidden)show(root,index);}
  };
}
