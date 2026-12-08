(function () {
	const PIN_OWNER_ID = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c';
	let pinnedMsg = null;
	let bannerEl = null;
	let msgObserver = null;

	function syncBubble() {
		const targetId = pinnedMsg && !pinnedMsg.deleted && pinnedMsg.pinned_at ? 'message-' + pinnedMsg.id : '';
		document.querySelectorAll('.message.pinned-message').forEach((el) => {
			if (el.id !== targetId) el.classList.remove('pinned-message');
		});
		if (targetId) {
			const el = document.getElementById(targetId);
			if (el && !el.classList.contains('pinned-message')) el.classList.add('pinned-message');
		}
	}

	function ensureObserver() {
		if (msgObserver) return;
		const box = document.getElementById('messages');
		if (!box || typeof MutationObserver === 'undefined') return;
		msgObserver = new MutationObserver(() => {
			if (pinnedMsg && !pinnedMsg.deleted && pinnedMsg.pinned_at) syncBubble();
		});
		msgObserver.observe(box, { childList: true });
	}

	function canPin() {
		return typeof currentUser !== 'undefined' && currentUser && currentUser.id === PIN_OWNER_ID;
	}

	function sb() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function getSnippet(msg) {
		if (!msg) return '';
		const txt = (msg.text || '').trim();
		if (txt) return txt;
		if (msg.file_type === 'sticker/webp') return 'Sticker';
		if (typeof mediaLabel === 'function') return mediaLabel(msg.file_type, msg.file_name) || 'Pesan';
		return 'Pesan';
	}

	function ensureBanner() {
		if (bannerEl) return bannerEl;
		bannerEl = document.createElement('button');
		bannerEl.type = 'button';
		bannerEl.id = 'pinnedBanner';
		bannerEl.className = 'pinned-banner';
		bannerEl.hidden = true;
		bannerEl.innerHTML = '<i class="fas fa-thumbtack pinned-banner-ico" aria-hidden="true"></i><div class="pinned-banner-body"><span class="pinned-banner-label">Pesan tersemat</span><span class="pinned-banner-text" id="pinnedBannerText"></span></div>';
		bannerEl.addEventListener('click', () => {
			if (pinnedMsg && pinnedMsg.id && typeof window.jumpToMessage === 'function') {
				window.jumpToMessage(pinnedMsg.id);
			}
		});
		const container = document.querySelector('.chat-container');
		if (container) container.appendChild(bannerEl);
		return bannerEl;
	}

	function render() {
		ensureObserver();
		syncBubble();
		const el = ensureBanner();
		if (!pinnedMsg || pinnedMsg.deleted || !pinnedMsg.pinned_at) {
			el.hidden = true;
			document.body.classList.remove('has-pinned-banner');
			return;
		}
		const textEl = el.querySelector('#pinnedBannerText');
		const snippet = getSnippet(pinnedMsg);
		textEl.textContent = snippet;
		el.hidden = false;
		document.body.classList.add('has-pinned-banner');
	}

	async function load() {
		const client = sb();
		if (!client) return;
		const { data, error } = await client
			.from('messages')
			.select('*')
			.not('pinned_at', 'is', null)
			.eq('deleted', false)
			.order('pinned_at', { ascending: false })
			.limit(1);
		if (!error && Array.isArray(data) && data.length) {
			pinnedMsg = data[0];
		} else {
			pinnedMsg = null;
		}
		render();
	}

	function onMessageUpdated(msg) {
		if (!msg || !msg.id) return;
		if (msg.pinned_at && !msg.deleted) {
			pinnedMsg = msg;
			render();
		} else if (pinnedMsg && pinnedMsg.id === msg.id) {
			pinnedMsg = null;
			render();
		}
	}

	async function togglePin(msg) {
		if (!canPin() || !msg || !msg.id || msg.deleted) return;
		const client = sb();
		if (!client) return;
		const isPinned = Boolean(msg.pinned_at) || (pinnedMsg && pinnedMsg.id === msg.id);
		if (isPinned) {
			const { error } = await client.from('messages').update({ pinned_at: null, pinned_by: null }).eq('id', msg.id);
			if (error) {
				alert('Gagal melepas sematan: ' + error.message);
				return;
			}
			msg.pinned_at = null;
			msg.pinned_by = null;
			if (pinnedMsg && pinnedMsg.id === msg.id) pinnedMsg = null;
			render();
		} else {
			await client.from('messages').update({ pinned_at: null, pinned_by: null }).not('pinned_at', 'is', null).neq('id', msg.id);
			const now = new Date().toISOString();
			const { error } = await client.from('messages').update({ pinned_at: now, pinned_by: currentUser.id }).eq('id', msg.id);
			if (error) {
				alert('Gagal menyematkan pesan: ' + error.message);
				return;
			}
			msg.pinned_at = now;
			msg.pinned_by = currentUser.id;
			pinnedMsg = msg;
			render();
		}
	}

	function isMessagePinned(msg) {
		if (!msg) return false;
		return Boolean(msg.pinned_at) || Boolean(pinnedMsg && pinnedMsg.id === msg.id);
	}

	function reset() {
		pinnedMsg = null;
		render();
	}

	window.ebPinBanner = {
		PIN_OWNER_ID,
		canPin,
		load,
		onMessageUpdated,
		togglePin,
		isMessagePinned,
		reset,
	};
})();
