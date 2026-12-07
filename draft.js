(function () {
	const PREFIX = 'eb_draft_';
	const MAX_LEN = 4000;
	let uid = null;
	let timer = null;
	let input = null;

	function key() {
		return uid ? PREFIX + uid : null;
	}

	function save() {
		clearTimeout(timer);
		const k = key();
		if (!k || !input) return;
		try {
			const v = input.value || '';
			if (v.trim()) localStorage.setItem(k, v.slice(0, MAX_LEN));
			else localStorage.removeItem(k);
		} catch (e) {}
	}

	function clear() {
		clearTimeout(timer);
		const k = key();
		if (!k) return;
		try {
			localStorage.removeItem(k);
		} catch (e) {}
	}

	function resize() {
		input.style.height = 'auto';
		input.style.height = input.scrollHeight + 'px';
	}

	function restore() {
		const k = key();
		if (!k || !input || input.value) return;
		let v = '';
		try {
			v = localStorage.getItem(k) || '';
		} catch (e) {}
		if (!v) return;
		input.value = v;
		resize();
		if (window.ebMentionHighlight && window.ebMentionHighlight.sync) window.ebMentionHighlight.sync();
	}

	function init() {
		input = document.getElementById('messageInput');
		if (!input || typeof supabaseClient === 'undefined') return;
		input.addEventListener('input', () => {
			clearTimeout(timer);
			timer = setTimeout(save, 300);
		});
		window.addEventListener('pagehide', save);
		document.addEventListener('visibilitychange', () => {
			if (document.hidden) save();
		});
		supabaseClient.auth.onAuthStateChange((ev, session) => {
			const u = session && session.user ? session.user.id : null;
			if (u === uid) return;
			if (uid) save();
			uid = u;
			if (uid) restore();
		});
	}

	window.ebDraft = { clear, save };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
