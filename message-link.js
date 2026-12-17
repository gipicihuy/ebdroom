(function () {
	const PREFIX = '/m/';
	const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
	const ROUTE = /^\/m\/([A-Za-z0-9_-]{21}[AQgw])\/?$/;
	const RETURN_KEY = 'ebroom:message-after-login';

	function pathFor(id) {
		if (typeof id !== 'string' || !UUID.test(id)) return '';
		const bytes = id.replace(/-/g, '').match(/.{2}/g)
			.map(byte => String.fromCharCode(Number.parseInt(byte, 16))).join('');
		return PREFIX + btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	}

	function idFromPath(path) {
		const token = ROUTE.exec(path)?.[1];
		if (!token) return '';
		const hex = Array.from(atob(token.replace(/-/g, '+').replace(/_/g, '/') + '=='),
			byte => byte.charCodeAt(0).toString(16).padStart(2, '0')).join('');
		return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16),
			hex.slice(16, 20), hex.slice(20)].join('-');
	}

	function copy(id) {
		const path = pathFor(id);
		if (!path) return;
		const url = new URL(path, window.location.origin);
		url.searchParams.set('v', '2');
		void copyToClipboard(url.href, 'Link pesan disalin');
	}

	async function copyWithPreview(id) {
		const path = pathFor(id);
		if (!path || !window.confirm('Nama tampilan dan cuplikan pesan ini akan terlihat oleh siapa pun yang mendapat link. Salin link dengan preview?')) return;
		try {
			const { data: token, error } = await supabaseClient.rpc('create_message_preview', { message_id: id });
			if (error || !UUID.test(token || '')) throw new Error('Preview unavailable');
			const url = new URL(path, window.location.origin);
			url.searchParams.set('preview', token);
			await copyToClipboard(url.href, 'Link dengan preview disalin');
		} catch {
			showChatToast('Preview pesan belum bisa dibuat. Coba lagi.');
		}
	}

	function oauthRedirectUrl() {
		const { origin, pathname } = window.location;
		if (!idFromPath(pathname)) return origin + pathname;
		try {
			sessionStorage.setItem(RETURN_KEY, JSON.stringify({ path: pathname, createdAt: Date.now() }));
			return origin + '/';
		} catch {
			return origin + pathname;
		}
	}

	function restoreLoginPath() {
		let stored;
		try {
			stored = JSON.parse(sessionStorage.getItem(RETURN_KEY));
			sessionStorage.removeItem(RETURN_KEY);
		} catch {
			return;
		}
		if (window.location.pathname !== '/' || !stored ||
			!Number.isFinite(stored.createdAt) ||
			Date.now() - stored.createdAt > 30 * 60 * 1000 || !idFromPath(stored.path)) return;
		window.history.replaceState(window.history.state, '', stored.path);
	}

	function openFromLocation() {
		restoreLoginPath();
		const path = window.location.pathname;
		if (!path.startsWith(PREFIX)) return false;
		const id = idFromPath(path);
		if (id) void window.jumpToMessage(id, { requireAvailable: true });
		else showChatToast('Link pesan tidak valid');
		return true;
	}

	window.ebMessageLink = { copy, copyWithPreview, oauthRedirectUrl, openFromLocation };
})();
