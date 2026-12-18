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

	function closeMenu() {
		if (menuEl) {
			menuEl.remove();
			menuEl = null;
		}
	}

	function canEditMessage(message) {
		const userId = uid();
		return Boolean(userId && message && message.user_id === userId && !message.deleted &&
			message.file_type !== 'sticker/webp' && !message.file_type?.startsWith('system/'));
	}

	function openEditModal(msg) {
		if (!canEditMessage(msg)) return;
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
		const cancelBtn = editModalEl.querySelector('#editMsgCancel');
		input.value = msg.text || '';
		editModalEl.style.display = 'flex';
		setTimeout(() => input.focus(), 40);
		saveBtn.onclick = async () => {
			const userId = uid();
			if (!canEditMessage(msg)) return;
			const nextText = input.value.trim();
			if (!nextText && !msg.file_url) return;
			saveBtn.disabled = true;
			cancelBtn.disabled = true;
			try {
				const { data, error } = await supabaseClient
					.from('messages')
					.update({ text: nextText, edited_at: new Date().toISOString() })
					.eq('id', msg.id)
					.eq('user_id', userId)
					.not('deleted', 'is', true)
					.select('id,user_id,user_name,photo_url,text,file_url,file_name,file_type,reply_to,deleted,edited_at,pinned_at,pinned_by,pin_slot,created_at')
					.maybeSingle();
				if (error) throw error;
				if (!data) throw new Error('Pesan sudah dihapus atau tidak bisa diedit.');
				if (uid() === userId) updateMessage(data);
				editModalEl.style.display = 'none';
			} catch (err) {
				alert('Gagal mengedit pesan: ' + (err.message || err));
			} finally {
				saveBtn.disabled = false;
				cancelBtn.disabled = false;
			}
		};
	}

	function showMenu(msgId, x, y) {
		const msg = msgCache.get(msgId);
		if (!msg || msg.deleted) return;
		closeMenu();

		menuEl = document.createElement('div');
		menuEl.className = 'msg-context-overlay';
		menuEl.dataset.messageId = msgId;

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

		addItem('far fa-check-square', 'Pilih', '', () => {
			if (window.ebSelectMode) window.ebSelectMode.enter(msgId);
		});

		addItem('fas fa-reply', 'Balas', '', () => {
			if (typeof window.replyToMessage === 'function') window.replyToMessage(msgId);
		});

		if (msg.text) {
			addItem('far fa-copy', 'Salin', '', () => {
				if (typeof window.copyToClipboard === 'function') window.copyToClipboard(msg.text, 'Pesan disalin');
				else if (navigator.clipboard) navigator.clipboard.writeText(msg.text);
			});
		}

		addItem('fas fa-link', 'Salin link pesan', '', () => window.ebMessageLink.copy(msgId));

		if (msg.user_id === uid() && msg.text?.trim()) {
			addItem('far fa-eye', 'Salin link dengan preview', '', () => window.ebMessageLink.copyWithPreview(msgId));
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

		if (canEditMessage(msg)) {
			addItem('fas fa-pen', 'Edit', '', () => openEditModal(msg));
		}

		if (canDeleteChatMessage(msg)) {
			addItem('fas fa-trash', canPermanentlyDeleteMessages() ? 'Hapus permanen' : 'Hapus', 'danger', () => {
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

		box.addEventListener('contextmenu', (e) => {
			if (window.ebSelectMode && window.ebSelectMode.isActive()) return;
			const msgEl = e.target.closest('.message');
			if (!msgEl || msgEl.classList.contains('deleted-message') || !msgEl.id.startsWith('message-')) return;
			e.preventDefault();
			showMenu(msgEl.id.replace('message-', ''), e.clientX, e.clientY);
		});
	}

	window.ebMessageMenu = {
		init,
		registerMessage,
		forgetMessage(id) {
			msgCache.delete(id);
			if (menuEl?.dataset.messageId === id) closeMenu();
		},
		getMessage: (id) => msgCache.get(id),
		canEditMessage,
		openEditModal,
		close: closeMenu,
	};
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
