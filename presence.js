(function () {
	const HEARTBEAT_MS = 60000;
	const TICK_MS = 30000;
	let channel = null;
	let userId = null;
	let online = new Set();
	let beatTimer = null;
	let tickTimer = null;
	let lastSeenSupported = true;
	let tracking = false;

	function sb() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function isOnline(id) {
		if (!id) return false;
		if (id === 'amba-bot') return true;
		if (userId && id === userId) return true;
		return online.has(id);
	}

	function onlineCount() {
		if (!userId && online.size === 0) return 0;
		if (online.size === 0) return 0;
		return userId && !online.has(userId) ? online.size + 1 : online.size;
	}

	function lastSeenOf(user) {
		if (!user) return 0;
		const t = user.lastSeen ? Date.parse(user.lastSeen) : 0;
		if (t) return t;
		const st = typeof userStats !== 'undefined' && userStats[user.id] ? userStats[user.id].last : 0;
		return st || 0;
	}

	function pad(n) {
		return String(n).padStart(2, '0');
	}

	function ago(ts) {
		if (!ts) return 'Terakhir dilihat lama';
		const d = new Date(ts);
		if (Number.isNaN(d.getTime())) return 'Terakhir dilihat lama';
		const now = new Date();
		const hm = pad(d.getHours()) + '.' + pad(d.getMinutes());
		if (d.toDateString() === now.toDateString()) {
			return 'Terakhir dilihat hari ini pukul ' + hm;
		}
		const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
		if (d.toDateString() === y.toDateString()) {
			return 'Terakhir dilihat kemarin pukul ' + hm;
		}
		const dateOpts = d.getFullYear() === now.getFullYear()
			? { day: 'numeric', month: 'short' }
			: { day: 'numeric', month: 'short', year: 'numeric' };
		return 'Terakhir dilihat ' + d.toLocaleDateString('id-ID', dateOpts) + ' pukul ' + hm;
	}

	function isTyping(id) {
		if (!id || !window.ebTyping || typeof window.ebTyping.getRoster !== 'function') return false;
		return window.ebTyping.getRoster().some((u) => u.user_id === id);
	}

	function statusText(user) {
		if (isTyping(user.id)) return 'sedang mengetik\u2026';
		return isOnline(user.id) ? 'Online' : ago(lastSeenOf(user));
	}

	function rowHtml(user) {
		const typing = isTyping(user.id);
		const on = isOnline(user.id) && !typing;
		return '<small class="users-row-seen' + (on ? ' online' : '') + (typing ? ' typing' : '') + '" data-seen-uid="' + user.id + '">' + statusText(user) + '</small>';
	}

	function dotHtml(user) {
		return isOnline(user.id) ? '<span class="presence-dot" aria-hidden="true"></span>' : '';
	}

	function detailHtml(user) {
		const typing = isTyping(user.id);
		const on = isOnline(user.id) && !typing;
		return '<div class="cover-seen' + (on ? ' online' : '') + (typing ? ' typing' : '') + '" data-seen-uid="' + user.id + '">' + (on ? '<span class="presence-dot inline"></span>' : '') + statusText(user) + '</div>';
	}

	// Segarkan semua label status yang sedang tampil (daftar member, sheet info room, profil)
	// tanpa merender ulang daftarnya, supaya posisi scroll tidak berubah.
	function paintSeen() {
		document.querySelectorAll('[data-seen-uid]').forEach((el) => {
			const id = el.dataset.seenUid;
			const user = (typeof usersCache !== 'undefined' && Array.isArray(usersCache) ? usersCache.find((u) => u.id === id) : null) || { id };
			const typing = isTyping(id);
			const on = isOnline(id) && !typing;
			el.classList.toggle('typing', typing);
			el.classList.toggle('online', on);
			const inline = el.classList.contains('cover-seen');
			const html = (inline && on ? '<span class="presence-dot inline"></span>' : '') + statusText(user);
			if (el.dataset.seenHtml !== html) {
				el.dataset.seenHtml = html;
				el.innerHTML = html;
			}
		});
	}

	function refreshUi() {
		paintSeen();
		const panel = document.getElementById('usersPanel');
		if (!panel || !panel.classList.contains('open')) return;
		const listView = document.getElementById('usersListView');
		if (listView && !listView.hidden && typeof drawUserList === 'function') {
			const list = document.getElementById('usersList');
			const top = list ? list.scrollTop : 0;
			drawUserList();
			if (list) list.scrollTop = top;
		}
		panel.querySelectorAll('.cover-seen[data-seen-uid]').forEach((el) => {
			const user = typeof usersCache !== 'undefined' ? usersCache.find((u) => u.id === el.dataset.seenUid) : null;
			if (!user) return;
			const on = isOnline(user.id);
			el.classList.toggle('online', on);
			el.innerHTML = (on ? '<span class="presence-dot inline"></span>' : '') + statusText(user);
		});
	}

	function syncOnline() {
		if (!channel) return;
		const state = channel.presenceState();
		const next = new Set(Object.keys(state));
		const changed = next.size !== online.size || Array.from(next).some((id) => !online.has(id));
		online = next;
		if (changed) {
			refreshUi();
			window.dispatchEvent(new CustomEvent('ebpresence'));
		}
	}

	async function writeLastSeen() {
		const c = sb();
		if (!c || !userId || !lastSeenSupported) return;
		const now = new Date().toISOString();
		try {
			const { error } = await c.from('profiles').update({ last_seen: now }).eq('id', userId);
			if (error) {
				if (error.code === '42703' || error.code === 'PGRST204' || /last_seen/.test(error.message || '')) lastSeenSupported = false;
				return;
			}
			if (typeof usersCache !== 'undefined') {
				const me = usersCache.find((u) => u.id === userId);
				if (me) me.lastSeen = now;
			}
		} catch (e) {}
	}

	function track() {
		if (!channel || tracking) return;
		tracking = true;
		channel.track({ online_at: new Date().toISOString() }).catch(() => {
			tracking = false;
		});
	}

	function untrack() {
		if (!channel || !tracking) return;
		tracking = false;
		channel.untrack().catch(() => {});
	}

	function onVisibility() {
		if (!userId) return;
		if (document.hidden) {
			untrack();
			writeLastSeen();
		} else {
			track();
			writeLastSeen();
		}
	}

	function start(id) {
		const c = sb();
		if (!c || !id || userId === id) return;
		stop();
		userId = id;
		channel = c.channel('room_presence', { config: { presence: { key: id } } });
		channel
			.on('presence', { event: 'sync' }, syncOnline)
			.subscribe((status) => {
				if (status === 'SUBSCRIBED' && !document.hidden) track();
			});
		writeLastSeen();
		beatTimer = setInterval(() => {
			if (!document.hidden) writeLastSeen();
		}, HEARTBEAT_MS);
		tickTimer = setInterval(refreshUi, TICK_MS);
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('pagehide', writeLastSeen);
		window.dispatchEvent(new CustomEvent('ebpresence'));
	}

	function stop() {
		clearInterval(beatTimer);
		clearInterval(tickTimer);
		beatTimer = null;
		tickTimer = null;
		document.removeEventListener('visibilitychange', onVisibility);
		window.removeEventListener('pagehide', writeLastSeen);
		if (channel && sb()) sb().removeChannel(channel);
		channel = null;
		tracking = false;
		online = new Set();
		userId = null;
		window.dispatchEvent(new CustomEvent('ebpresence'));
	}

	function init() {
		const c = sb();
		if (!c) return;
		c.auth.onAuthStateChange((ev, session) => {
			const u = session && session.user ? session.user : null;
			if (u) start(u.id);
			else stop();
		});
	}

	window.addEventListener('ebtyping', paintSeen);
	window.ebPresence = { isOnline, onlineCount, statusText, rowHtml, dotHtml, detailHtml, refresh: refreshUi };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
