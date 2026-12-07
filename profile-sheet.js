(function () {
	let overlay = null;
	let sheet = null;
	let historyPushed = false;
	let drag = null;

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

	function ensureElements() {
		if (sheet) return;
		overlay = document.createElement('div');
		overlay.className = 'profile-sheet-overlay';
		overlay.id = 'profileSheetOverlay';
		overlay.addEventListener('click', () => close());

		sheet = document.createElement('div');
		sheet.className = 'profile-sheet';
		sheet.id = 'profileSheet';
		sheet.setAttribute('role', 'dialog');
		sheet.setAttribute('aria-modal', 'true');
		sheet.innerHTML = '<div class="profile-sheet-handle-wrap"><div class="profile-sheet-handle"></div></div><div class="profile-sheet-body" id="profileSheetBody"></div>';

		document.body.appendChild(overlay);
		document.body.appendChild(sheet);

		const handleWrap = sheet.querySelector('.profile-sheet-handle-wrap');
		const bodyEl = sheet.querySelector('#profileSheetBody');

		const onStart = (y, fromBody) => {
			if (fromBody && bodyEl.scrollTop > 0) return;
			drag = { sy: y, ly: y, lt: performance.now(), vy: 0, dy: 0, active: false };
		};

		const onMove = (y, e) => {
			if (!drag) return;
			const dy = y - drag.sy;
			if (!drag.active) {
				if (dy > 6) {
					drag.active = true;
					sheet.style.transition = 'none';
				} else {
					return;
				}
			}
			if (dy < 0) {
				drag.dy = 0;
				sheet.style.transform = 'translate3d(-50%,0,0)';
				return;
			}
			if (e && e.cancelable) e.preventDefault();
			const now = performance.now();
			const dt = Math.max(1, now - drag.lt);
			drag.vy = (y - drag.ly) / dt;
			drag.ly = y;
			drag.lt = now;
			drag.dy = dy;
			sheet.style.transform = `translate3d(-50%,${dy}px,0)`;
			overlay.style.opacity = String(Math.max(0.15, 1 - dy / 420));
		};

		const onEnd = () => {
			if (!drag) return;
			const cur = drag;
			drag = null;
			if (!cur.active) return;
			sheet.style.transition = '';
			overlay.style.opacity = '';
			if (cur.dy > 110 || cur.vy > 0.45) {
				close();
			} else {
				sheet.style.transform = '';
			}
		};

		handleWrap.addEventListener(
			'touchstart',
			(e) => {
				if (e.touches.length === 1) onStart(e.touches[0].clientY, false);
			},
			{ passive: true }
		);
		bodyEl.addEventListener(
			'touchstart',
			(e) => {
				if (e.touches.length === 1) onStart(e.touches[0].clientY, true);
			},
			{ passive: true }
		);
		sheet.addEventListener(
			'touchmove',
			(e) => {
				if (e.touches.length === 1) onMove(e.touches[0].clientY, e);
			},
			{ passive: false }
		);
		sheet.addEventListener('touchend', onEnd, { passive: true });
		sheet.addEventListener('touchcancel', onEnd, { passive: true });

		handleWrap.addEventListener('pointerdown', (e) => {
			if (e.pointerType === 'touch') return;
			handleWrap.setPointerCapture(e.pointerId);
			onStart(e.clientY, false);
		});
		handleWrap.addEventListener('pointermove', (e) => {
			if (e.pointerType !== 'touch') onMove(e.clientY, e);
		});
		handleWrap.addEventListener('pointerup', (e) => {
			if (e.pointerType !== 'touch') onEnd();
		});
		handleWrap.addEventListener('pointercancel', (e) => {
			if (e.pointerType !== 'touch') onEnd();
		});
	}

	function findUser(uid, nameHint) {
		const list = typeof usersCache !== 'undefined' && Array.isArray(usersCache) ? usersCache : [];
		const cleanName = (nameHint || '').trim().toLowerCase();
		let u = list.find((x) => (uid && x.id === uid) || (!uid && cleanName && x.name.toLowerCase() === cleanName));
		if (!u && cleanName) u = list.find((x) => x.name.toLowerCase() === cleanName);
		return u ? { ...u } : null;
	}

	async function open(uid, nameHint) {
		ensureElements();
		let targetUid = uid || '';
		if (!targetUid && nameHint && typeof mentionPeople !== 'undefined') {
			const mp = mentionPeople.get(nameHint.trim().toLowerCase());
			if (mp && mp.id) targetUid = mp.id;
		}
		let user = findUser(targetUid, nameHint);
		if (!user && (!Array.isArray(usersCache) || !usersCache.length) && typeof refreshUsersCache === 'function') {
			await refreshUsersCache().catch(() => {});
			user = findUser(targetUid, nameHint);
		}
		if (!user) {
			if (targetUid || nameHint) {
				user = {
					id: targetUid || '',
					name: (nameHint || 'User').trim(),
					avatar: '',
					admin: false,
					bio: '',
					banner: '',
					bannerDim: 60,
					songUrl: '',
					songTitle: '',
				};
			} else {
				return;
			}
		}

		if (typeof currentUser !== 'undefined' && currentUser && user.id === currentUser.id && typeof currentProfile !== 'undefined' && currentProfile) {
			if (currentProfile.banner_url) user.banner = media(currentProfile.banner_url);
			if (currentProfile.banner_dim) user.bannerDim = Number(currentProfile.banner_dim) || 60;
			if (currentProfile.song_url) user.songUrl = media(currentProfile.song_url);
			if (currentProfile.song_title) user.songTitle = (currentProfile.song_title || '').trim();
		}

		const stats = typeof userStats !== 'undefined' && user.id && userStats[user.id] ? userStats[user.id] : { count: 0, first: 0, last: 0 };
		const vStyle = typeof vipCardStyle === 'function' && user.id ? vipCardStyle(user.id) : '';
		let heroStyle = '';
		let heroClass = '';
		let avatarStyle = '';
		let nameStyle = '';

		if (vStyle && typeof extractKeyframes === 'function') {
			try {
				const j = JSON.parse(vStyle);
				let allKf = '';
				if (j.cardStyle) {
					const ext = extractKeyframes(j.cardStyle);
					heroStyle = `style="${esc(ext.inlineCss)}"`;
					if (ext.keyframes) allKf += ext.keyframes + '\n';
				}
				if (j.avatarStyle) {
					const ext = extractKeyframes(j.avatarStyle);
					avatarStyle = `style="${esc(ext.inlineCss)}"`;
					if (ext.keyframes) allKf += ext.keyframes + '\n';
				}
				if (j.nameStyle) {
					const ext = extractKeyframes(j.nameStyle);
					nameStyle = `style="${esc(ext.inlineCss)}"`;
					if (ext.keyframes) allKf += ext.keyframes + '\n';
				}
				if (j.badgeStyle) {
					const ext = extractKeyframes(j.badgeStyle);
					if (ext.keyframes) allKf += ext.keyframes + '\n';
				}
				let kfEl = document.getElementById('vipSheetKeyframes');
				if (!kfEl) {
					kfEl = document.createElement('style');
					kfEl.id = 'vipSheetKeyframes';
					document.head.appendChild(kfEl);
				}
				kfEl.textContent = allKf;
				heroClass = ' vip-custom-hero';
			} catch {
				const ext = extractKeyframes(vStyle);
				heroStyle = `style="${esc(ext.inlineCss)}"`;
				heroClass = ' vip-custom-hero';
			}
		}

		const hasBanner = Boolean(user.banner);
		const bannerDim = Number(user.bannerDim) || 60;
		if (hasBanner) heroClass += ' has-banner';

		const bannerHtml = hasBanner
			? `<div class="users-hero-ambient" style="background-image:url('${esc(user.banner)}');"></div><div class="users-hero-banner" style="background-image:url('${esc(user.banner)}');filter:brightness(${bannerDim}%);"></div><div class="users-hero-scrim"></div>`
			: '';

		const songHtml = user.songUrl
			? `<div class="user-hero-song" data-song-url="${esc(user.songUrl)}" onclick="toggleProfileSong(this,'${esc(user.songUrl)}')" title="${esc(user.songTitle || 'Lagu Profil')}"><div class="song-disc"><i class="fas fa-compact-disc"></i></div><div class="song-equalizer" aria-hidden="true"><span></span><span></span><span></span><span></span></div><span class="song-title">${esc(user.songTitle || 'Lagu Profil')}</span><span class="song-play-icon"><i class="fas fa-play"></i></span></div>`
			: '';

		const badgesHtml = typeof userBadges === 'function' && user.id ? userBadges(user) : '';
		const fmt = typeof fmtUserDate === 'function' ? fmtUserDate : () => '-';

		const body = sheet.querySelector('#profileSheetBody');
		body.innerHTML = `
			<div class="users-hero${heroClass}" ${heroStyle}>
				${bannerHtml}
				${songHtml}
				<img src="${esc(user.avatar || 'default-avatar.jpg')}" alt="" onerror="this.src='default-avatar.jpg'" ${avatarStyle}>
				<div class="users-hero-name-wrap">
					<h3 class="users-hero-name" ${nameStyle}>${esc(user.name)}</h3>
				</div>
				<span class="users-hero-handle">@${esc(user.name)}</span>
				<div class="users-hero-badges">${badgesHtml}</div>
				${user.bio ? `<p class="users-bio">${esc(user.bio)}</p>` : ''}
			</div>
			${
				user.id
					? `<div class="users-card profile-sheet-id-card"><span class="users-card-label">User ID</span><div class="users-id-row"><code>${esc(user.id)}</code><button type="button" class="icon-btn users-copy" id="sheetCopyIdBtn" aria-label="Salin ID" title="Salin ID"><i class="far fa-copy"></i></button></div></div>`
					: ''
			}
			<div class="users-stats">
				<div><b>${stats.count}</b><small>Pesan</small></div>
				<div><b>${fmt(stats.first)}</b><small>Pertama chat</small></div>
				<div><b>${fmt(stats.last)}</b><small>Terakhir chat</small></div>
			</div>
			<div class="profile-sheet-actions">
				<button type="button" class="profile-sheet-btn primary" id="sheetTagBtn"><i class="fas fa-at"></i> Tag di chat</button>
				<button type="button" class="profile-sheet-btn" id="sheetFullBtn"><i class="fas fa-user"></i> Lihat profil lengkap</button>
				<button type="button" class="profile-sheet-btn" id="sheetCopyLinkBtn"><i class="fas fa-link"></i> Salin link profil</button>
			</div>
		`;

		const copyIdBtn = body.querySelector('#sheetCopyIdBtn');
		if (copyIdBtn) {
			copyIdBtn.addEventListener('click', () => {
				if (typeof copyToClipboard === 'function') copyToClipboard(user.id, 'ID disalin');
			});
		}

		body.querySelector('#sheetTagBtn').addEventListener('click', () => {
			close();
			const inp = document.getElementById('messageInput');
			if (!inp) return;
			const cur = inp.value;
			const add = (cur && !/\s$/.test(cur) ? ' ' : '') + '@' + user.name + ' ';
			inp.value = cur + add;
			inp.focus();
			inp.setSelectionRange(inp.value.length, inp.value.length);
			inp.dispatchEvent(new Event('input'));
		});

		body.querySelector('#sheetFullBtn').addEventListener('click', () => {
			close(true);
			if (typeof openUserProfile === 'function') openUserProfile(user.id, user.name);
		});

		body.querySelector('#sheetCopyLinkBtn').addEventListener('click', () => {
			if (typeof copyProfileSlug === 'function') copyProfileSlug(user.name);
		});

		body.scrollTop = 0;
		sheet.style.transform = '';
		overlay.style.opacity = '';
		overlay.classList.add('open');
		sheet.classList.add('open');

		if (!history.state || !history.state.ebSheet) {
			history.pushState({ ...(history.state || {}), ebSheet: true }, '');
			historyPushed = true;
		}
	}

	function close(skipHistoryBack) {
		if (!sheet || !sheet.classList.contains('open')) return;
		sheet.style.transform = '';
		overlay.style.opacity = '';
		overlay.classList.remove('open');
		sheet.classList.remove('open');
		if (historyPushed && !skipHistoryBack && history.state && history.state.ebSheet) {
			historyPushed = false;
			history.back();
		} else {
			historyPushed = false;
		}
	}

	function handleTrigger(e, fromContext) {
		const mention = e.target.closest && e.target.closest('.mention[data-mention]');
		if (mention && !fromContext) {
			e.preventDefault();
			e.stopImmediatePropagation();
			open(mention.dataset.uid || '', mention.dataset.mention || '');
			return;
		}
		const av = e.target.closest && e.target.closest('.message-avatar');
		const usr = e.target.closest && e.target.closest('.message .user');
		const target = av || usr;
		if (!target) return;
		const msg = target.closest('.message');
		if (!msg) return;
		e.preventDefault();
		e.stopPropagation();
		open(msg.dataset.uid || '', msg.dataset.uname || '');
	}

	function init() {
		document.addEventListener('click', (e) => handleTrigger(e, false), true);
		document.addEventListener('contextmenu', (e) => handleTrigger(e, true), true);
		window.addEventListener('popstate', () => {
			if (sheet && sheet.classList.contains('open')) {
				historyPushed = false;
				close(true);
			}
		});
		document.addEventListener('keydown', (e) => {
			if (e.key === 'Escape' && sheet && sheet.classList.contains('open')) close();
		});
	}

	window.ebProfileSheet = { open, close, init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
