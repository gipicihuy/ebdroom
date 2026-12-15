(function () {
	const PIN_OWNER_ID = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c';
	const PIN_LIMIT = 3;
	const fields = 'id,text,file_type,file_name,deleted,pinned_at,pinned_by,pin_slot';
	let pins = [];
	let activeId = null;
	let banner;
	let msgObserver;
	let requestVersion = 0;
	let changingPin = false;

	function syncBubbles() {
		const ids = new Set(pins.map(pin => 'message-' + pin.id));
		document.querySelectorAll('.message.pinned-message').forEach(el => {
			if (!ids.has(el.id)) el.classList.remove('pinned-message');
		});
		for (const id of ids) document.getElementById(id)?.classList.add('pinned-message');
	}

	function canPin() {
		return typeof currentUser !== 'undefined' && currentUser?.id === PIN_OWNER_ID;
	}

	function getSnippet(msg) {
		const text = (msg.text || '').trim();
		if (text) return text;
		if (msg.file_type === 'sticker/webp') return 'Sticker';
		return (typeof mediaLabel === 'function' && mediaLabel(msg.file_type, msg.file_name)) || 'Pesan';
	}

	function step(direction) {
		if (pins.length < 2) return;
		const current = pins.findIndex(pin => pin.id === activeId);
		activeId = pins[(current + direction + pins.length) % pins.length].id;
		render();
	}

	function ensureBanner() {
		if (banner) return banner;
		banner = document.createElement('div');
		banner.id = 'pinnedBanner';
		banner.className = 'pinned-banner';
		banner.hidden = true;
		banner.innerHTML = `
			<button type="button" class="pinned-indicators" aria-label="Tampilkan sematan berikutnya"></button>
			<button type="button" class="pinned-jump">
				<i class="fas fa-thumbtack pinned-banner-ico" aria-hidden="true"></i>
				<span class="pinned-banner-text" id="pinnedBannerText"></span>
			</button>`;
		const jump = banner.querySelector('.pinned-jump');
		const indicators = banner.querySelector('.pinned-indicators');
		let gesture = null;
		let lastSwipe = -Infinity;

		indicators.addEventListener('click', () => step(1));
		jump.addEventListener('click', event => {
			if (event.detail && performance.now() - lastSwipe < 350) return;
			if (activeId) window.jumpToMessage?.(activeId);
		});
		banner.addEventListener('keydown', event => {
			if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
			event.preventDefault();
			step(event.key === 'ArrowLeft' ? -1 : 1);
		});
		banner.addEventListener('pointerdown', event => {
			if (!event.isPrimary || event.pointerType === 'mouse') return;
			gesture = { id: event.pointerId, x: event.clientX, y: event.clientY };
		});
		banner.addEventListener('pointercancel', () => { gesture = null; });
		banner.addEventListener('pointerup', event => {
			if (gesture?.id !== event.pointerId) return;
			const dx = event.clientX - gesture.x;
			const dy = event.clientY - gesture.y;
			gesture = null;
			if (pins.length > 1 && Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy)) {
				lastSwipe = performance.now();
				step(dx < 0 ? 1 : -1);
			}
		});
		document.querySelector('.chat-container')?.appendChild(banner);
		return banner;
	}

	function render() {
		syncBubbles();
		const strip = ensureBanner();
		const index = Math.max(0, pins.findIndex(pin => pin.id === activeId));
		const pin = pins[index];
		activeId = pin?.id ?? null;
		strip.hidden = !pin;
		document.body.classList.toggle('has-pinned-banner', Boolean(pin));
		if (!pin) return;

		const indicators = strip.querySelector('.pinned-indicators');
		indicators.replaceChildren(...pins.map((_, slot) => {
			const bar = document.createElement('span');
			bar.setAttribute('aria-hidden', 'true');
			bar.classList.toggle('active', slot === index);
			return bar;
		}));
		indicators.disabled = pins.length === 1;
		indicators.setAttribute('aria-label', `Sematan ${index + 1} dari ${pins.length}. Tampilkan sematan berikutnya.`);
		const snippet = getSnippet(pin);
		strip.querySelector('#pinnedBannerText').textContent = snippet;
		strip.querySelector('.pinned-jump').setAttribute('aria-label', `Buka sematan ${index + 1} dari ${pins.length}: ${snippet}`);

		if (!msgObserver) {
			const messages = document.getElementById('messages');
			if (messages) {
				msgObserver = new MutationObserver(syncBubbles);
				msgObserver.observe(messages, { childList: true });
			}
		}
	}

	async function load() {
		if (typeof supabaseClient === 'undefined') return;
		const version = ++requestVersion;
		const { data, error } = await supabaseClient.from('messages')
			.select(fields.replace(',pin_slot', ''))
			.not('pinned_at', 'is', null)
			.eq('deleted', false)
			.order('pinned_at', { ascending: true })
			.order('id', { ascending: true })
			.limit(PIN_LIMIT);
		if (error) throw error;
		if (version !== requestVersion) return;
		pins = data || [];
		render();
	}

	function onMessageUpdated(msg) {
		if (msg?.pinned_at || pins.some(pin => pin.id === msg?.id)) load().catch(console.error);
	}

	async function togglePin(msg) {
		if (!canPin() || !msg?.id || msg.deleted || changingPin) return;
		changingPin = true;
		try {
			await load();
			const removing = isMessagePinned(msg);
			if (!removing && pins.length >= PIN_LIMIT) {
				alert('Sudah ada tiga sematan. Lepas salah satu sebelum menyematkan pesan ini.');
				return;
			}
			const change = removing
				? { pinned_at: null, pinned_by: null }
				: { pinned_at: new Date().toISOString(), pinned_by: currentUser.id };
			// Using the migrated column in the returned row makes an old database reject
			// the whole write before its previous trigger can replace the existing pin.
			const { error } = await supabaseClient.from('messages')
				.update(change).eq('id', msg.id).eq('deleted', false).select(fields).single();
			if (error) throw error;
			await load();
		} catch (error) {
			if (error.code === '23505' || error.code === 'P0001') {
				alert('Slot sematan sudah terisi. Cek daftar sematan dan coba lagi.');
			} else if (error.code === '42703' || error.code === 'PGRST204') {
				alert('Penyematan menunggu pembaruan database.');
			} else {
				alert('Gagal mengubah sematan: ' + error.message);
			}
		} finally {
			changingPin = false;
		}
	}

	function isMessagePinned(msg) {
		return Boolean(msg && pins.some(pin => pin.id === msg.id));
	}

	function reset() {
		requestVersion++;
		pins = [];
		activeId = null;
		render();
	}

	window.ebPinBanner = { PIN_OWNER_ID, canPin, load, onMessageUpdated, togglePin, isMessagePinned, reset };
})();
