(function () {
	let sheetCtrl = null;
	let initialized = false;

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

	function media(u) {
		return typeof toMediaUrl === 'function' ? toMediaUrl(u) : u || '';
	}

	function getSheet() {
		if (!sheetCtrl && window.ebBottomSheet) {
			sheetCtrl = window.ebBottomSheet.create({ id: 'stickerSheet', maxHeight: '70dvh' });
		}
		return sheetCtrl;
	}

	function defaultCreatorOf(u) {
		return /\/stickers\/celsi-?[12]\.(?:webp|jpe?g|png)(?:[?#].*)?$/i.test(String(u || ''))
			? 'celsi🥵'
			: 'Eberardos';
	}

	function resolvePackInfo(url, senderName) {
		const store = window.ebStickerStore;
		const resolved = media(url);
		if (store) {
			const defaults = store.getDefaultStickers();
			if (defaults.includes(resolved)) {
				return {
					packId: null,
					packName: 'Default',
					creatorName: defaultCreatorOf(resolved),
					stickers: defaults,
					canAddPack: false,
				};
			}
			const allPacks = [...store.getMyPacks(), ...store.getSavedPacks(), ...store.getPublicPacks()];
			for (const p of allPacks) {
				if ((p.stickers || []).some((s) => media(s.url) === resolved)) {
					const isMine = store.getMyPacks().some((mp) => mp.id === p.id);
					const isSaved = store.getSavedPacks().some((sp) => sp.id === p.id);
					let creator = senderName || 'User';
					if (typeof usersCache !== 'undefined' && Array.isArray(usersCache)) {
						const u = usersCache.find((x) => x.id === p.owner_id);
						if (u && u.name) creator = u.name;
					}
					return {
						packId: p.id,
						packName: p.name,
						creatorName: creator,
						stickers: (p.stickers || []).map((s) => media(s.url)),
						canAddPack: Boolean(p.is_public && !isMine && !isSaved),
					};
				}
			}
		}
		return {
			packId: null,
			packName: 'Sticker Komunitas',
			creatorName: senderName || 'User',
			stickers: [resolved],
			canAddPack: false,
		};
	}

	async function open(url, senderName) {
		const ctrl = getSheet();
		if (!ctrl || !url) return;
		const store = window.ebStickerStore;
		if (store && !store.isLoaded()) await store.load().catch(() => {});

		let activeUrl = media(url);
		const info = resolvePackInfo(activeUrl, senderName);
		const favInit = store ? store.isFavorite(activeUrl) : false;

		const stripHtml = info.stickers.length > 1
			? `<div class="sticker-sheet-strip">${info.stickers
					.map(
						(u) =>
							`<button type="button" class="sticker-sheet-thumb${u === activeUrl ? ' active' : ''}" data-url="${esc(u)}"><img src="${esc(u)}" alt="" loading="lazy"></button>`
					)
					.join('')}</div>`
			: '';

		const body = ctrl.open(`
			<div class="sticker-sheet-preview">
				<img id="stickerSheetMainImg" src="${esc(activeUrl)}" alt="Sticker">
			</div>
			<div class="sticker-sheet-meta">
				<b>${esc(info.packName)}</b>
				<small id="stickerSheetCreator">Pembuat: ${esc(info.creatorName)}</small>
			</div>
			${stripHtml}
			<div class="profile-sheet-actions">
				<button type="button" class="profile-sheet-btn" id="stickerSheetFavBtn">
					<i class="${favInit ? 'fas' : 'far'} fa-star"></i>
					<span>${favInit ? 'Hapus dari favorit' : 'Tambah ke favorit'}</span>
				</button>
				${
					info.canAddPack
						? `<button type="button" class="profile-sheet-btn" id="stickerSheetPackBtn"><i class="fas fa-folder-plus"></i> <span>Tambah pack ke koleksi</span></button>`
						: ''
				}
				<button type="button" class="profile-sheet-btn primary" id="stickerSheetSendBtn">
					<i class="fas fa-paper-plane"></i> <span>Kirim sticker ini lagi</span>
				</button>
				<button type="button" class="profile-sheet-btn danger" id="stickerSheetReportBtn">
					<i class="fas fa-flag"></i> <span>Laporkan</span>
				</button>
			</div>
		`);

		const mainImg = body.querySelector('#stickerSheetMainImg');
		const creatorEl = body.querySelector('#stickerSheetCreator');
		const favBtn = body.querySelector('#stickerSheetFavBtn');

		const syncFavBtn = () => {
			const fav = store ? store.isFavorite(activeUrl) : false;
			favBtn.innerHTML = `<i class="${fav ? 'fas' : 'far'} fa-star"></i><span>${fav ? 'Hapus dari favorit' : 'Tambah ke favorit'}</span>`;
		};

		body.querySelectorAll('.sticker-sheet-thumb').forEach((btn) => {
			btn.addEventListener('click', () => {
				activeUrl = btn.dataset.url;
				mainImg.src = activeUrl;
				if (creatorEl && info.packName === 'Default') {
					creatorEl.textContent = 'Pembuat: ' + defaultCreatorOf(activeUrl);
				}
				body.querySelectorAll('.sticker-sheet-thumb').forEach((b) => b.classList.toggle('active', b === btn));
				syncFavBtn();
			});
		});

		favBtn.addEventListener('click', async () => {
			if (!store) return;
			const fav = store.isFavorite(activeUrl);
			if (fav) await store.removeFavorite(activeUrl);
			else await store.addFavorite(activeUrl);
			syncFavBtn();
			if (window.ebStickerPanel) window.ebStickerPanel.refresh();
			if (typeof showChatToast === 'function') showChatToast(fav ? 'Dihapus dari favorit' : 'Ditambahkan ke favorit');
		});

		const packBtn = body.querySelector('#stickerSheetPackBtn');
		if (packBtn && info.packId) {
			packBtn.addEventListener('click', async () => {
				if (!store) return;
				packBtn.disabled = true;
				const ok = await store.savePublicPack(info.packId);
				if (ok) {
					packBtn.innerHTML = '<i class="fas fa-check"></i> <span>Pack ditambahkan</span>';
					if (window.ebStickerPanel) window.ebStickerPanel.refresh();
					if (typeof showChatToast === 'function') showChatToast('Pack ditambahkan ke koleksi');
				} else {
					packBtn.disabled = false;
				}
			});
		}

		body.querySelector('#stickerSheetSendBtn').addEventListener('click', async () => {
			ctrl.close();
			if (typeof window.sendStickerMessage === 'function') {
				await window.sendStickerMessage(activeUrl);
			}
			if (store) await store.recordRecent(activeUrl);
		});

		body.querySelector('#stickerSheetReportBtn').addEventListener('click', () => {
			ctrl.close();
			if (typeof showChatToast === 'function') showChatToast('Laporan sticker dikirim');
		});
	}

	function init() {
		if (initialized) return;
		const box = document.getElementById('messages');
		if (!box) return;
		initialized = true;
		box.addEventListener('click', (e) => {
			const img = e.target.closest && e.target.closest('.message.sticker-message .chat-sticker');
			if (!img) return;
			const msg = img.closest('.message');
			if (!msg || msg.classList.contains('deleted-message') || msg.classList.contains('swiping')) return;
			e.preventDefault();
			e.stopPropagation();
			open(img.getAttribute('src') || '', msg.dataset.uname || '');
		});
	}

	window.ebStickerSheet = { open, init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
