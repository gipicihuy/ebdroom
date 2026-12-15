(function () {
	const MAX_INPUT_BYTES = 15 * 1024 * 1024;
	const MAX_OUTPUT_BYTES = 500 * 1024;
	const CROP_SIZE = 240;
	const OUT_SIZE = 512;

	let modal = null;
	let img = null;
	let state = { x: 0, y: 0, scale: 1, minScale: 1, text: '', color: '#ffffff', dragging: false, lx: 0, ly: 0, busy: false };

	function buildModal() {
		if (modal) return modal;
		modal = document.createElement('div');
		modal.className = 'custom-modal sticker-maker-modal';
		modal.id = 'stickerMakerModal';
		modal.style.display = 'none';
		modal.innerHTML = `
			<div class="custom-modal-content sticker-maker-content">
				<h3>Buat Sticker</h3>
				<div class="sticker-crop-wrap">
					<canvas id="stickerCropCanvas" width="${CROP_SIZE}" height="${CROP_SIZE}"></canvas>
				</div>
				<div class="sticker-maker-controls">
					<label class="sticker-file-btn">
						<i class="fas fa-image"></i> Pilih Gambar
						<input type="file" id="stickerMakerFile" accept="image/*" hidden>
					</label>
					<div class="sticker-zoom-row">
						<span>Zoom</span>
						<input type="range" id="stickerMakerZoom" min="1" max="3.5" step="0.02" value="1">
					</div>
					<div class="sticker-text-row">
						<input type="text" id="stickerMakerText" maxlength="28" placeholder="Teks opsional...">
						<input type="color" id="stickerMakerColor" value="#ffffff" title="Warna Teks">
					</div>
					<div class="sticker-pack-row">
						<select id="stickerMakerPack"></select>
					</div>
				</div>
				<div class="modal-buttons">
					<button type="button" id="stickerMakerCancel" class="modal-btn modal-btn-secondary">Batal</button>
					<button type="button" id="stickerMakerSave" class="modal-btn modal-btn-primary">Simpan</button>
				</div>
			</div>
		`;
		document.body.appendChild(modal);

		const canvas = modal.querySelector('#stickerCropCanvas');
		const fileInput = modal.querySelector('#stickerMakerFile');
		const zoomInput = modal.querySelector('#stickerMakerZoom');
		const textInput = modal.querySelector('#stickerMakerText');
		const colorInput = modal.querySelector('#stickerMakerColor');

		fileInput.addEventListener('change', (e) => {
			const f = e.target.files[0];
			if (!f) return;
			if (!f.type.startsWith('image/')) {
				alert('Pilih file gambar!');
				return;
			}
			if (f.size > MAX_INPUT_BYTES) {
				alert('Ukuran gambar maksimal 15MB!');
				return;
			}
			const reader = new FileReader();
			reader.onload = () => {
				const loadedImg = new Image();
				loadedImg.onload = () => {
					img = loadedImg;
					const minS = Math.max(CROP_SIZE / img.width, CROP_SIZE / img.height);
					state.minScale = minS;
					state.scale = minS;
					state.x = (CROP_SIZE - img.width * minS) / 2;
					state.y = (CROP_SIZE - img.height * minS) / 2;
					zoomInput.min = String(minS);
					zoomInput.max = String(minS * 3.5);
					zoomInput.step = String(minS * 0.04);
					zoomInput.value = String(minS);
					drawPreview();
				};
				loadedImg.src = reader.result;
			};
			reader.readAsDataURL(f);
		});

		zoomInput.addEventListener('input', () => {
			if (!img) return;
			const nextScale = Number(zoomInput.value);
			const cx = CROP_SIZE / 2;
			const cy = CROP_SIZE / 2;
			const ratio = nextScale / state.scale;
			state.x = cx - (cx - state.x) * ratio;
			state.y = cy - (cy - state.y) * ratio;
			state.scale = nextScale;
			clampPosition();
			drawPreview();
		});

		textInput.addEventListener('input', () => {
			state.text = textInput.value;
			drawPreview();
		});

		colorInput.addEventListener('input', () => {
			state.color = colorInput.value;
			drawPreview();
		});

		canvas.addEventListener('pointerdown', (e) => {
			if (!img) return;
			canvas.setPointerCapture(e.pointerId);
			state.dragging = true;
			state.lx = e.clientX;
			state.ly = e.clientY;
		});

		canvas.addEventListener('pointermove', (e) => {
			if (!state.dragging || !img) return;
			state.x += e.clientX - state.lx;
			state.y += e.clientY - state.ly;
			state.lx = e.clientX;
			state.ly = e.clientY;
			clampPosition();
			drawPreview();
		});

		const stopDrag = () => {
			state.dragging = false;
		};
		canvas.addEventListener('pointerup', stopDrag);
		canvas.addEventListener('pointercancel', stopDrag);

		modal.querySelector('#stickerMakerCancel').addEventListener('click', close);
		modal.querySelector('#stickerMakerSave').addEventListener('click', saveSticker);
		return modal;
	}

	function clampPosition() {
		if (!img) return;
		const w = img.width * state.scale;
		const h = img.height * state.scale;
		state.x = Math.min(0, Math.max(CROP_SIZE - w, state.x));
		state.y = Math.min(0, Math.max(CROP_SIZE - h, state.y));
	}

	function renderToCanvas(ctx, size) {
		ctx.clearRect(0, 0, size, size);
		if (!img) return;
		const factor = size / CROP_SIZE;
		ctx.drawImage(img, state.x * factor, state.y * factor, img.width * state.scale * factor, img.height * state.scale * factor);
		const txt = (state.text || '').trim();
		if (txt) {
			const fontSize = Math.round(size * 0.105);
			ctx.font = `800 ${fontSize}px Inter, Arial, sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'bottom';
			ctx.lineJoin = 'round';
			ctx.lineWidth = Math.max(3, Math.round(size * 0.022));
			ctx.strokeStyle = '#000000';
			ctx.strokeText(txt, size / 2, size - size * 0.06, size * 0.9);
			ctx.fillStyle = state.color || '#ffffff';
			ctx.fillText(txt, size / 2, size - size * 0.06, size * 0.9);
		}
	}

	function drawPreview() {
		if (!modal) return;
		const canvas = modal.querySelector('#stickerCropCanvas');
		const ctx = canvas.getContext('2d');
		renderToCanvas(ctx, CROP_SIZE);
		if (!img) {
			ctx.fillStyle = 'rgba(255,255,255,0.45)';
			ctx.font = '600 13px Inter, Arial, sans-serif';
			ctx.textAlign = 'center';
			ctx.fillText('Pilih gambar dulu', CROP_SIZE / 2, CROP_SIZE / 2);
		}
	}

	function encodeWebP(canvas, quality) {
		return new Promise((resolve) => {
			canvas.toBlob((blob) => resolve(blob), 'image/webp', quality);
		});
	}

	async function exportWebP() {
		const out = document.createElement('canvas');
		out.width = OUT_SIZE;
		out.height = OUT_SIZE;
		renderToCanvas(out.getContext('2d'), OUT_SIZE);
		const qualities = [0.92, 0.8, 0.65, 0.5, 0.35, 0.25];
		for (const q of qualities) {
			const blob = await encodeWebP(out, q);
			if (blob && blob.size <= MAX_OUTPUT_BYTES) return blob;
		}
		return null;
	}

	async function saveSticker() {
		if (!img) {
			alert('Pilih gambar terlebih dahulu!');
			return;
		}
		if (state.busy) return;
		state.busy = true;
		const saveBtn = modal.querySelector('#stickerMakerSave');
		saveBtn.disabled = true;
		saveBtn.textContent = 'Mengupload...';
		try {
			const blob = await exportWebP();
			if (!blob) throw new Error('Ukuran WebP melebihi 500KB');
			const form = new FormData();
			form.append('file', blob, `sticker-${Date.now()}.webp`);
			const headers = {};
			if (typeof supabaseClient !== 'undefined' && supabaseClient?.auth?.getSession) {
				const { data } = await supabaseClient.auth.getSession();
				if (data?.session?.access_token) {
					headers.Authorization = `Bearer ${data.session.access_token}`;
				}
			}
			const resp = await fetch('/api/upload?kind=sticker', { method: 'POST', headers, body: form });
			const url = (await resp.text()).trim();
			if (!resp.ok || !url.startsWith('http')) throw new Error(url || 'Upload sticker gagal');

			const store = window.ebStickerStore;
			if (store) {
				let packId = modal.querySelector('#stickerMakerPack').value;
				if (!packId) {
					const created = await store.createPack('Stiker Saya', false);
					if (created) packId = created.id;
				}
				if (packId) {
					const res = await store.addStickerToPack(packId, url);
					if (!res.ok) alert(res.error);
				}
				await store.recordRecent(url);
			}
			close();
			if (window.ebStickerPanel) window.ebStickerPanel.refresh();
		} catch (err) {
			alert(err.message || 'Gagal membuat sticker');
		} finally {
			state.busy = false;
			saveBtn.disabled = false;
			saveBtn.textContent = 'Simpan';
		}
	}

	async function open() {
		const m = buildModal();
		img = null;
		state.text = '';
		m.querySelector('#stickerMakerFile').value = '';
		m.querySelector('#stickerMakerText').value = '';
		const select = m.querySelector('#stickerMakerPack');
		select.innerHTML = '';
		const store = window.ebStickerStore;
		if (store) {
			if (!store.isLoaded()) await store.load();
			const packs = store.getMyPacks();
			if (!packs.length) {
				const opt = document.createElement('option');
				opt.value = '';
				opt.textContent = 'Buat pack baru: Stiker Saya';
				select.appendChild(opt);
			} else {
				packs.forEach((p) => {
					const opt = document.createElement('option');
					opt.value = p.id;
					opt.textContent = `${p.name} (${p.stickers.length}/${store.MAX_PACK_STICKERS})`;
					select.appendChild(opt);
				});
			}
		}
		m.style.display = 'flex';
		drawPreview();
	}

	function close() {
		if (modal) modal.style.display = 'none';
	}

	window.ebStickerMaker = { open, close };
})();
