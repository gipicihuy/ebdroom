(function () {
	const selectedIds = new Set();
	let active = false;
	let toolbarEl = null;
	let pressTimer = null;
	let pressMoved = false;
	let initialized = false;
	let reactEl = null;
	let reactRaf = 0;
	let reactScrollTop = 0;
	let enteredAt = 0;
	let longPressHandled = false;
	let reactAllowed = false;
	const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

	function uid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function userIsAdmin() {
		return typeof isAdmin === 'function' && typeof currentUser !== 'undefined' && currentUser && isAdmin(currentUser.email);
	}

	function getMsgData(id) {
		return window.ebMessageMenu && typeof window.ebMessageMenu.getMessage === 'function'
			? window.ebMessageMenu.getMessage(id)
			: null;
	}

	function ensureToolbar() {
		if (toolbarEl) return toolbarEl;
		toolbarEl = document.createElement('div');
		toolbarEl.id = 'selectToolbar';
		toolbarEl.className = 'select-toolbar';
		toolbarEl.hidden = true;
		toolbarEl.innerHTML = `
			<div class="select-toolbar-left">
				<button type="button" class="icon-btn select-back-btn" id="selectBackBtn" aria-label="Batal pilih"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg></button>
				<span class="select-count" id="selectCount">0</span>
			</div>
			<div class="select-toolbar-actions">
				<button type="button" class="icon-btn select-act-btn" id="selectReplyBtn" title="Balas" aria-label="Balas" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></svg></button>
				<button type="button" class="icon-btn select-act-btn" id="selectEditBtn" title="Edit" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg></button>
				<button type="button" class="icon-btn select-act-btn" id="selectCopyBtn" title="Salin" aria-label="Salin" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg></button>
				<button type="button" class="icon-btn select-act-btn" id="selectLinkBtn" title="Salin link pesan" aria-label="Salin link pesan" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.5-1.5"/></svg></button>
				<button type="button" class="icon-btn select-act-btn" id="selectPinBtn" title="Sematkan" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg></button>
				<button type="button" class="icon-btn select-act-btn danger" id="selectDeleteBtn" title="Hapus" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg></button>
			</div>
		`;
		const header = document.querySelector('.header');
		if (header && header.parentNode) header.parentNode.insertBefore(toolbarEl, header.nextSibling);
		else document.body.appendChild(toolbarEl);

		toolbarEl.querySelector('#selectBackBtn').addEventListener('click', exit);
		toolbarEl.querySelector('#selectReplyBtn').addEventListener('click', handleReply);
		toolbarEl.querySelector('#selectEditBtn').addEventListener('click', handleEdit);
		toolbarEl.querySelector('#selectCopyBtn').addEventListener('click', handleCopy);
		toolbarEl.querySelector('#selectLinkBtn').addEventListener('click', handleCopyLink);
		toolbarEl.querySelector('#selectPinBtn').addEventListener('click', handlePin);
		toolbarEl.querySelector('#selectDeleteBtn').addEventListener('click', handleDelete);
		return toolbarEl;
	}

	function latestId() {
		const ids = Array.from(selectedIds);
		return ids.length ? ids[ids.length - 1] : null;
	}

	function ensureReactBar() {
		if (reactEl) return reactEl;
		reactEl = document.createElement('div');
		reactEl.className = 'select-react-bar';
		reactEl.hidden = true;
		QUICK_REACTIONS.forEach((em) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.textContent = em;
			b.addEventListener('click', (e) => {
				e.stopPropagation();
				const id = latestId();
				if (!id) return;
				exit();
				if (window.ebReactions) window.ebReactions.toggle(id, em);
			});
			reactEl.appendChild(b);
		});
		const more = document.createElement('button');
		more.type = 'button';
		more.className = 'select-react-more';
		more.setAttribute('aria-label', 'Reaksi lainnya');
		more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>';
		more.addEventListener('click', (e) => {
			e.stopPropagation();
			const id = latestId();
			if (!id) return;
			exit();
			if (window.ebEmojiPicker) window.ebEmojiPicker.openForReaction(id);
		});
		reactEl.appendChild(more);
		document.body.appendChild(reactEl);
		return reactEl;
	}

	function positionReactBar() {
		if (!reactEl || reactEl.hidden) return;
		const id = latestId();
		const el = id ? document.getElementById('message-' + id) : null;
		if (!el) {
			reactEl.hidden = true;
			return;
		}
		const target = el.querySelector('.message-content, .sticker-wrap') || el;
		const r = target.getBoundingClientRect();
		const cont = (document.querySelector('.chat-container') || document.body).getBoundingClientRect();
		const banner = document.getElementById('pinnedBanner');
		const topLimit = (banner && !banner.hidden ? banner.getBoundingClientRect().bottom : 60) + 6;
		const inputArea = document.getElementById('inputAreaBottom');
		const bottomLimit = (inputArea ? inputArea.getBoundingClientRect().top : window.innerHeight) - 6;
		const w = reactEl.offsetWidth;
		const h = reactEl.offsetHeight;
		let top = r.top - h - 8;
		let above = true;
		if (top < topLimit) {
			top = r.bottom + 8;
			above = false;
		}
		top = Math.max(topLimit, Math.min(top, bottomLimit - h));
		const mine = el.classList.contains('mine');
		let left = mine ? r.right - w : r.left;
		left = Math.max(cont.left + 8, Math.min(left, cont.right - w - 8));
		reactEl.style.transformOrigin = (mine ? 'right ' : 'left ') + (above ? 'bottom' : 'top');
		reactEl.style.top = top + 'px';
		reactEl.style.left = left + 'px';
	}

	function schedulePosition() {
		if (reactRaf) return;
		reactRaf = requestAnimationFrame(() => {
			reactRaf = 0;
			positionReactBar();
		});
	}

	function updateReactBar() {
		const bar = ensureReactBar();
		const id = active && reactAllowed ? latestId() : null;
		const msg = id ? getMsgData(id) : null;
		if (!id || (msg && msg.deleted)) {
			bar.hidden = true;
			return;
		}
		bar.hidden = false;
		const mb = document.getElementById('messages');
		reactScrollTop = mb ? mb.scrollTop : 0;
		positionReactBar();
	}

	function updateToolbar() {
		const tb = ensureToolbar();
		const header = document.querySelector('.header');
		if (!active || selectedIds.size === 0) {
			active = false;
			tb.hidden = true;
			if (header) header.style.visibility = '';
			updateReactBar();
			return;
		}
		if (header) header.style.visibility = 'hidden';
		tb.hidden = false;
		tb.querySelector('#selectCount').textContent = String(selectedIds.size);

		const msgs = Array.from(selectedIds).map(getMsgData).filter(Boolean);
		const myId = uid();
		const replyBtn = tb.querySelector('#selectReplyBtn');
		const editBtn = tb.querySelector('#selectEditBtn');
		const copyBtn = tb.querySelector('#selectCopyBtn');
		const linkBtn = tb.querySelector('#selectLinkBtn');
		const pinBtn = tb.querySelector('#selectPinBtn');
		const delBtn = tb.querySelector('#selectDeleteBtn');

		const single = msgs.length === 1 && selectedIds.size === 1 ? msgs[0] : null;
		const canEdit = Boolean(single && single.user_id === myId && !single.deleted && !single.file_url && single.file_type !== 'sticker/webp');
		replyBtn.hidden = !(single && !single.deleted);
		editBtn.hidden = !canEdit;
		copyBtn.hidden = !msgs.some((m) => m && !m.deleted && (m.text || '').trim());
		linkBtn.hidden = !(single && !single.deleted);

		const canDelAll = msgs.length === selectedIds.size && msgs.length > 0 && msgs.every((m) => !m.deleted && (m.user_id === myId || userIsAdmin()));
		delBtn.hidden = !canDelAll;

		const showPin = Boolean(single && !single.deleted && window.ebPinBanner && window.ebPinBanner.canPin());
		pinBtn.hidden = !showPin;
		if (showPin) {
			const pinned = window.ebPinBanner.isMessagePinned(single);
			pinBtn.title = pinned ? 'Lepas sematan' : 'Sematkan';
			pinBtn.classList.toggle('active', pinned);
		}
		updateReactBar();
	}

	function enter(id) {
		if (!id) return;
		const el = document.getElementById('message-' + id);
		if (!el || el.classList.contains('deleted-message') || el.classList.contains('system-label')) return;
		if (window.ebHeaderSearch && typeof window.ebHeaderSearch.isActive === 'function' && window.ebHeaderSearch.isActive()) {
			window.ebHeaderSearch.close();
		}
		active = true;
		enteredAt = Date.now();
		selectedIds.clear();
		selectedIds.add(id);
		reactAllowed = true;
		el.classList.add('selected');
		if (window.ebMessageMenu) window.ebMessageMenu.close();
		updateToolbar();
	}

	function toggle(id) {
		if (!active || !id) return;
		const el = document.getElementById('message-' + id);
		if (!el || el.classList.contains('deleted-message') || el.classList.contains('system-label')) return;
		reactAllowed = false;
		if (selectedIds.has(id)) {
			selectedIds.delete(id);
			el.classList.remove('selected');
		} else {
			selectedIds.add(id);
			el.classList.add('selected');
		}
		if (selectedIds.size === 0) exit();
		else updateToolbar();
	}

	function addLatest(id) {
		if (!active || !id) return;
		const el = document.getElementById('message-' + id);
		if (!el || el.classList.contains('deleted-message') || el.classList.contains('system-label')) return;
		selectedIds.delete(id);
		selectedIds.add(id);
		reactAllowed = true;
		el.classList.add('selected');
		updateToolbar();
	}

	function exit() {
		active = false;
		reactAllowed = false;
		selectedIds.clear();
		document.querySelectorAll('.message.selected').forEach((el) => el.classList.remove('selected'));
		updateToolbar();
	}

	function handleReply() {
		if (selectedIds.size !== 1) return;
		const id = Array.from(selectedIds)[0];
		exit();
		if (typeof window.replyToMessage === 'function') window.replyToMessage(id);
	}

	function handleEdit() {
		if (selectedIds.size !== 1) return;
		const id = Array.from(selectedIds)[0];
		const msg = getMsgData(id);
		exit();
		if (msg && window.ebMessageMenu && typeof window.ebMessageMenu.openEditModal === 'function') {
			window.ebMessageMenu.openEditModal(msg);
		}
	}

	async function handleCopy() {
		const msgs = Array.from(selectedIds)
			.map(getMsgData)
			.filter((m) => m && !m.deleted && (m.text || '').trim())
			.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
		if (!msgs.length) return;
		const out = msgs.length === 1 ? msgs[0].text.trim() : msgs.map((m) => `${m.user_name || ''}: ${m.text.trim()}`).join('\n');
		exit();
		if (typeof copyToClipboard === 'function') {
			await copyToClipboard(out, msgs.length === 1 ? 'Pesan disalin' : `${msgs.length} pesan disalin`);
			return;
		}
		try {
			await navigator.clipboard.writeText(out);
		} catch (err) {
			return;
		}
	}

	function handleCopyLink() {
		if (selectedIds.size !== 1) return;
		const id = latestId();
		const message = getMsgData(id);
		if (!message || message.deleted) return;
		exit();
		window.ebMessageLink.copy(id);
	}

	async function handlePin() {
		if (selectedIds.size !== 1) return;
		const id = Array.from(selectedIds)[0];
		const msg = getMsgData(id);
		exit();
		if (msg && window.ebPinBanner) {
			await window.ebPinBanner.togglePin(msg);
		}
	}

	async function handleDelete() {
		const ids = Array.from(selectedIds);
		if (!ids.length) return;
		const msgs = ids.map(getMsgData).filter(Boolean);
		const myId = uid();
		if (!msgs.length || !msgs.every((m) => !m.deleted && (m.user_id === myId || userIsAdmin()))) return;
		if (!confirm(ids.length === 1 ? 'Hapus pesan ini?' : `Hapus ${ids.length} pesan terpilih?`)) return;
		try {
			const { error } = await supabaseClient
				.from('messages')
				.update({ deleted: true, text: '', file_url: '', file_name: '', file_type: '' })
				.in('id', ids);
			if (error) throw error;
		} catch (err) {
			alert('Gagal menghapus pesan: ' + (err.message || err));
		} finally {
			exit();
		}
	}

	function isSelectable(msgEl) {
		return Boolean(msgEl && msgEl.id && msgEl.id.startsWith('message-') && !msgEl.classList.contains('deleted-message') && !msgEl.classList.contains('system-label'));
	}

	function messageAtY(y) {
		const box = document.getElementById('messages');
		if (!box) return null;
		let best = null;
		let bestDist = Infinity;
		box.querySelectorAll('.message').forEach((el) => {
			const r = el.getBoundingClientRect();
			if (!r.height) return;
			const dist = y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0;
			if (dist < bestDist) {
				bestDist = dist;
				best = el;
			}
		});
		return bestDist <= 8 ? best : null;
	}

	function init() {
		if (initialized) return;
		const box = document.getElementById('messages');
		if (!box) return;
		initialized = true;

		box.addEventListener(
			'touchstart',
			(e) => {
				longPressHandled = false;
				if (e.touches.length !== 1) return;
				if (!active && e.target.closest('.chat-audio button, .chat-audio input')) return;
				const msgEl = e.target.closest('.message') || messageAtY(e.touches[0].clientY);
				if (!isSelectable(msgEl)) return;
				pressMoved = false;
				clearTimeout(pressTimer);
				pressTimer = setTimeout(() => {
					if (!pressMoved) {
						if (navigator.vibrate) navigator.vibrate(15);
						const mid = msgEl.id.replace('message-', '');
						if (active) {
							longPressHandled = true;
							addLatest(mid);
						} else enter(mid);
					}
				}, 440);
			},
			{ passive: true }
		);

		box.addEventListener(
			'touchmove',
			() => {
				pressMoved = true;
				clearTimeout(pressTimer);
			},
			{ passive: true }
		);
		box.addEventListener('touchend', () => clearTimeout(pressTimer), { passive: true });
		box.addEventListener('touchcancel', () => clearTimeout(pressTimer), { passive: true });

		box.addEventListener(
			'click',
			(e) => {
				if (!active) return;
				const msgEl = e.target.closest('.message') || messageAtY(e.clientY);
				if (!isSelectable(msgEl)) return;
				e.preventDefault();
				e.stopImmediatePropagation();
				if (Date.now() - enteredAt < 450) return;
				if (longPressHandled) {
					longPressHandled = false;
					return;
				}
				toggle(msgEl.id.replace('message-', ''));
			},
			true
		);

		box.addEventListener(
			'contextmenu',
			(e) => {
				if (e.target.closest && e.target.closest('.message')) e.preventDefault();
			},
			true
		);

		['showImageModal', 'showVideoModal'].forEach((name) => {
			const orig = window[name];
			if (typeof orig !== 'function') return;
			window[name] = function () {
				if (active) return undefined;
				return orig.apply(this, arguments);
			};
		});

		document.addEventListener('keydown', (e) => {
			if (e.key === 'Escape' && active) exit();
		});

		box.addEventListener('scroll', () => {
			if (!reactEl || reactEl.hidden) return;
			if (Math.abs(box.scrollTop - reactScrollTop) > 4) reactEl.hidden = true;
		}, { passive: true });
		window.addEventListener('resize', schedulePosition);
		if (window.visualViewport) window.visualViewport.addEventListener('resize', schedulePosition);
	}

	window.ebSelectMode = {
		init,
		enter,
		exit,
		isActive: () => active,
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
