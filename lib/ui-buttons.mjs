const mediumFont = 'var(--cb-ui-font-medium, FontMedium, Inter, Arial, sans-serif)';
const ink = 'var(--cb-ui-ink, var(--color-black, #231f20))';
const bronze = 'var(--cb-ui-bronze, var(--color-brown, #ab9371))';

// Use the same large button rules in standalone and embedded exports.
export function largeButtonCss(root){
  return `.${root} .cb-ui-buttons__button{display:inline-flex;align-items:center;justify-content:center;min-height:56px;padding:18px 30px;border:1px solid transparent;border-radius:0;text-decoration:none!important;text-align:center;cursor:pointer;font:500 12.5px/1.4 ${mediumFont}!important;letter-spacing:.06em;text-transform:uppercase;transition:opacity .2s,background .2s}.${root} .cb-ui-buttons__button--bronze{color:#fff!important;background:${bronze};border-color:${bronze}}.${root} .cb-ui-buttons__button--dark{color:#fff!important;background:${ink};border-color:${ink}}.${root} .cb-ui-buttons__button--outline{color:${ink}!important;background:transparent;border-color:${ink}}.${root} .cb-ui-buttons__button:hover{opacity:.82}.${root} .cb-ui-buttons__button:disabled{opacity:.45;cursor:default}@media(max-width:480px){.${root} .cb-ui-buttons__button{width:100%}}`;
}

export function embedLargeButtons($,id){
  if(id!=='hero'&&id!=='split')return;
  const darkPanel=$('.cb-ui-hero--bronze,.ny-hero-copy').length>0;
  $('.cb-ui-'+id+'__button').each((i,node)=>{
    const button=$(node);
    if(button.hasClass('cb-ui-buttons__button'))return;
    const variant=button.hasClass('line')?'outline':darkPanel&&(id==='hero'||i===0)?'dark':'bronze';
    button.removeClass('btn red line ny-button ny-button--green cb-certificate__button')
      .addClass('cb-ui-buttons__button cb-ui-buttons__button--'+variant);
  });
}

export function panelButtonCss(root){
  if(!['cb-ui-hero','cb-ui-split'].includes(root))return '';
  const layout=root==='cb-ui-split'?
    '.cb-ui-split .ny-head > .cb-ui-buttons__button{margin-top:clamp(30px,4vw,76px)}':'';
  return largeButtonCss(root)+layout+'\n';
}
