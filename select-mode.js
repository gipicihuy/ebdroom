(function () {
	const selectedIds = new Set();
	let active = false;
	let toolbarEl = null;
	let pressTimer = null;
	let pressMoved = false;
	let initialized = false;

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
				<button type="button" class="icon-btn select-back-btn" id="selectBackBtn" aria-label="Batal pilih"><i class="fas fa-arrow-left"></i></button>
				<span class="select-count" id="selectCount">0</span>
			</div>
			<div class="select-toolbar-actions">
				<button type="button" class="icon-btn select-act-btn" id="selectEditBtn" title="Edit" hidden><i class="fas fa-pen"></i></button>
				<button type="button" class="icon-btn select-act-btn" id="selectCopyBtn" title="Salin" aria-label="Salin" hidden><i class="far fa-copy"></i></button>
				<button type="button" class="icon-btn select-act-btn" id="selectPinBtn" title="Sematkan" hidden><i class="fas fa-thumbtack"></i></button>
				<button type="button" class="icon-btn select-act-btn danger" id="selectDeleteBtn" title="Hapus" hidden><i class="fas fa-trash"></i></button>
			</div>
		`;
		const header = document.querySelector('.header');
		if (header && header.parentNode) header.parentNode.insertBefore(toolbarEl, header.nextSibling);
		else document.body.appendChild(toolbarEl);

		toolbarEl.querySelector('#selectBackBtn').addEventListener('click', exit);
		toolbarEl.querySelector('#selectEditBtn').addEventListener('click', handleEdit);
		toolbarEl.querySelector('#selectCopyBtn').addEventListener('click', handleCopy);
		toolbarEl.querySelector('#selectPinBtn').addEventListener('click', handlePin);
		toolbarEl.querySelector('#selectDeleteBtn').addEventListener('click', handleDelete);
		return toolbarEl;
	}

	function updateToolbar() {
		const tb = ensureToolbar();
		const header = document.querySelector('.header');
		if (!active || selectedIds.size === 0) {
			active = false;
			tb.hidden = true;
			if (header) header.style.visibility = '';
			return;
		}
		if (header) header.style.visibility = 'hidden';
		tb.hidden = false;
		tb.querySelector('#selectCount').textContent = String(selectedIds.size);

		const msgs = Array.from(selectedIds).map(getMsgData).filter(Boolean);
		const myId = uid();
		const editBtn = tb.querySelector('#selectEditBtn');
		const copyBtn = tb.querySelector('#selectCopyBtn');
		const pinBtn = tb.querySelector('#selectPinBtn');
		const delBtn = tb.querySelector('#selectDeleteBtn');

		const single = msgs.length === 1 && selectedIds.size === 1 ? msgs[0] : null;
		const canEdit = Boolean(single && single.user_id === myId && !single.deleted && !single.file_url && single.file_type !== 'sticker/webp');
		editBtn.hidden = !canEdit;
		copyBtn.hidden = !msgs.some((m) => m && !m.deleted && (m.text || '').trim());

		const canDelAll = msgs.length === selectedIds.size && msgs.length > 0 && msgs.every((m) => !m.deleted && (m.user_id === myId || userIsAdmin()));
		delBtn.hidden = !canDelAll;

		const showPin = Boolean(single && !single.deleted && window.ebPinBanner && window.ebPinBanner.canPin());
		pinBtn.hidden = !showPin;
		if (showPin) {
			const pinned = window.ebPinBanner.isMessagePinned(single);
			pinBtn.title = pinned ? 'Lepas sematan' : 'Sematkan';
			pinBtn.classList.toggle('active', pinned);
		}
	}

	function enter(id) {
		if (!id) return;
		const el = document.getElementById('message-' + id);
		if (!el || el.classList.contains('deleted-message') || el.classList.contains('system-label')) return;
		active = true;
		selectedIds.clear();
		selectedIds.add(id);
		el.classList.add('selected');
		if (window.ebMessageMenu) window.ebMessageMenu.close();
		updateToolbar();
	}

	function toggle(id) {
		if (!active || !id) return;
		const el = document.getElementById('message-' + id);
		if (!el || el.classList.contains('deleted-message') || el.classList.contains('system-label')) return;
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

	function exit() {
		active = false;
		selectedIds.clear();
		document.querySelectorAll('.message.selected').forEach((el) => el.classList.remove('selected'));
		updateToolbar();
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
				if (active || e.touches.length !== 1) return;
				const msgEl = e.target.closest('.message');
				if (!isSelectable(msgEl)) return;
				pressMoved = false;
				clearTimeout(pressTimer);
				pressTimer = setTimeout(() => {
					if (!pressMoved) {
						if (navigator.vibrate) navigator.vibrate(15);
						enter(msgEl.id.replace('message-', ''));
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
				toggle(msgEl.id.replace('message-', ''));
			},
			true
		);

		document.addEventListener('keydown', (e) => {
			if (e.key === 'Escape' && active) exit();
		});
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
