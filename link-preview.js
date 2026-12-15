(function () {
	const previewCache = new Map();

	function esc(s) {
		return String(s || '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#039;');
	}

	function extractUrl(text) {
		const s = String(text || '');
		const m = s.match(/https?:\/\/[^\s<>"']+/i);
		if (m) return m[0].replace(/[.,!?;:)]+$/, '');
		const b = s.match(/(?:^|[\s(>])((?:www\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9-]{2,})*\.[a-z]{2,12}(?::\d{2,5})?(?:[\/?#][^\s<>"']*)?)/i);
		return b ? `https://${b[1].replace(/[.,!?;:)]+$/, '')}` : '';
	}

	function getYoutubeId(url) {
		try {
			const u = new URL(url);
			const h = u.hostname.replace(/^www\./, '');
			if (h === 'youtu.be') return u.pathname.slice(1).split('/')[0];
			if (h === 'youtube.com' || h === 'm.youtube.com') {
				if (u.pathname === '/watch') return u.searchParams.get('v') || '';
				const m = u.pathname.match(/^\/(?:shorts|embed)\/([^/?]+)/);
				if (m) return m[1];
			}
		} catch {}
		return '';
	}

	function isImageUrl(url) {
		try {
			const p = new URL(url).pathname.toLowerCase();
			return /\.(png|jpe?g|webp|gif)$/i.test(p);
		} catch {
			return false;
		}
	}

	async function fetchPreview(url) {
		if (previewCache.has(url)) return previewCache.get(url);
		try {
			const headers = {};
			if (typeof supabaseClient !== 'undefined' && supabaseClient?.auth?.getSession) {
				const { data } = await supabaseClient.auth.getSession();
				if (data?.session?.access_token) {
					headers.Authorization = `Bearer ${data.session.access_token}`;
				}
			}
			const r = await fetch(`/api/preview?url=${encodeURIComponent(url)}`, { headers });
			if (!r.ok) return null;
			const data = await r.json();
			previewCache.set(url, data);
			return data;
		} catch {
			return null;
		}
	}

	function renderCard(container, data) {
		if (!data || !container || !document.body.contains(container)) return;
		const old = container.querySelector('.link-preview-card');
		if (old) old.remove();
		const card = document.createElement('a');
		card.className = 'link-preview-card';
		card.href = data.url;
		card.target = '_blank';
		card.rel = 'noopener noreferrer';
		const imgUrl = typeof window.toMediaUrl === 'function' ? window.toMediaUrl(data.image || '') : data.image || '';
		const thumb = imgUrl
			? `<div class="link-preview-thumb"><img src="${esc(imgUrl)}" alt="" loading="lazy" onerror="this.parentElement.style.display='none'"></div>`
			: '';
		card.innerHTML = `${thumb}<div class="link-preview-body"><span class="link-preview-domain">${esc(data.domain || '')}</span><b class="link-preview-title">${esc(data.title || data.domain || '')}</b>${data.description ? `<p class="link-preview-desc">${esc(data.description)}</p>` : ''}</div>`;
		const ts = container.querySelector('.timestamp-container');
		if (ts) container.insertBefore(card, ts);
		else container.appendChild(card);
	}

	async function attach(msgId, text) {
		const url = extractUrl(text);
		if (!url) return;
		const msgEl = document.getElementById(`message-${msgId}`);
		if (!msgEl || msgEl.classList.contains('deleted-message')) return;
		const content = msgEl.querySelector('.message-content');
		if (!content) return;

		if (isImageUrl(url)) {
			const imgSrc = typeof window.toMediaUrl === 'function' ? window.toMediaUrl(url) : url;
			const old = content.querySelector('.link-preview-image');
			if (!old) {
				const img = document.createElement('img');
				img.className = 'link-preview-image';
				img.src = imgSrc;
				img.loading = 'lazy';
				img.alt = 'Preview gambar';
				img.onerror = () => img.remove();
				img.addEventListener('click', (e) => {
					e.stopPropagation();
					if (typeof window.showImageModal === 'function') window.showImageModal(imgSrc);
				});
				const ts = content.querySelector('.timestamp-container');
				if (ts) content.insertBefore(img, ts);
				else content.appendChild(img);
			}
			return;
		}

		const ytId = getYoutubeId(url);
		if (ytId) {
			const ytData = {
				url,
				domain: 'youtube.com',
				title: 'YouTube Video',
				description: '',
				image: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
			};
			renderCard(content, ytData);
			const meta = await fetchPreview(url);
			if (meta && meta.title) {
				renderCard(content, {
					url,
					domain: 'youtube.com',
					title: meta.title,
					description: meta.description || '',
					image: meta.image || ytData.image,
				});
			}
			return;
		}

		const meta = await fetchPreview(url);
		if (meta && (meta.title || meta.description || meta.image)) {
			renderCard(content, meta);
		}
	}

	window.ebLinkPreview = { attach };
})();
