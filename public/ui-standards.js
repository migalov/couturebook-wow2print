// Values from the site's generated Typographic System, shared by every snippet.
export const headingScale=[{min:0,size:26},{min:768,size:28},{min:1025,size:32},{min:1440,size:36}];
export function typographyCss(root){
  const scope=`.${root}.${root}.${root}`;
  const heading=`${scope} :is(h1,h2)`;
  const kicker=`${scope} [data-cb-ui-kicker]`;
  return `/* cb-ui-typography-standard */
@layer cb-ui-typography {
${heading}{font-size:26px!important;font-weight:300!important;line-height:1.25!important}
${scope} h1{line-height:1.2!important}
${heading}:not([class*="--type-"]){font-family:var(--cb-ui-font-display,Font2Light,"TT Livret Display",Georgia,serif)!important}
${scope} :is(.ny-community-card,.cb-community__card) h2{font-family:FontLight,Inter,Arial,sans-serif!important;font-weight:300!important;font-size:clamp(24px, 1.5vw, 30px)!important}
${kicker}{font-size:12px!important;line-height:1.5!important}
@media(min-width:768px){${heading}{font-size:28px!important}}
@media(min-width:1025px){${heading}{font-size:32px!important}${kicker}{font-size:14px!important}}
@media(min-width:1440px){${heading}{font-size:36px!important}}
}
`;
}
export function markTypography(root){
  // DOM helper used by editors; content migrations use the same marker in Cheerio.
  root.querySelectorAll('[class*="__kicker"],[class*="-kicker"],[class*="eyebrow"],.over,.overline').forEach(e=>e.setAttribute('data-cb-ui-kicker',''));
}
export const stepsCss=`/* cb-ui-steps-standard */
.cb-ui-steps.cb-ui-steps.cb-ui-steps{padding:56px 24px;color:var(--cb-ui-ink,var(--color-black,#231f20))}
.cb-ui-steps .cb-ui-steps__heading{max-width:900px;margin:0 auto 40px;text-align:center}
.cb-ui-steps .cb-ui-steps__kicker{margin:0 0 24px;color:var(--cb-ui-bronze-dark,#98825f);font:400 12px/1.5 var(--cb-ui-font-body,FontRegular,Inter,Arial,sans-serif);letter-spacing:.18em;text-transform:uppercase}
.cb-ui-steps.cb-ui-steps.cb-ui-steps :is(.hm-inner,.w,.ny-section){width:100%;max-width:1320px;margin-inline:auto;padding:0}
.cb-ui-steps.cb-ui-steps.cb-ui-steps :is(.hm-heading,.head,.cb-collection-heading){max-width:900px;margin:0 auto 40px;padding:0;text-align:center}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__list{display:grid;grid-template-columns:repeat(var(--cb-ui-step-columns,3),minmax(0,1fr));gap:32px;width:100%;max-width:1320px;margin:40px auto 0;padding:0;list-style:none;overflow:visible;counter-reset:none}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item{display:flex;flex-direction:column;align-items:flex-start;min-width:0;width:auto;margin:0;padding:0;list-style:none;text-align:left;background:transparent;border:0}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item::before{content:none!important;display:none!important}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__number{display:block;position:static;width:auto;height:auto;margin:0 0 20px;padding:0;border:0;border-radius:0;background:transparent;font:300 56px/1 Font2Light,"TT Livret Display",Georgia,serif!important;color:var(--cb-ui-bronze-dark,#98825f)}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item-title{margin:0 0 16px;font:300 22px/1.33 var(--cb-ui-font-display,Font2Light,"TT Livret Display",Georgia,serif)!important;color:var(--cb-ui-ink,var(--color-black,#231f20))}
.cb-ui-steps .cb-ui-steps__item-title :where(a,span):not([class*="cb-ui-text--"]){font:inherit!important;color:inherit!important}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item-text{margin:0 0 16px;font:400 16px/1.5 var(--cb-ui-font-body,FontRegular,Inter,Arial,sans-serif);color:var(--cb-ui-muted,#848381)}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item-link{margin-top:auto;color:var(--cb-ui-bronze-dark,#98825f)}
.cb-ui-steps.cb-ui-steps.cb-ui-steps .ny-carousel-pagination{display:none!important}
@media(max-width:1024px){.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__list{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:767px){.cb-ui-steps.cb-ui-steps.cb-ui-steps{padding:40px 16px}.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__list{grid-template-columns:minmax(0,1fr);gap:32px;margin-top:32px}.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__number{font-size:48px!important;margin-bottom:16px}}

.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__item-title[class*="--type-italic"],
.cb-ui-steps.cb-ui-steps.cb-ui-steps .cb-ui-steps__number[class*="--type-italic"]{font-style:italic!important}
/* Card templates only. Imported page sections retain their original layout. */
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps{
  padding:96px 24px;background:#fff;--step-paper:var(--cb-ui-light,#f2f2f3);
  --step-body:var(--cb-ui-font-body,FontRegular,Inter,Arial,sans-serif);
}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps--light{padding-block:74px;background:var(--cb-ui-light,#f2f2f3);--step-paper:#fff}
.cb-ui-steps--cards *{box-sizing:border-box}
.cb-ui-steps--cards [hidden],.cb-ui-steps--cards .cb-ui-steps__heading:not(:has(> :not([hidden]))){display:none!important}
.cb-ui-steps--cards .cb-ui-steps__heading{margin:0 auto 32px;display:grid;gap:32px}
.cb-ui-steps--cards .cb-ui-steps__title{margin:0;color:inherit;font:300 36px/1.25 Font2Light,"TT Livret Display",serif}
.cb-ui-steps--cards .cb-ui-steps__title em{font-family:"TT Livret Display",serif;font-style:italic}
.cb-ui-steps--cards .cb-ui-steps__kicker{display:flex;align-items:center;justify-content:center;gap:28px;margin:0;font:400 14px/1.5 var(--step-body)}
.cb-ui-steps--cards .cb-ui-steps__kicker::before,.cb-ui-steps--cards .cb-ui-steps__kicker::after{content:"";width:48px;height:1px;background:currentColor;opacity:.4}
.cb-ui-steps--cards:is(.cb-ui-bg--black,.cb-ui-bg--green,.cb-ui-bg--red,.cb-ui-bg--tartan) .cb-ui-steps__heading,
.cb-ui-steps--cards:is(.cb-ui-bg--black,.cb-ui-bg--green,.cb-ui-bg--red,.cb-ui-bg--tartan) .cb-ui-steps__kicker{color:#fff}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list{max-width:1620px;margin:0 auto;gap:24px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__item{background:var(--step-paper);padding:36px;overflow-wrap:anywhere}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__number{font-size:76px!important;margin-bottom:14px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__item-title{font:400 20px/1.5 var(--step-body)!important;margin:0}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__item-text{font:400 18px/26px var(--step-body);margin:0}
.cb-ui-steps--cards .cb-ui-steps__item-title:not([hidden]) + .cb-ui-steps__item-text{margin-top:38px!important}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list:where(:has(.cb-ui-steps__item-link:not([hidden]))) .cb-ui-steps__item{min-height:390px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list:where(:has(.cb-ui-steps__item-link:not([hidden]))) .cb-ui-steps__number{margin-bottom:28px;color:var(--cb-ui-bronze,#ab9371)}
.cb-ui-steps--cards .cb-ui-steps__list:where(:has(.cb-ui-steps__item-link:not([hidden]))) .cb-ui-steps__item-title:not([hidden]) + .cb-ui-steps__item-text{margin-top:8px!important}
.cb-ui-steps.cb-ui-steps--cards .cb-ui-steps__item-link{border-top:0;width:100%;padding-top:36px;font:500 16px/24px FontMedium,Inter,sans-serif;text-decoration:none}
.cb-ui-steps--cards .cb-ui-steps__item-link::before{display:block;content:"";height:1px;background:currentColor;width:60%;margin-bottom:20px}
.cb-ui-steps--cards .cb-ui-steps__item-link:hover{text-decoration:underline}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list .cb-ui-steps__item:is(.cb-ui-bg--black,.cb-ui-bg--red,.cb-ui-bg--green,.cb-ui-bg--tartan)>[class]{color:white}
@media(min-width:768px) and (max-width:1024px){
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list:has(> :last-child:nth-child(3)){grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
}
@media(max-width:1024px){
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps{padding:48px 16px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list{gap:16px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list .cb-ui-steps__item{min-height:0;padding:24px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__list .cb-ui-steps__item .cb-ui-steps__number{font-size:56px!important;margin-bottom:16px}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__item-title{font-size:18px!important}
.cb-ui-steps.cb-ui-steps--cards.cb-ui-steps .cb-ui-steps__item-text{font-size:16px;line-height:1.5}
.cb-ui-steps--cards .cb-ui-steps__item-title:not([hidden]) + .cb-ui-steps__item-text{margin-top:10px!important}
.cb-ui-steps.cb-ui-steps--cards .cb-ui-steps__item-link{padding-top:24px}
.cb-ui-steps--cards .cb-ui-steps__item-link::before{margin-bottom:14px}
.cb-ui-steps--cards .cb-ui-steps__heading{gap:16px;margin-bottom:24px}
}
`;
