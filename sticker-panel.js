(function () {
	let containerEl = null;
	let activeCategory = 'default';
	let observer = null;

	function esc(s) {
		return String(s || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}

	function getObserver() {
		if (observer) return observer;
		if ('IntersectionObserver' in window) {
			observer = new IntersectionObserver(
				(entries) => {
					entries.forEach((entry) => {
						if (!entry.isIntersecting) return;
						const img = entry.target;
						const src = img.dataset.src;
						if (src) {
							if (window.ebStickerStore) window.ebStickerStore.cacheImage(src);
							img.src = src;
							delete img.dataset.src;
						}
						observer.unobserve(img);
					});
				},
				{ rootMargin: '60px' }
			);
		}
		return observer;
	}

	async function sendSticker(url) {
		if (typeof window.sendStickerMessage === 'function') {
			await window.sendStickerMessage(url);
		}
		if (window.ebStickerStore) await window.ebStickerStore.recordRecent(url);
		if (window.ebEmojiPicker) window.ebEmojiPicker.close();
	}

	function renderStickerGrid(grid, urls, ownerPack) {
		if (!urls.length) {
			grid.innerHTML = '<div class="sticker-empty">Belum ada sticker di kategori ini</div>';
			return;
		}
		const obs = getObserver();
		urls.forEach((item) => {
			const url = typeof item === 'string' ? item : item.url;
			const wrap = document.createElement('div');
			wrap.className = 'sticker-cell';
			const img = document.createElement('img');
			img.alt = 'Sticker';
			img.loading = 'lazy';
			if (obs) {
				img.dataset.src = url;
				obs.observe(img);
			} else {
				img.src = url;
			}
			wrap.appendChild(img);
			wrap.addEventListener('click', (e) => {
				e.stopPropagation();
				sendSticker(url);
			});
			if (ownerPack && item.id) {
				const del = document.createElement('button');
				del.type = 'button';
				del.className = 'sticker-cell-del';
				del.innerHTML = '<i class="fas fa-times"></i>';
				del.addEventListener('click', async (e) => {
					e.stopPropagation();
					if (await window.ebStickerStore.deleteSticker(item.id, ownerPack.id)) {
						render();
					}
				});
				wrap.appendChild(del);
			}
			grid.appendChild(wrap);
		});
	}

	function renderExplore(body) {
		const store = window.ebStickerStore;
		const pub = store.getPublicPacks();
		const myIds = new Set(store.getMyPacks().map((p) => p.id));
		const savedIds = new Set(store.getSavedPacks().map((p) => p.id));
		const list = document.createElement('div');
		list.className = 'sticker-explore-list';
		if (!pub.length) {
			list.innerHTML = '<div class="sticker-empty">Belum ada pack publik</div>';
			body.appendChild(list);
			return;
		}
		pub.forEach((p) => {
			const row = document.createElement('div');
			row.className = 'sticker-explore-row';
			const thumb = p.stickers[0]?.url || '';
			const isMine = myIds.has(p.id);
			const isSaved = savedIds.has(p.id);
			row.innerHTML = `
				${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy">` : '<div class="sticker-explore-ph"><i class="far fa-sticky-note"></i></div>'}
				<div class="sticker-explore-meta">
					<b>${esc(p.name)}</b>
					<small>${p.stickers.length} sticker</small>
				</div>
			`;
			if (!isMine) {
				const btn = document.createElement('button');
				btn.type = 'button';
				btn.className = 'sticker-explore-btn';
				btn.textContent = isSaved ? 'Hapus' : 'Tambah';
				btn.addEventListener('click', async (e) => {
					e.stopPropagation();
					if (isSaved) await store.unsavePublicPack(p.id);
					else await store.savePublicPack(p.id);
					render();
				});
				row.appendChild(btn);
			}
			list.appendChild(row);
		});
		body.appendChild(list);
	}

	async function render() {
		if (!containerEl) return;
		const store = window.ebStickerStore;
		if (!store) return;
		if (!store.isLoaded()) await store.load();

		const myPacks = store.getMyPacks();
		const savedPacks = store.getSavedPacks();
		const allPacks = [...myPacks, ...savedPacks];

		containerEl.innerHTML = '';
		const bar = document.createElement('div');
		bar.className = 'sticker-cat-bar';

		const cats = [
			{ id: 'recent', label: 'Terbaru', icon: 'far fa-clock' },
			{ id: 'fav', label: 'Favorit', icon: 'far fa-heart' },
			{ id: 'default', label: 'Default', icon: 'far fa-sticky-note' },
			...allPacks.map((p) => ({
				id: `pack:${p.id}`,
				label: p.name,
				icon: 'far fa-folder',
				thumb: p.stickers[0]?.url || '',
			})),
			{ id: 'explore', label: 'Jelajah', icon: 'fas fa-compass' },
		];

		cats.forEach((cat) => {
			const b = document.createElement('button');
			b.type = 'button';
			b.className = `sticker-cat-btn${activeCategory === cat.id ? ' active' : ''}`;
			b.title = cat.label;
			b.setAttribute('aria-label', cat.label);
			if (cat.thumb) {
				const im = document.createElement('img');
				im.src = cat.thumb;
				im.alt = '';
				im.loading = 'lazy';
				b.appendChild(im);
			} else {
				b.innerHTML = `<i class="${cat.icon}"></i>`;
			}
			b.addEventListener('click', (e) => {
				e.stopPropagation();
				activeCategory = cat.id;
				render();
			});
			bar.appendChild(b);
		});

		const addBtn = document.createElement('button');
		addBtn.type = 'button';
		addBtn.className = 'sticker-cat-btn sticker-make-btn';
		addBtn.title = 'Buat sticker';
		addBtn.setAttribute('aria-label', 'Buat sticker');
		addBtn.innerHTML = '<i class="fas fa-plus"></i>';
		addBtn.addEventListener('click', (e) => {
			e.stopPropagation();
			if (window.ebStickerMaker) window.ebStickerMaker.open();
		});
		bar.appendChild(addBtn);

		const newPackBtn = document.createElement('button');
		newPackBtn.type = 'button';
		newPackBtn.className = 'sticker-cat-btn';
		newPackBtn.title = 'Pack baru';
		newPackBtn.setAttribute('aria-label', 'Pack baru');
		newPackBtn.innerHTML = '<i class="fas fa-folder-plus"></i>';
		newPackBtn.addEventListener('click', async (e) => {
			e.stopPropagation();
			const name = prompt('Nama pack baru (maks 40 karakter):');
			if (!name || !name.trim()) return;
			const pub = confirm('Publikasikan pack ini agar user lain bisa menambahkannya?');
			const p = await store.createPack(name.trim(), pub);
			if (p) {
				activeCategory = `pack:${p.id}`;
				render();
			}
		});
		bar.appendChild(newPackBtn);

		containerEl.appendChild(bar);

		if (activeCategory === 'explore') {
			renderExplore(containerEl);
			return;
		}

		if (activeCategory.startsWith('pack:')) {
			const pid = activeCategory.slice(5);
			const pack = allPacks.find((p) => p.id === pid);
			if (pack) {
				const isMine = myPacks.some((p) => p.id === pid);
				if (isMine) {
					const hdr = document.createElement('div');
					hdr.className = 'sticker-pack-hdr';
					hdr.innerHTML = `<span>${esc(pack.name)} (${pack.stickers.length}/${store.MAX_PACK_STICKERS})</span>`;
					const pubBtn = document.createElement('button');
					pubBtn.type = 'button';
					pubBtn.className = 'sticker-pub-btn';
					pubBtn.textContent = pack.is_public ? 'Publik' : 'Privat';
					pubBtn.addEventListener('click', async (e) => {
						e.stopPropagation();
						await store.togglePackPublic(pack.id, !pack.is_public);
						render();
					});
					hdr.appendChild(pubBtn);
					containerEl.appendChild(hdr);
				}
				const grid = document.createElement('div');
				grid.className = 'sticker-grid';
				renderStickerGrid(grid, pack.stickers, isMine ? pack : null);
				containerEl.appendChild(grid);
				return;
			}
			activeCategory = 'default';
		}

		const grid = document.createElement('div');
		grid.className = 'sticker-grid';
		if (activeCategory === 'recent') renderStickerGrid(grid, store.getRecents());
		else if (activeCategory === 'fav') renderStickerGrid(grid, store.getFavorites());
		else renderStickerGrid(grid, store.getDefaultStickers());
		containerEl.appendChild(grid);
	}

	function mount(el) {
		containerEl = el;
		render();
	}

	window.ebStickerPanel = {
		mount,
		refresh: render,
	};
})();
