// The saved HTML is also the portable source of the editor fields.
export const faqStyle = `<style data-cb-widget-css>
.cb-faq {width:min(790px,calc(100% - 40px));margin:48px auto;color:#231f20;overflow-wrap:anywhere;font:400 14px/1.55 FontRegular,Inter,Arial,sans-serif}
.cb-faq:not(:has(details)),.cb-idea-faq > div:not(:has(details,.widget-container)){display:none}
.cb-idea-faq {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:clamp(32px,3vw,60px);width:100%;margin:clamp(48px,4vw,80px) auto}
.cb-status .cb-idea-faq,
.cb-status .cb-idea-faq + .cb-ui-seo {
  box-sizing:border-box;
  width:100%;
  max-width:var(--cb-collection-container);
  margin-inline:auto;
  padding-inline:var(--cb-collection-gutter);
}
.cb-idea-faq .container-widget {max-width:none;padding:0}
.cb-idea-faq .cb-faq {width:100%;margin:0 auto}
.cb-faq header {text-align:center;margin:0 0 32px}
.cb-faq header p {display:flex;align-items:center;justify-content:center;gap:clamp(12px,1.25vw,24px);margin:0 0 12px;color:#846e4b;text-transform:uppercase;letter-spacing:.18em;font:inherit;font-size:13px}
.cb-faq header p::before,.cb-faq header p::after {content:"";width:clamp(20px,2.5vw,48px);height:1px;background:currentColor}
.cb-faq header h2 {margin:0;color:inherit;font:300 clamp(32px,2.7vw,52px)/1.1 Font2Light,"TT Livret Display",serif}
.cb-faq details {border-top:1px solid #878582}
.cb-faq details:last-child {border-bottom:1px solid #878582}
.cb-faq summary {display:flex;justify-content:space-between;gap:16px;padding:20px 0;cursor:pointer;list-style:none;font:inherit;font-size:clamp(15px,calc(1.1vw - 2px),18px)}
.cb-faq summary::-webkit-details-marker {display:none}
.cb-faq summary::after {content:"+";flex:none;width:32px;text-align:center;color:#846e4b;font:300 24px/1.2 FontLight,Inter,sans-serif}
.cb-faq details[open] summary::after {content:"−"}
.cb-faq summary:focus-visible {outline:2px solid #98825f;outline-offset:3px}
.cb-faq details > div {padding-bottom:22px}
.cb-faq details :is(p,ul,li,a) {margin:0;color:inherit;font:inherit}
.cb-faq details strong,.cb-faq details b {font-weight:700}
.cb-faq details a {text-decoration:underline}
.cb-faq details ul {list-style:disc;padding-left:22px}
.cb-faq details div > * + * {margin-top:10px}
@media(max-width:767px){.cb-idea-faq {grid-template-columns:100%}.cb-faq header {margin-bottom:20px}}
</style>`;

export function faqText(value){
  return value.replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \t\r\n]+/g,' ')
    .replace(/(?<![\p{L}-])(и|а|но|или|либо|что|как|чтобы|если|когда|в|во|к|ко|с|со|у|на|для|по|от|до|без|из|не|ни|под|за|о|об|при|через|над|перед|про|после|между|из-за|ли) (?=\S|$)/giu,'$1\u00a0');
}
function escapeHtml(text){
  return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
export function faqMarkup(kicker,title,items){
  const plain=value=>escapeHtml(faqText(value.trim()));
  return '<section class="cb-faq">\n<header>'+
    (kicker.trim()?'<p>'+plain(kicker)+'</p>':'')+'<h2>'+plain(title)+'</h2></header>\n'+
    items.map(({question,answer})=>'<details><summary>'+plain(question)+'</summary><div>'+answer+'</div></details>').join('\n')+
    '\n</section>';
}

function linkAddress(value){
  if(!/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)[^\s\\]+$/i.test(value)) throw Error('Укажите ссылку с https://, /, #, mailto: или tel:');
  return escapeHtml(value);
}

