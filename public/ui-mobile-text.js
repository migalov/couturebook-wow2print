// Keep inline emphasis, links and line breaks in the original text intact.
export const textSelector='h1,h2,h3,h4,h5,h6,p,a,button,figcaption,blockquote,small,span';
export const nestedContent='a,button,input,select,textarea,img,picture,svg,video,iframe,div,p,ul,ol,table,script,style';
export const mobileCss=`
[data-cb-ui-block] .cb-ui-copy--mobile{display:none!important;white-space:pre-line}
@media(max-width:767px){
  [data-cb-ui-block] .cb-ui-copy--main{display:none!important}
  [data-cb-ui-block] .cb-ui-copy--mobile{display:inline!important}
}
`;
export function mobileValue(text){
  return text.trim().replace(/ё/g,'е').replace(/Ё/g,'Е').replace(/[ \t]+/g,' ')
    .replace(/(^|[ («])(а|и|или|но|не|ни|по|в|во|к|ко|на|под|над|до|за|при|из|от|через|для|о|об|без|с|со|у|перед|про|что|если|чтобы|как) (?=\S)/giu,'$1$2\u00a0');
}
export function mobileTarget(element){
  if(!element?.closest('[data-cb-ui-block]'))return null;
  const target=element.closest('.cb-ui-copy--main,.cb-ui-copy--mobile')?.parentElement||element.closest(textSelector);
  if(!target||target.querySelector(nestedContent)||!target.textContent.trim())return null;
  return target;
}
export function setMobileText(target,text){
  const value=mobileValue(text);
  let main=target.querySelector(':scope > .cb-ui-copy--main');
  let mobile=target.querySelector(':scope > .cb-ui-copy--mobile');
  if(!value){
    mobile?.remove();
    if(main)main.replaceWith(...main.childNodes);
    return;
  }
  if(!main){
    main=target.ownerDocument.createElement('span');
    main.className='cb-ui-copy--main';
    main.append(...target.childNodes);
    mobile=target.ownerDocument.createElement('span');
    mobile.className='cb-ui-copy--mobile';
    target.append(main,mobile);
  }
  mobile.textContent=value;
}
