(function () {
	const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
	const msgCache = new Map();
	let menuEl = null;
	let editModalEl = null;
	let pressTimer = null;
	let pressMoved = false;
	let initialized = false;

	function uid() {
		return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null;
	}

	function userIsAdmin() {
		return typeof isAdmin === 'function' && typeof currentUser !== 'undefined' && currentUser && isAdmin(currentUser.email);
	}

	function closeMenu() {
		if (menuEl) {
			menuEl.remove();
			menuEl = null;
		}
	}

	function openEditModal(msg) {
		if (!editModalEl) {
			editModalEl = document.createElement('div');
			editModalEl.className = 'custom-modal';
			editModalEl.style.display = 'none';
			editModalEl.innerHTML = `
				<div class="custom-modal-content edit-msg-modal">
					<h3>Edit Pesan</h3>
					<textarea id="editMsgInput" rows="3" maxlength="2000"></textarea>
					<div class="modal-buttons">
						<button type="button" id="editMsgCancel" class="modal-btn modal-btn-secondary">Batal</button>
						<button type="button" id="editMsgSave" class="modal-btn modal-btn-primary">Simpan</button>
					</div>
				</div>
			`;
			document.body.appendChild(editModalEl);
			editModalEl.querySelector('#editMsgCancel').addEventListener('click', () => {
				editModalEl.style.display = 'none';
			});
		}
		const input = editModalEl.querySelector('#editMsgInput');
		const saveBtn = editModalEl.querySelector('#editMsgSave');
		input.value = msg.text || '';
		editModalEl.style.display = 'flex';
		setTimeout(() => input.focus(), 40);
		saveBtn.onclick = async () => {
			const nextText = input.value.trim();
			if (!nextText && !msg.file_url) return;
			saveBtn.disabled = true;
			try {
				const { error } = await supabaseClient
					.from('messages')
					.update({ text: nextText, edited_at: new Date().toISOString() })
					.eq('id', msg.id)
					.eq('user_id', uid());
				if (error) throw error;
				msg.text = nextText;
				msg.edited_at = new Date().toISOString();
				editModalEl.style.display = 'none';
			} catch (err) {
				alert('Gagal mengedit pesan: ' + (err.message || err));
			} finally {
				saveBtn.disabled = false;
			}
		};
	}

	function showMenu(msgId, x, y) {
		const msg = msgCache.get(msgId);
		if (!msg || msg.deleted) return;
		closeMenu();

		menuEl = document.createElement('div');
		menuEl.className = 'msg-context-overlay';

		const box = document.createElement('div');
		box.className = 'msg-context-box';

		const reactRow = document.createElement('div');
		reactRow.className = 'msg-quick-reacts';
		QUICK_REACTIONS.forEach((em) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.textContent = em;
			b.addEventListener('click', () => {
				if (window.ebReactions) window.ebReactions.toggle(msgId, em);
				closeMenu();
			});
			reactRow.appendChild(b);
		});
		const moreBtn = document.createElement('button');
		moreBtn.type = 'button';
		moreBtn.className = 'msg-quick-more';
		moreBtn.innerHTML = '<i class="fas fa-plus"></i>';
		moreBtn.addEventListener('click', () => {
			closeMenu();
			if (window.ebEmojiPicker) window.ebEmojiPicker.openForReaction(msgId);
		});
		reactRow.appendChild(moreBtn);
		box.appendChild(reactRow);

		const actions = document.createElement('div');
		actions.className = 'msg-context-actions';

		const addItem = (icon, label, cls, onClick) => {
			const btn = document.createElement('button');
			btn.type = 'button';
			btn.className = `msg-context-item${cls ? ' ' + cls : ''}`;
			btn.innerHTML = `<i class="${icon}"></i><span>${label}</span>`;
			btn.addEventListener('click', () => {
				closeMenu();
				onClick();
			});
			actions.appendChild(btn);
		};

		addItem('fas fa-reply', 'Balas', '', () => {
			if (typeof window.replyToMessage === 'function') window.replyToMessage(msgId);
		});

		if (msg.text) {
			addItem('far fa-copy', 'Salin', '', () => {
				if (typeof window.copyToClipboard === 'function') window.copyToClipboard(msg.text, 'Pesan disalin');
				else if (navigator.clipboard) navigator.clipboard.writeText(msg.text);
			});
		}

		addItem('far fa-smile', 'Reaksi', '', () => {
			if (window.ebEmojiPicker) window.ebEmojiPicker.openForReaction(msgId);
		});

		const isSticker = msg.file_type === 'sticker/webp';
		if (isSticker && msg.file_url && window.ebStickerStore) {
			const fav = window.ebStickerStore.isFavorite(msg.file_url);
			addItem(fav ? 'fas fa-star' : 'far fa-star', fav ? 'Hapus dari favorit' : 'Tambah ke favorit', '', async () => {
				if (fav) await window.ebStickerStore.removeFavorite(msg.file_url);
				else await window.ebStickerStore.addFavorite(msg.file_url);
				if (typeof showChatToast === 'function') showChatToast(fav ? 'Dihapus dari favorit' : 'Ditambahkan ke favorit');
			});
		}

		if (msg.user_id === uid() && !isSticker) {
			addItem('fas fa-pen', 'Edit', '', () => openEditModal(msg));
		}

		if (msg.user_id === uid() || userIsAdmin()) {
			addItem('fas fa-trash', 'Hapus', 'danger', () => {
				if (typeof window.deleteMessage === 'function') window.deleteMessage(msgId);
			});
		}

		box.appendChild(actions);
		menuEl.appendChild(box);
		document.body.appendChild(menuEl);

		const rect = box.getBoundingClientRect();
		const left = Math.max(12, Math.min(window.innerWidth - rect.width - 12, x - rect.width / 2));
		const top = Math.max(12, Math.min(window.innerHeight - rect.height - 12, y - rect.height / 2));
		box.style.left = `${left}px`;
		box.style.top = `${top}px`;

		menuEl.addEventListener('click', (e) => {
			if (e.target === menuEl) closeMenu();
		});
	}

	function registerMessage(msg) {
		if (msg && msg.id) msgCache.set(msg.id, msg);
	}

	function init() {
		if (initialized) return;
		const box = document.getElementById('messages');
		if (!box) return;
		initialized = true;

		box.addEventListener(
			'touchstart',
			(e) => {
				if (e.touches.length !== 1) return;
				const msgEl = e.target.closest('.message');
				if (!msgEl || msgEl.classList.contains('deleted-message') || !msgEl.id.startsWith('message-')) return;
				const t = e.touches[0];
				pressMoved = false;
				clearTimeout(pressTimer);
				pressTimer = setTimeout(() => {
					if (!pressMoved) {
						if (navigator.vibrate) navigator.vibrate(15);
						showMenu(msgEl.id.replace('message-', ''), t.clientX, t.clientY);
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

		box.addEventListener('contextmenu', (e) => {
			const msgEl = e.target.closest('.message');
			if (!msgEl || msgEl.classList.contains('deleted-message') || !msgEl.id.startsWith('message-')) return;
			e.preventDefault();
			showMenu(msgEl.id.replace('message-', ''), e.clientX, e.clientY);
		});
	}

	window.ebMessageMenu = {
		init,
		registerMessage,
		close: closeMenu,
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
