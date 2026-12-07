(function () {
	let lastReadAt = null;
	let unreadCount = 0;
	let dividerInserted = false;
	let saveTimer = null;

	function sb() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function uid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function ensureBadge() {
		const btn = document.getElementById('scrollBtn');
		if (!btn) return null;
		let badge = document.getElementById('unreadBadge');
		if (!badge) {
			badge = document.createElement('span');
			badge.id = 'unreadBadge';
			badge.className = 'unread-badge';
			badge.hidden = true;
			btn.appendChild(badge);
		}
		return badge;
	}

	function updateBadge() {
		const badge = ensureBadge();
		if (!badge) return;
		if (unreadCount > 0) {
			badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
			badge.hidden = false;
		} else {
			badge.hidden = true;
		}
	}

	async function load() {
		const client = sb();
		const userId = uid();
		unreadCount = 0;
		dividerInserted = false;
		updateBadge();
		if (!client || !userId) return null;
		const { data } = await client.from('user_read_status').select('*').eq('user_id', userId).maybeSingle();
		lastReadAt = data && data.last_read_at ? new Date(data.last_read_at).getTime() : null;
		return lastReadAt;
	}

	function insertDividerBefore(msgEl) {
		if (dividerInserted || !msgEl || !msgEl.parentNode) return;
		const old = document.getElementById('unreadDivider');
		if (old) old.remove();
		const div = document.createElement('div');
		div.id = 'unreadDivider';
		div.className = 'unread-divider';
		div.innerHTML = '<span>Pesan belum dibaca</span>';
		msgEl.parentNode.insertBefore(div, msgEl);
		dividerInserted = true;
	}

	function applyInitialUnread(messages) {
		if (!lastReadAt || !Array.isArray(messages) || !messages.length) return;
		const userId = uid();
		let count = 0;
		let firstUnreadEl = null;
		for (const m of messages) {
			const ts = new Date(m.created_at).getTime();
			if (ts > lastReadAt && m.user_id !== userId) {
				count++;
				if (!firstUnreadEl) firstUnreadEl = document.getElementById(`message-${m.id}`);
			}
		}
		if (count > 0 && firstUnreadEl) {
			insertDividerBefore(firstUnreadEl);
			unreadCount = count;
			updateBadge();
		}
	}

	function onIncoming(msg, atBottom) {
		if (!msg || msg.user_id === uid()) return;
		if (atBottom) {
			markRead(msg);
		} else {
			if (!dividerInserted) {
				const el = document.getElementById(`message-${msg.id}`);
				if (el) insertDividerBefore(el);
			}
			unreadCount += 1;
			updateBadge();
		}
	}

	function markRead(latestMsg) {
		unreadCount = 0;
		updateBadge();
		const div = document.getElementById('unreadDivider');
		if (div) {
			setTimeout(() => {
				const d = document.getElementById('unreadDivider');
				if (d) d.remove();
			}, 2500);
		}
		const client = sb();
		const userId = uid();
		if (!client || !userId) return;
		clearTimeout(saveTimer);
		saveTimer = setTimeout(async () => {
			const payload = {
				user_id: userId,
				last_read_at: latestMsg?.created_at || new Date().toISOString(),
				updated_at: new Date().toISOString(),
			};
			if (latestMsg && latestMsg.id) payload.last_read_message_id = latestMsg.id;
			await client.from('user_read_status').upsert(payload, { onConflict: 'user_id' });
		}, 400);
	}

	function reset() {
		lastReadAt = null;
		unreadCount = 0;
		dividerInserted = false;
		clearTimeout(saveTimer);
		updateBadge();
	}

	window.ebReadStatus = {
		load,
		applyInitialUnread,
		onIncoming,
		markRead,
		reset,
	};
})();
