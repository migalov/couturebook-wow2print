(() => {
  for (const form of document.querySelectorAll('[data-cb-community] [data-ny-form="newsletter"]')) {
    if (form.dataset.cbCommunityReady) continue;
    form.dataset.cbCommunityReady = 'true';
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (!form.reportValidity() || form.dataset.pending === 'true') return;
      const button = form.querySelector('button');
      const email = form.elements.email;
      const status = form.querySelector('[role="status"]');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      form.dataset.pending = 'true'; button.disabled = true; email.readOnly = true; form.setAttribute('aria-busy','true');
      status.textContent = 'Отправляем заявку на подписку…';
      try {
        const response = await fetch(form.action, {method:'POST',body:new FormData(form),signal:controller.signal});
        if (!response.ok) throw new Error('Request failed');
        status.textContent = 'Спасибо за подписку! Проверьте почту, чтобы подтвердить подписку.';
        form.reset();
      } catch {
        status.textContent = 'Не удалось отправить заявку. Попробуйте еще раз.';
      } finally {
        clearTimeout(timeout); button.disabled = false; email.readOnly = false; form.dataset.pending = 'false'; form.removeAttribute('aria-busy');
      }
    });
  }
})();