function answerHtml(value){
  const template=document.createElement('template');
  template.innerHTML=value;
  function serialize(node){
    if(node.nodeType===3)return escapeHtml(faqText(node.data));
    const tag=node.localName;
    if(tag==='br')return '<br>';
    if(!['p','ul','ol','li','a','strong','b','em','i'].includes(tag))throw Error('Недопустимый тег в ответе. Используйте абзацы, списки, ссылки и выделение текста.');
    const attrs=tag==='a'?' href="'+linkAddress(node.getAttribute('href')||'')+'"':'';
    return '<'+tag+attrs+'>'+Array.from(node.childNodes,serialize).join('')+'</'+tag+'>';
  }
  if(!template.content.textContent.trim())throw Error('Введите текст ответа.');
  return Array.from(template.content.childNodes,serialize).join('');
}

export function editFaq(source,apply){
  const doc=new DOMParser().parseFromString(source,'text/html');
  const faq=doc.querySelector('.cb-faq');
  if(!faq)throw Error('Не найдена секция FAQ.');
  const dialog=document.createElement('dialog');
  dialog.className='faq-editor';
  dialog.innerHTML=`<form>
    <h2>Вопросы и ответы</h2>
    <label>Надзаголовок<input name="kicker"></label>
    <label>Заголовок<input name="heading" required></label>
    <div class="faq-items"></div>
    <footer><button type="button" class="admin-button admin-button--light" data-add>+ Вопрос</button>
    <button type="button" class="admin-button admin-button--light" data-cancel>Отмена</button>
    <button class="admin-button">Применить</button></footer>
  </form>`;
  const form=dialog.querySelector('form'),list=form.querySelector('.faq-items');
  form.elements.kicker.value=faq.querySelector('header p')?.textContent||'';
  form.elements.heading.value=faq.querySelector('h2').textContent;
  function add(question='',answer=''){
    const row=document.createElement('fieldset');
    row.innerHTML=`<label>Вопрос<input required></label>
      <div class="faq-tools">
        <button type="button" title="Жирный" data-bold><strong>Жирный</strong></button>
        <button type="button" data-link>Ссылка</button>
        <button type="button" data-space>Неразрывный пробел</button>
        <button type="button" aria-label="Переместить вверх" data-up>↑</button>
        <button type="button" aria-label="Переместить вниз" data-down>↓</button>
        <button type="button" data-remove>Удалить</button>
      </div>
      <label>Ответ (HTML)<textarea required rows="4"></textarea></label>`;
    const q=row.querySelector('input'),a=row.querySelector('textarea');
    q.value=question;a.value=answer;
    row.oninput=e=>e.target.setCustomValidity('');
    row.querySelector('[data-remove]').onclick=()=>row.remove();
    row.querySelector('[data-up]').onclick=()=>row.previousElementSibling?.before(row);
    row.querySelector('[data-down]').onclick=()=>row.nextElementSibling?.after(row);
    row.querySelector('.faq-tools').addEventListener('click',e=>{
      const button=e.target.closest('button');
      if(!button?.matches('[data-bold],[data-link],[data-space]'))return;
      const start=a.selectionStart,end=a.selectionEnd,text=a.value.slice(start,end);
      let html='&nbsp;';
      if(button.hasAttribute('data-bold'))html='<strong>'+(text||'текст')+'</strong>';
      if(button.hasAttribute('data-link')){
        const href=prompt('Адрес ссылки','https://');
        if(!href)return;
        try{html='<a href="'+linkAddress(href.trim())+'">'+(text||escapeHtml(href))+'</a>';}
        catch(error){alert(error.message);return;}
      }
      a.setRangeText(html,start,end,'end');a.setCustomValidity('');a.focus();
    });
    list.append(row);
    return q;
  }
  faq.querySelectorAll('details').forEach(item=>add(item.querySelector('summary').textContent,item.querySelector('div').innerHTML));
  if(!list.children.length)add();
  form.querySelector('[data-add]').onclick=()=>add().focus();
  form.querySelector('[data-cancel]').onclick=()=>dialog.close();
  form.onsubmit=e=>{
    e.preventDefault();
    const items=[];
    const heading=form.elements.heading;
    if(!heading.value.trim()){heading.value='';heading.reportValidity();return;}
    for(const row of list.children){
      const q=row.querySelector('input'),a=row.querySelector('textarea');
      if(!q.value.trim()){q.value='';q.reportValidity();return;}
      try{items.push({question:q.value,answer:answerHtml(a.value)});}
      catch(error){a.setCustomValidity(error.message);a.reportValidity();return;}
    }
    dialog.close();
    apply(faqMarkup(form.elements.kicker.value,heading.value,items));
  };
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);dialog.showModal();
}
