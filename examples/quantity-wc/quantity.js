(() => {
  const tag = 'cb-quantity-v1';
  if (!window.customElements || customElements.get(tag)) return;

  customElements.define(tag, class extends HTMLElement {
    connectedCallback() {
      this.addEventListener('click', this);
      this.addEventListener('change', this);
      // The parser may still be adding children to a second instance.
      this.observer ??= new MutationObserver(() => this.update());
      this.observer.observe(this, { childList: true });
      this.update();
    }

    disconnectedCallback() {
      this.observer.disconnect();
      this.removeEventListener('click', this);
      this.removeEventListener('change', this);
    }

    handleEvent(event) {
      if (event.type === 'change') {
        if (event.target.matches('.cb-ui-quantity__input')) this.update();
        return;
      }
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const input = this.querySelector('input');
      if (!input || input.disabled || input.readOnly) return;
      if (button.matches('.cb-ui-quantity__plus')) input.stepUp();
      else if (button.matches('.cb-ui-quantity__minus')) input.stepDown();
      else return;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    update() {
      const input = this.querySelector('input');
      const minus = this.querySelector('.cb-ui-quantity__minus');
      const plus = this.querySelector('.cb-ui-quantity__plus');
      if (!input || !minus || !plus) return;
      const min = Number(input.min), max = Number(input.max);
      const value = Number.isFinite(input.valueAsNumber) ? Math.round(input.valueAsNumber) : min;
      input.value = String(Math.max(min, Math.min(max, value)));
      minus.disabled = input.valueAsNumber <= min;
      plus.disabled = input.valueAsNumber >= max;
    }
  });
})();
