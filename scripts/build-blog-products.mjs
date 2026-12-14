import fs from 'node:fs/promises';import {load} from 'cheerio';import {read,json,saveResource,exportCode} from '../lib/project.mjs';
const cmsId=process.argv[2] || '504';
const sources={
 '504':['fb88046d2a3d7883a11dafe8a3b9a5dd','new-year-update'],
 '473':['5ca50d2192c30ffc15e2335b8bf45649','embossing-update']
};
const [hash,folder]=sources[cmsId]||[];
const widget=(await json('data/widgets.json')).find(w=>hash && w.hash===hash && w.cmsId===cmsId);
if(!widget)throw Error('Missing CMS widget '+cmsId);
const s=load(await read('imports/blog/'+folder+'/source.html')),wrapper=s('.content-html-source>.container-widget').has('.widget-products-'+cmsId);
if(wrapper.length!==1)throw Error('Expected one product widget '+cmsId);
const selector='.widget-products-'+cmsId;
const native=await read('public/cb-native-catalog.css');
let css=native.slice(native.indexOf('/* Both grids'),native.indexOf('@media(max-width:700px)')).replaceAll('.cb-native-catalog',selector);
css+=`
${selector}{padding:0!important;margin:0!important;--catalog-ink:#231f20}
${selector} .widget-products__items{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;gap:40px 24px!important;padding:0!important;margin:0!important}
${selector} .category-block>div:first-child{display:flex;flex-direction:column;flex:1;min-width:0}
${selector} h3{margin:0!important;font-weight:300}
${selector} .cb-card-override>span{display:block;color:#98825f!important;font:400 11px/1.5 Inter,Arial,sans-serif!important;letter-spacing:.12em;text-transform:uppercase;margin:0 0 6px}
${selector} .cb-card-override>a{display:block;color:#231f20!important;font:300 26px/1.15 Font2Light,'TT Livret Display',Georgia,serif!important;text-decoration:none;word-break:normal;overflow-wrap:normal}
${selector} .cb-card-override>p{margin:6px 0 0!important;color:#848381!important;font:400 13px/1.45 Inter,Arial,sans-serif!important}
${selector} .category-block .category-title{word-break:normal;overflow-wrap:normal}
${selector} .category-block[data-cb-card-customized] .product-signature{display:none!important}
${selector} .card-image{border-radius:0!important}
${selector} .product-min-price-container{padding-top:24px!important}
${selector} a:focus-visible{outline:2px solid #98825f;outline-offset:4px}
@media(max-width:767px){${selector} .widget-products__items{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:32px 16px!important}${selector} .cb-card-override>a{font-size:20px!important}${selector} .cb-card-override>span{font-size:9px!important;letter-spacing:.08em}${selector} .cb-card-override>p{font-size:12px!important}}
@media(prefers-reduced-motion:reduce){${selector} .card-image img{transition:none}}
`;
const script=`(()=>{function boot(){document.querySelectorAll('${selector} .price').forEach(price=>{const text=[...price.childNodes].find(n=>n.nodeType===3&&/\\d/.test(n.data));if(!text)return;const value=Number(text.data.replace(/[^\\d.,]/g,'').replace(',','.'));if(Number.isFinite(value))text.data=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:0}).format(value)+' ';});}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();})();`;
const content='<div class="widget-container" data-hash="07df6e7af1f1f60ee5041f8ef141fc0f"></div>\n'+s.html(wrapper)+wrapper.nextAll('style,script').map((i,n)=>s.html(n)).get().join('\n')+'\n<style data-cb-product-widget-design>'+css+'</style>\n<script data-cb-product-widget-design>'+script+'</script>';
await saveResource('widgets',widget.id,'source',content);
await fs.mkdir('output/blog-install/widgets',{recursive:true});await fs.writeFile('output/blog-install/widgets/products-'+cmsId+'.html',await exportCode(content));
await fs.writeFile('output/blog-install/widgets/product-card-data.html',await exportCode(await read('widgets/local-product-card-data/source.html')));
console.log('Adapted widget '+cmsId+', retained CMS product HTML and shared metadata widget');
