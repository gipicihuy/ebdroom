(function () {
	const cache = new Map();
	const profiles = new Map();
	const queues = new Map();
	let channel = null;
	let sheetCtrl = null;
	let sheetMsgId = null;
	let sheetTab = 'all';

	function getClient() {
		return typeof supabaseClient !== 'undefined' ? supabaseClient : null;
	}

	function getUid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function esc(s) {
		return typeof escapeHtml === 'function'
			? escapeHtml(String(s || ''))
			: String(s || '')
					.replace(/&/g, '&amp;')
					.replace(/</g, '&lt;')
					.replace(/>/g, '&gt;')
					.replace(/"/g, '&quot;')
					.replace(/'/g, '&#039;');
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
		if (sheetMsgId === msgId) renderSheet();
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
		const total = (cache.get(msgId) || []).length;
		const top = grouped.slice().sort((x, y) => y.count - x.count).slice(0, 3);
		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = `reaction-pill${grouped.some((g) => g.mine) ? ' mine' : ''}`;
		const group = document.createElement('span');
		group.className = 'reaction-emojis';
		top.forEach((g) => {
			const em = document.createElement('span');
			em.className = 'reaction-emoji';
			em.textContent = g.emoji;
			group.appendChild(em);
		});
		btn.appendChild(group);
		if (total > 1) {
			const ct = document.createElement('span');
			ct.className = 'reaction-count';
			ct.textContent = String(total);
			btn.appendChild(ct);
		}
		btn.addEventListener('click', (e) => {
			e.stopPropagation();
			openSheet(msgId, 'all');
		});
		bar.appendChild(btn);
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

	/* ---------- 1 user = 1 reaksi per pesan ---------- */

	function enqueue(msgId, fn) {
		const prev = queues.get(msgId) || Promise.resolve();
		const next = prev.then(fn, fn).catch((e) => console.error('[reactions]', e));
		queues.set(msgId, next);
		next.then(() => {
			if (queues.get(msgId) === next) queues.delete(msgId);
		});
		return next;
	}

	function toggle(msgId, emoji) {
		const sb = getClient();
		const uid = getUid();
		if (!sb || !uid || !msgId || !emoji) return Promise.resolve();
		return enqueue(msgId, () => doToggle(sb, uid, msgId, emoji));
	}

	async function doToggle(sb, uid, msgId, emoji) {
		const list = cache.get(msgId) || [];
		const mine = list.filter((r) => r.user_id === uid);
		const same = mine.find((r) => r.emoji === emoji);

		if (same) {
			// klik emoji yang sama = hapus reaksi
			cache.set(
				msgId,
				list.filter((r) => r.user_id !== uid)
			);
			renderBar(msgId);
			const { error } = await sb.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', uid);
			if (error) {
				console.error('[reactions] gagal hapus:', error.message || error);
				cache.set(msgId, [...(cache.get(msgId) || []), ...mine]);
				renderBar(msgId);
			}
			return;
		}

		// emoji beda = ganti reaksi lama (kalau ada)
		const temp = { message_id: msgId, user_id: uid, emoji, created_at: new Date().toISOString() };
		cache.set(msgId, [...list.filter((r) => r.user_id !== uid), temp]);
		renderBar(msgId);

		if (mine.length) {
			const { error: delErr } = await sb.from('message_reactions').delete().eq('message_id', msgId).eq('user_id', uid);
			if (delErr) {
				console.error('[reactions] gagal ganti:', delErr.message || delErr);
				cache.set(msgId, [...(cache.get(msgId) || []).filter((r) => r !== temp), ...mine]);
				renderBar(msgId);
				return;
			}
		}
		const { created_at, ...row } = temp;
		const { error } = await sb.from('message_reactions').insert(row);
		if (error) {
			console.error('[reactions] gagal simpan:', error.message || error);
			cache.set(
				msgId,
				(cache.get(msgId) || []).filter((r) => r !== temp)
			);
			renderBar(msgId);
		}
	}

	/* ---------- bottom sheet (gaya WhatsApp) ---------- */

	function getSheet() {
		if (!sheetCtrl && window.ebBottomSheet) {
			sheetCtrl = window.ebBottomSheet.create({
				id: 'reactionSheet',
				maxHeight: '70dvh',
				onClose: () => {
					sheetMsgId = null;
				},
			});
		}
		return sheetCtrl;
	}

	function personOf(uid) {
		const p = profiles.get(uid);
		if (p) return p;
		if (typeof profileDirectory !== 'undefined' && profileDirectory && profileDirectory.get) {
			const pd = profileDirectory.get(uid);
			if (pd && (pd.displayName || pd.username)) {
				return { name: pd.displayName || pd.username, avatar: pd.avatar || '' };
			}
		}
		if (typeof usersCache !== 'undefined' && Array.isArray(usersCache)) {
			const uc = usersCache.find((u) => u.id === uid);
			if (uc) return { name: uc.name || uc.username || 'User', avatar: uc.avatar || '' };
		}
		if (typeof mentionDirectory !== 'undefined' && mentionDirectory && mentionDirectory.get) {
			const md = mentionDirectory.get(uid);
			if (md) return { name: md.displayName || md.name, avatar: md.avatar || '' };
		}
		if (typeof mentionPeople !== 'undefined' && mentionPeople && mentionPeople.forEach) {
			let found = null;
			mentionPeople.forEach((v) => {
				if (!found && v.id === uid) found = v;
			});
			if (found) return { name: found.displayName || found.name, avatar: found.avatar || '' };
		}
		return null;
	}

	async function fetchProfiles(uids) {
		const sb = getClient();
		const missing = uids.filter((u) => u && !profiles.has(u));
		if (!sb || !missing.length) return;
		const { data, error } = await sb.from('profiles').select('id,display_name,username,avatar_url').in('id', missing);
		if (error || !Array.isArray(data)) return;
		data.forEach((p) => {
			const name = (p.display_name || '').trim() || p.username || 'User';
			const avatar = typeof toMediaUrl === 'function' ? toMediaUrl(p.avatar_url) : p.avatar_url;
			profiles.set(p.id, { name, avatar: avatar || '' });
		});
		if (sheetMsgId) renderSheet();
	}

	function renderSheet() {
		const ctrl = getSheet();
		if (!ctrl || !sheetMsgId) return;
		const list = (cache.get(sheetMsgId) || []).slice();
		if (!list.length) {
			ctrl.close();
			return;
		}
		const uid = getUid();
		const grouped = groupReactions(list).sort((a, b) => b.count - a.count);

		const rows = list
			.sort((a, b) => {
				if (a.user_id === uid) return -1;
				if (b.user_id === uid) return 1;
				return String(a.created_at || '').localeCompare(String(b.created_at || ''));
			});

		const tabs =
			'<button type="button" class="rx-tab rx-tab-add" data-add="1" aria-label="Tambah reaksi"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 11.5a8.5 8.5 0 1 1-8.5-8.5"/><path d="M8.5 14c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2"/><path d="M9 9.5h.01M15 9.5h.01"/><path d="M18 2v5M15.5 4.5h5"/></svg></button>' +
			grouped
				.map(
					(g) =>
						`<button type="button" class="rx-tab${g.mine ? ' active' : ''}" data-tab="${esc(g.emoji)}"><span class="rx-tab-emoji">${esc(g.emoji)}</span><b>${g.count}</b></button>`
				)
				.join('');

		const items = rows
			.map((r) => {
				const isMe = r.user_id === uid;
				const p = personOf(r.user_id);
				const name = isMe ? 'Anda' : p ? p.name : 'User';
				const verified = window.ebVerifiedBadge && typeof isUserVerified === 'function' ? window.ebVerifiedBadge.html(isUserVerified(r.user_id)) : '';
				const avatar = (p && p.avatar) || (isMe && typeof currentProfile !== 'undefined' && currentProfile && currentProfile.avatar_url ? toMediaUrl(currentProfile.avatar_url) : '') || 'default-avatar.jpg';
				return `<button type="button" class="rx-row${isMe ? ' me' : ''}" ${isMe ? 'data-remove="1"' : `data-uid="${esc(r.user_id)}" data-name="${esc(p ? p.name : '')}"`}>
					<img class="rx-avatar" src="${esc(avatar)}" alt="" loading="lazy" onerror="this.src='default-avatar.jpg'">
					<span class="rx-info"><span class="rx-name-wrap"><span class="rx-name">${esc(name)}</span>${verified}</span>${isMe ? '<span class="rx-sub">Ketuk untuk menghapus</span>' : ''}</span>
					<span class="rx-emoji">${esc(r.emoji)}</span>
				</button>`;
			})
			.join('');

		const body = ctrl.getBody();
		const prevScroll = body.scrollTop;
		body.innerHTML = `<div class="rx-sheet"><div class="rx-title">${list.length} reaksi</div><div class="rx-tabs">${tabs}</div><div class="rx-list">${items}</div></div>`;
		body.scrollTop = prevScroll;

		// tab emoji = tombol reaksi: orange cuma di emoji milik sendiri, klik emoji orang lain = ikut nambah
		body.querySelectorAll('.rx-tab[data-tab]').forEach((b) =>
			b.addEventListener('click', () => toggle(sheetMsgId, b.dataset.tab))
		);
		const addBtn = body.querySelector('.rx-tab-add');
		if (addBtn)
			addBtn.addEventListener('click', () => {
				const mid = sheetMsgId;
				ctrl.close();
				if (window.ebEmojiPicker && window.ebEmojiPicker.openForReaction) setTimeout(() => window.ebEmojiPicker.openForReaction(mid), 60);
			});
		body.querySelectorAll('.rx-row[data-uid]').forEach((el) =>
			el.addEventListener('click', () => {
				const id = el.dataset.uid;
				const name = el.dataset.name || '';
				ctrl.close();
				if (typeof openUserProfile === 'function') setTimeout(() => openUserProfile(id, name), 60);
			})
		);
		const rm = body.querySelector('.rx-row[data-remove]');
		if (rm) {
			const mineR = list.find((r) => r.user_id === uid);
			rm.addEventListener('click', () => {
				if (mineR) toggle(sheetMsgId, mineR.emoji);
			});
		}
	}

	function openSheet(msgId, tab) {
		const ctrl = getSheet();
		if (!ctrl || !(cache.get(msgId) || []).length) return;
		sheetMsgId = msgId;
		sheetTab = tab || 'all';
		ctrl.open('');
		renderSheet();
		fetchProfiles([...new Set((cache.get(msgId) || []).map((r) => r.user_id))]);
	}

	/* ---------- realtime ---------- */

	function subscribe() {
		const sb = getClient();
		if (!sb) return;
		if (channel) sb.removeChannel(channel);
		channel = sb
			.channel('message_reactions_changes')
			.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'message_reactions' }, (p) => {
				const r = p.new;
				const list = cache.get(r.message_id) || [];
				if (list.some((x) => x.user_id === r.user_id && x.emoji === r.emoji)) return;
				// 1 user cuma boleh 1 reaksi: buang yang lama dari user yang sama
				const next = list.filter((x) => x.user_id !== r.user_id);
				next.push(r);
				cache.set(r.message_id, next);
				renderBar(r.message_id);
			})
			.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'message_reactions' }, (p) => {
				const r = p.old || {};
				// replica identity default cuma bawa id, jadi cari di semua pesan kalau message_id kosong
				const targets = r.message_id ? [r.message_id] : Array.from(cache.keys());
				targets.forEach((mid) => {
					const list = cache.get(mid) || [];
					const next = list.filter((x) => x.id !== r.id && !(r.user_id && x.user_id === r.user_id && x.emoji === r.emoji));
					if (next.length !== list.length) {
						cache.set(mid, next);
						renderBar(mid);
					}
				});
			})
			.subscribe();
	}

	function reset() {
		cache.clear();
		queues.clear();
		if (sheetCtrl && sheetCtrl.isOpen()) sheetCtrl.close();
		sheetMsgId = null;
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
		openSheet,
		refreshSheet: () => {
			if (sheetMsgId) renderSheet();
		},
		subscribe,
		reset,
	};
})();
