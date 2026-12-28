(() => {
	function initForm(form) {
		if (form.dataset.clubReady) return;
		const fields = form.querySelector('fieldset');
		const button = fields.querySelector('button');
		const status = form.querySelector('[role=status]');
		const { fisrtName, lastName, email, phone, website, ambassador } = form.elements;

		function formatPhone() {
			const raw = phone.value;
			const clean = raw.replace(/[^\d+]/g, '');
			// Международные номера с другим кодом страны вводятся без российской маски.
			if (clean.startsWith('+') && !clean.startsWith('+7')) {
				if (raw !== clean) phone.value = clean;
				return;
			}
			const digits = raw.replace(/\D/g, '');
			const prefix = clean.startsWith('+7') || (/^[78]/.test(digits) && digits.length !== 10);
			const local = digits.slice(prefix ? 1 : 0);
			if (local.length > 10 || clean.includes('+', 1)) return;
			const before = raw.slice(0, phone.selectionStart).replace(/\D/g, '').length;
			let value = digits ? '+7' : '';
			if (local) value += ' (' + local.slice(0, 3);
			if (local.length >= 3) value += ')';
			if (local.length > 3) value += ' ' + local.slice(3, 6);
			if (local.length > 6) value += '-' + local.slice(6, 8);
			if (local.length > 8) value += '-' + local.slice(8);
			if (value === raw) return;
			const atEnd = phone.selectionStart === raw.length;
			phone.value = value;
			if (!atEnd) {
				const count = Math.max(1, before + (prefix ? 0 : 1));
				const pos = [...value.matchAll(/\d/g)][count - 1]?.index;
				if (pos != null) phone.setSelectionRange(pos + 1, pos + 1);
			}
		}

		phone.addEventListener('beforeinput', event => {
			if (!phone.value.startsWith('+7') || phone.selectionStart !== phone.selectionEnd) return;
			const pos = phone.selectionStart;
			// При удалении рядом с разделителем захватываем и соседнюю цифру.
			if (event.inputType === 'deleteContentBackward') {
				const start = phone.value.slice(0, pos).search(/\d\D*$/);
				if (start >= 0) phone.setSelectionRange(start === 1 ? 0 : start, pos);
			} else if (event.inputType === 'deleteContentForward') {
				const offset = phone.value.slice(pos).search(/\d/);
				if (offset >= 0) phone.setSelectionRange(pos, pos + offset + 1);
			} else if (event.inputType === 'insertText' && phone.value.length === 18) {
				event.preventDefault();
			}
		});
		phone.addEventListener('input', formatPhone);
		formatPhone();

		function validPhone(value) {
			if (!/^\+?(?:\d+[ -]?)?(?:\(\d{1,5}\)[ -]?)?\d+(?:[ -]\d+)*$/.test(value)) return false;
			const digits = value.replace(/\D/g, '');
			if (value.startsWith('+7')) return digits.length === 11;
			if (value.startsWith('+')) return /^[1-9]\d{7,14}$/.test(digits);
			return /^(?:[78])?[1-9]\d{9}$/.test(digits);
		}

		function websiteUrl(value) {
			if (!value || /[\s\\]/.test(value) || /^(?:\/|https?:(?!\/\/[^/]))/i.test(value)) return '';
			const address = /^https?:\/\//i.test(value) ? value : 'https://' + value;
			try {
				const url = new URL(address);
				if (url.username || url.password || !/^[a-z]{2,63}$|^xn--[a-z0-9-]+$/i.test(url.hostname.split('.').pop())) return '';
				const labels = url.hostname.split('.');
				if (labels.length < 2 || labels.some(part => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(part))) return '';
				return address;
			} catch {
				return '';
			}
		}

		const inputs = [...fields.querySelectorAll('input[required]')];
		const results = [...form.querySelectorAll('.club-result')];
		const hints = new Map(inputs.map(input => [input, input.parentElement.querySelector('small').textContent]));

		function message(input) {
			const value = input.value.trim();
			if (input.type === 'checkbox') return input.checked ? '' : 'Необходимо ваше подтверждение.';
			if (!value) return 'Заполните это поле.';
			if ((input === fisrtName || input === lastName) && !/^\p{L}[\p{L}\p{M}]*(?:[ '’‑-]\p{L}[\p{L}\p{M}]*)*$/u.test(value)) {
				return 'Здесь могут быть только буквы.';
			}
			if (input === email && (input.validity.typeMismatch || !/^[^@\s.]+(?:\.[^@\s.]+)*@(?:[^.@\s]+\.)+[a-z]{2,63}$/i.test(value))) {
				return 'Проверьте email. Укажите адрес, на который вы зарегистрированы на сайте.';
			}
			if (input === phone && !validPhone(value)) return 'Проверьте номер телефона.';
			if (input === website && !websiteUrl(value)) return 'Введите ссылку на сайт или профиль, например example.com/portfolio.';
			return '';
		}

		function validate(input) {
			const error = message(input);
			input.setCustomValidity(error);
			input.setAttribute('aria-invalid', String(Boolean(error)));
			input.parentElement.querySelector('small').textContent = error || hints.get(input);
			return !error;
		}

		function show(state) {
			fields.hidden = fields.disabled = Boolean(state);
			for (const panel of results) panel.hidden = panel.dataset.state !== state;
			const target = state ? results.find(panel => !panel.hidden) : button;
			target.focus({ preventScroll: true });
			target.scrollIntoView({ block: 'center', behavior: 'instant' });
		}

		form.noValidate = true;
		for (const input of inputs) {
			input.addEventListener('blur', () => validate(input));
			input.addEventListener('input', () => {
				status.textContent = '';
				if (input.hasAttribute('aria-invalid')) validate(input);
			});
		}
		form.querySelector('[data-state="failed"] button').addEventListener('click', () => show(''));
		form.addEventListener('submit', async event => {
			event.preventDefault();
			if (fields.disabled) return;
			const invalid = inputs.filter(input => !validate(input));
			if (invalid.length) {
				invalid[0].focus({ preventScroll: true });
				invalid[0].scrollIntoView({ block: 'center' });
				return;
			}
			if (form.getAttribute('action') === '#') {
				status.textContent = 'Предпросмотр. Заявка не отправлена.';
				return;
			}
			const payload = {
				fisrtName: fisrtName.value.trim(),
				lastName: lastName.value.trim(),
				email: email.value.trim(),
				phone: phone.value.trim(),
				website: websiteUrl(website.value.trim()),
				ambassador: ambassador.checked
			};
			show('pending');
			const controller = new AbortController();
			const timeout = setTimeout(() => controller.abort(), 20000);
			try {
				const response = await fetch(form.action, {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify(payload),
					signal: controller.signal,
					redirect: 'error'
				});
				if (!response.ok) throw Error();
				const body = (await response.text()).trim();
				const result = body && body !== 'OK' ? JSON.parse(body) : {};
				if (!result || result.error || result.error_code || result.errors?.length ||
					result.success === false || ['error', 'failed', 'fail'].includes(result.status)) throw Error();
				show('success');
			} catch {
				show('failed');
			} finally {
				clearTimeout(timeout);
			}
		});
		form.dataset.clubReady = 'true';
		button.disabled = false;
	}
	function init() {
		document.querySelectorAll('form.cb-club-form').forEach(initForm);
	}
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init, { once: true });
	} else {
		init();
	}
})();
