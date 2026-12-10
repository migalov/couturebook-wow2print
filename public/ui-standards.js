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
`;
