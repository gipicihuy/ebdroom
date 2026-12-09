(function () {
	let lastReadAt = null;
	let baselineReadAt = null;
	let unreadCount = 0;
	let saveTimer = null;
	let pendingRead = null;
	let observer = null;
	let readChannel = null;
	let listenersBound = false;
	const countedReadIds = new Set();

	function sb() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function uid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function isChatActive() {
		if (document.visibilityState !== 'visible') return false;
		const login = document.getElementById('loginScreen');
		if (login && getComputedStyle(login).display !== 'none') return false;
		return Boolean(uid());
	}

	function isUnreadEl(el, thresholdTs) {
		if (!el || !el.id || !el.id.startsWith('message-')) return false;
		if (el.classList.contains('deleted-message') || el.classList.contains('system-join') || el.classList.contains('system-label')) return false;
		const sender = el.dataset.uid || '';
		const me = uid();
		if (!sender || (me && sender === me)) return false;
		const ts = Number(el.dataset.ts || 0);
		return thresholdTs !== null && ts > thresholdTs;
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

	function removeDivider() {
		const div = document.getElementById('unreadDivider');
		if (div) div.remove();
	}

	function syncDivider() {
		if (unreadCount <= 0 || baselineReadAt === null) {
			removeDivider();
			return;
		}
		const box = document.getElementById('messages');
		if (!box) return;
		const msgs = box.querySelectorAll('.message[id^="message-"]');
		let firstUnreadEl = null;
		for (const el of msgs) {
			if (isUnreadEl(el, baselineReadAt)) {
				firstUnreadEl = el;
				break;
			}
		}
		if (!firstUnreadEl || !firstUnreadEl.parentNode) {
			removeDivider();
			return;
		}
		let div = document.getElementById('unreadDivider');
		if (!div) {
			div = document.createElement('div');
			div.id = 'unreadDivider';
			div.className = 'unread-divider';
			div.innerHTML = '<span>Pesan belum dibaca</span>';
		}
		if (firstUnreadEl.previousElementSibling !== div) {
			firstUnreadEl.parentNode.insertBefore(div, firstUnreadEl);
		}
	}

	async function flushRead() {
		clearTimeout(saveTimer);
		saveTimer = null;
		const payload = pendingRead;
		pendingRead = null;
		const client = sb();
		const userId = uid();
		if (!payload || !client || !userId) return;
		const row = {
			user_id: userId,
			last_read_at: payload.iso,
			updated_at: new Date().toISOString(),
		};
		if (payload.msgId) row.last_read_message_id = payload.msgId;
		try {
			await client.from('user_read_status').upsert(row, { onConflict: 'user_id' });
		} catch {}
	}

	function scheduleSave(ts, iso, msgId) {
		if (!pendingRead || ts > pendingRead.ts) {
			pendingRead = { ts, iso: iso || new Date(ts).toISOString(), msgId: msgId || null };
		}
		clearTimeout(saveTimer);
		saveTimer = setTimeout(flushRead, 450);
	}

	function recountDomUnread() {
		const box = document.getElementById('messages');
		if (!box || lastReadAt === null) return 0;
		let count = 0;
		const msgs = box.querySelectorAll('.message[id^="message-"]');
		for (const el of msgs) {
			if (isUnreadEl(el, lastReadAt)) count++;
		}
		return count;
	}

	function advanceRead(ts, iso, msgId, forceAllRead) {
		if (!ts || (lastReadAt !== null && ts <= lastReadAt && !forceAllRead)) return;
		if (lastReadAt === null || ts > lastReadAt) {
			lastReadAt = ts;
		}
		if (forceAllRead) {
			unreadCount = 0;
			baselineReadAt = lastReadAt;
			removeDivider();
		} else {
			const domRemaining = recountDomUnread();
			if (domRemaining === 0) {
				unreadCount = 0;
				baselineReadAt = lastReadAt;
				removeDivider();
			} else {
				unreadCount = Math.min(unreadCount, domRemaining);
			}
		}
		updateBadge();
		scheduleSave(lastReadAt, iso, msgId);
	}

	function onIntersect(entries) {
		if (!isChatActive()) return;
		let maxTs = lastReadAt || 0;
		let maxIso = null;
		let maxId = null;
		for (const entry of entries) {
			if (!entry.isIntersecting) continue;
			const el = entry.target;
			const ts = Number(el.dataset.ts || 0);
			const msgId = el.id.slice('message-'.length);
			if (isUnreadEl(el, lastReadAt)) {
				if (!countedReadIds.has(msgId)) {
					countedReadIds.add(msgId);
					if (unreadCount > 0) unreadCount = Math.max(0, unreadCount - 1);
				}
				if (ts > maxTs) {
					maxTs = ts;
					maxIso = el.dataset.iso || new Date(ts).toISOString();
					maxId = msgId;
				}
				if (observer) observer.unobserve(el);
			}
		}
		if (maxId && maxTs > (lastReadAt || 0)) {
			const box = document.getElementById('messages');
			const lastEl = box ? box.querySelector('.message[id^="message-"]:last-of-type') : null;
			const atTail = Boolean(lastEl && Number(lastEl.dataset.ts || 0) <= maxTs);
			advanceRead(maxTs, maxIso, maxId, atTail);
		}
	}

	function ensureObserver() {
		const box = document.getElementById('messages');
		if (!box || typeof IntersectionObserver === 'undefined') return null;
		if (observer) return observer;
		observer = new IntersectionObserver(onIntersect, { root: box, threshold: 0.35 });
		return observer;
	}

	function observeUnreads() {
		const obs = ensureObserver();
		const box = document.getElementById('messages');
		if (!obs || !box || lastReadAt === null) return;
		box.querySelectorAll('.message[id^="message-"]').forEach((el) => {
			if (isUnreadEl(el, lastReadAt)) obs.observe(el);
		});
	}

	function subscribeRealtime() {
		const client = sb();
		const userId = uid();
		if (!client || !userId) return;
		if (readChannel) {
			client.removeChannel(readChannel);
			readChannel = null;
		}
		readChannel = client
			.channel(`user_read_status_${userId}`)
			.on(
				'postgres_changes',
				{ event: '*', schema: 'public', table: 'user_read_status', filter: `user_id=eq.${userId}` },
				(payload) => {
					const row = payload.new;
					if (!row || !row.last_read_at) return;
					const remoteTs = new Date(row.last_read_at).getTime();
					if (!Number.isFinite(remoteTs)) return;
					if (lastReadAt === null || remoteTs > lastReadAt) {
						lastReadAt = remoteTs;
						const domLeft = recountDomUnread();
						unreadCount = domLeft;
						if (unreadCount === 0) {
							baselineReadAt = lastReadAt;
							removeDivider();
						} else {
							syncDivider();
						}
						updateBadge();
					}
				}
			)
			.subscribe();
	}

	function bindGlobalListeners() {
		if (listenersBound) return;
		listenersBound = true;
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'hidden') {
				flushRead();
			} else if (isChatActive()) {
				observeUnreads();
			}
		});
		window.addEventListener('pagehide', flushRead);
		window.addEventListener('online', () => {
			if (uid()) {
				load().then(() => {
					syncDivider();
					observeUnreads();
				});
			}
		});
	}

	async function load() {
		const client = sb();
		const userId = uid();
		unreadCount = 0;
		countedReadIds.clear();
		updateBadge();
		if (!client || !userId) return null;
		bindGlobalListeners();
		const { data, error } = await client.from('user_read_status').select('*').eq('user_id', userId).maybeSingle();
		if (error) return lastReadAt;
		if (data && data.last_read_at) {
			lastReadAt = new Date(data.last_read_at).getTime();
			baselineReadAt = lastReadAt;
			const { count } = await client
				.from('messages')
				.select('id', { count: 'exact', head: true })
				.gt('created_at', data.last_read_at)
				.neq('user_id', userId)
				.eq('deleted', false)
				.or('file_type.is.null,file_type.neq.system/join');
			if (typeof count === 'number') {
				unreadCount = count;
				updateBadge();
			}
		} else {
			const nowIso = new Date().toISOString();
			lastReadAt = Date.parse(nowIso);
			baselineReadAt = lastReadAt;
			await client.from('user_read_status').upsert({ user_id: userId, last_read_at: nowIso, updated_at: nowIso }, { onConflict: 'user_id' });
		}
		subscribeRealtime();
		return lastReadAt;
	}

	function applyInitialUnread(messages) {
		if (lastReadAt === null || !Array.isArray(messages) || !messages.length) return;
		const userId = uid();
		let domUnread = 0;
		for (const m of messages) {
			if (m.deleted || m.file_type === 'system/join' || m.user_id === userId) continue;
			const ts = new Date(m.created_at).getTime();
			if (ts > lastReadAt) domUnread++;
		}
		if (domUnread > unreadCount) unreadCount = domUnread;
		syncDivider();
		updateBadge();
		observeUnreads();
	}

	function onOlderLoaded() {
		if (lastReadAt === null) return;
		syncDivider();
		observeUnreads();
	}

	function onIncoming(msg, atBottom) {
		if (!msg || msg.deleted || msg.file_type === 'system/join' || msg.user_id === uid()) return;
		const el = document.getElementById(`message-${msg.id}`);
		if (atBottom && isChatActive()) {
			markRead(msg);
			return;
		}
		if (baselineReadAt === null && lastReadAt !== null) baselineReadAt = lastReadAt;
		if (baselineReadAt === null) {
			const ts = new Date(msg.created_at).getTime();
			baselineReadAt = ts - 1;
			lastReadAt = baselineReadAt;
		}
		unreadCount += 1;
		updateBadge();
		syncDivider();
		const obs = ensureObserver();
		if (obs && el) obs.observe(el);
	}

	function onMessageUpdated(msg) {
		if (!msg || !msg.deleted || msg.user_id === uid() || lastReadAt === null) return;
		const ts = new Date(msg.created_at).getTime();
		if (ts > lastReadAt && unreadCount > 0) {
			unreadCount = Math.max(0, unreadCount - 1);
			updateBadge();
			syncDivider();
		}
	}

	function markRead(latestMsg) {
		if (!isChatActive()) return;
		const ts = latestMsg && latestMsg.created_at ? new Date(latestMsg.created_at).getTime() : Date.now();
		const iso = latestMsg && latestMsg.created_at ? latestMsg.created_at : new Date(ts).toISOString();
		const msgId = latestMsg && latestMsg.id ? latestMsg.id : null;
		advanceRead(ts, iso, msgId, true);
	}

	function reset() {
		flushRead();
		lastReadAt = null;
		baselineReadAt = null;
		unreadCount = 0;
		pendingRead = null;
		countedReadIds.clear();
		clearTimeout(saveTimer);
		saveTimer = null;
		if (observer) {
			observer.disconnect();
			observer = null;
		}
		const client = sb();
		if (client && readChannel) {
			client.removeChannel(readChannel);
			readChannel = null;
		}
		removeDivider();
		updateBadge();
	}

	window.ebReadStatus = {
		load,
		applyInitialUnread,
		onOlderLoaded,
		onIncoming,
		onMessageUpdated,
		markRead,
		reset,
	};
})();
