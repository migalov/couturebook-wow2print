// This code runs only in local previews. Exported CMS areas keep their original code.
document.addEventListener('submit',event => event.preventDefault(),true);
document.addEventListener('click',event => {
  const calculator = event.target.closest('.btn-create-layout,.product-add-cart,#create-order-button,.btn-add-cart');
  if (calculator) { event.preventDefault(); event.stopImmediatePropagation(); }
},true);
document.querySelectorAll('input[name="YUPE_TOKEN"]').forEach(input => input.remove());
document.querySelectorAll('.cookie-container,.b24-widget-button-wrapper').forEach(element => element.remove());
document.documentElement.toggleAttribute('data-cbh-home',Boolean(document.getElementById('cb-hero-main')));
