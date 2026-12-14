// Authored templates from promo blocks.pdf. The library displays the three cards together.
export const catalogPromotions = [
  {id:'gift', title:'Подарочный сертификат', heading:'Нет времени,<br class="cb-ui-feature-grid__promo-break"> но&nbsp;нужен <em>подарок?</em>', text:'Вручите сертификат сейчас — книгу соберете, когда будет удобно', label:'Оформить сертификат', url:'https://couturebook.ru/sertificat'},
  {id:'new-year', title:'Подарки', heading:'К&nbsp;Новому <em>году</em>', text:'Соберите самые приятные события<br>в&nbsp;новогоднюю фотокнигу', label:'Подробнее', url:'https://couturebook.ru/happy-new-year'},
  {id:'service', title:'Услуга', heading:'Соберем книгу <em>за&nbsp;вас</em>', text:'Пришлите фото — специалист по&nbsp;сборке макета подготовит книгу. От&nbsp;1&nbsp;490&nbsp;₽.', label:'Подробнее', url:'https://couturebook.ru/fotokniga-za-vas'},
];

export function promotionMarkup(cards, variant){
  return `<aside class="cb-catalog-promotions cb-ui-feature-grid cb-ui-feature-grid--promotions" aria-label="Дополнительные возможности" data-cb-ui-block="feature-grid" data-cb-ui-variant="${variant}">${cards.map(card=>`
  <article class="cb-catalog-promo cb-catalog-promo--${card.id} cb-ui-feature-grid__promo cb-ui-feature-grid__promo--${card.id}" data-catalog-promo="${card.id}">
    <p class="cb-ui-feature-grid__kicker" data-cb-ui-kicker>${card.title}</p>
    <h3 class="cb-ui-feature-grid__title">${card.heading}</h3>
    <p class="cb-ui-feature-grid__description">${card.text}</p>
    <a class="cb-ui-feature-grid__button" href="${card.url}">${card.label}</a>
  </article>`).join('')}\n</aside>\n`;
}
