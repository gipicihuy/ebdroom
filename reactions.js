(function () {
	const cache = new Map();
	let channel = null;

	function getClient() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function getUid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function groupReactions(list) {
		const map = new Map();
		const uid = getUid();
		(list || []).forEach((r) => {
			const prev = map.get(r.emoji) || { emoji: r.emoji, count: 0, mine: false };
			prev.count += 1;
			if (uid && r.user_id === uid) prev.mine = true;
			map.set(r.emoji, prev);
		});
		return Array.from(map.values());
	}

	function renderBar(msgId) {
		const msgEl = document.getElementById(`message-${msgId}`);
		if (!msgEl || msgEl.classList.contains('deleted-message')) return;
		const content = msgEl.querySelector('.message-content');
		if (!content) return;
		let bar = content.querySelector('.reaction-bar');
		const grouped = groupReactions(cache.get(msgId));
		if (!grouped.length) {
			if (bar) bar.remove();
			return;
		}
		if (!bar) {
			bar = document.createElement('div');
			bar.className = 'reaction-bar';
			content.appendChild(bar);
		}
		bar.innerHTML = '';
		grouped.forEach((g) => {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = `reaction-pill${g.mine ? ' mine' : ''}`;
			const em = document.createElement('span');
			em.className = 'reaction-emoji';
			em.textContent = g.emoji;
			btn.appendChild(em);
			if (g.count > 1) {
				const ct = document.createElement('span');
				ct.className = 'reaction-count';
				ct.textContent = String(g.count);
				btn.appendChild(ct);
			}
			btn.addEventListener('click', (e) => {
				e.stopPropagation();
				toggle(msgId, g.emoji);
			});
			bar.appendChild(btn);
		});
	}

	async function loadForMessages(ids) {
		const sb = getClient();
		if (!sb || !ids || !ids.length) return;
		const { data, error } = await sb.from('message_reactions').select('*').in('message_id', ids);
		if (error || !Array.isArray(data)) {
			console.error('[reactions] gagal load:', error && (error.message || error));
			return;
		}
		ids.forEach((id) => cache.set(id, []));
		data.forEach((r) => {
			const arr = cache.get(r.message_id) || [];
			arr.push(r);
			cache.set(r.message_id, arr);
		});
		ids.forEach((id) => renderBar(id));
	}

	async function toggle(msgId, emoji) {
		const sb = getClient();
		const uid = getUid();
		if (!sb || !uid || !msgId || !emoji) return;
		const list = cache.get(msgId) || [];
		const existing = list.find((r) => r.user_id === uid && r.emoji === emoji);
		if (existing) {
			cache.set(
				msgId,
				list.filter((r) => !(r.user_id === uid && r.emoji === emoji))
			);
			renderBar(msgId);
			const { error } = await sb.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', uid).eq('emoji', emoji);
			if (error) {
				console.error('[reactions] gagal hapus:', error.message || error);
				cache.set(msgId, [...(cache.get(msgId) || []), existing]);
				renderBar(msgId);
			}
		} else {
			const temp = { message_id: msgId, user_id: uid, emoji };
			cache.set(msgId, [...list, temp]);
			renderBar(msgId);
			const { error } = await sb.from('message_reactions').insert(temp);
			if (error) {
				console.error('[reactions] gagal simpan:', error.message || error);
				cache.set(
					msgId,
					(cache.get(msgId) || []).filter((r) => r !== temp)
				);
				renderBar(msgId);
			}
		}
	}

	function subscribe() {
		const sb = getClient();
		if (!sb) return;
		if (channel) sb.removeChannel(channel);
		channel = sb
			.channel('message_reactions_changes')
			.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (p) => {
				const r = p.new;
				const list = cache.get(r.message_id) || [];
				if (!list.some((x) => x.user_id === r.user_id && x.emoji === r.emoji)) {
					list.push(r);
					cache.set(r.message_id, list);
					renderBar(r.message_id);
				}
			})
			.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (p) => {
				const r = p.old;
				const list = cache.get(r.message_id) || [];
				cache.set(
					r.message_id,
					list.filter((x) => x.id !== r.id && !(x.user_id === r.user_id && x.emoji === r.emoji))
				);
				renderBar(r.message_id);
			})
			.subscribe();
	}

	function reset() {
		cache.clear();
		const sb = getClient();
		if (sb && channel) {
			sb.removeChannel(channel);
			channel = null;
		}
	}

	window.ebReactions = {
		loadForMessages,
		renderBar,
		toggle,
		subscribe,
		reset,
	};
})();
