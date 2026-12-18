(function () {
	let statusEl = null;
	let currentText = '';
	let currentTyping = false;
	let lineEl = null;
	let roomSheetCtrl = null;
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

	function resolveName(u) {
		if (!u) return '';
		const uid = u.user_id || u.id || '';
		if (uid && typeof profileDirectory !== 'undefined' && profileDirectory && profileDirectory.get) {
			const pd = profileDirectory.get(uid);
			if (pd && pd.displayName) return pd.displayName.trim();
		}
		if (uid && typeof usersCache !== 'undefined' && Array.isArray(usersCache)) {
			const uc = usersCache.find((x) => x.id === uid);
			if (uc && uc.name) return uc.name.trim();
		}
		return String(u.user_name || u.name || 'Seseorang').trim();
	}

	function computeStatus() {
		const roster = window.ebTyping && typeof window.ebTyping.getRoster === 'function' ? window.ebTyping.getRoster() : [];
		if (roster.length === 1) {
			return { text: resolveName(roster[0]) + ' sedang mengetik\u2026', typing: true };
		}
		if (roster.length === 2) {
			return { text: resolveName(roster[0]) + ', ' + resolveName(roster[1]) + ' sedang mengetik\u2026', typing: true };
		}
		if (roster.length > 2) {
			return { text: roster.length + ' orang sedang mengetik\u2026', typing: true };
		}
		const n = window.ebPresence && typeof window.ebPresence.onlineCount === 'function' ? window.ebPresence.onlineCount() : 0;
		if (n > 0) {
			return { text: n + ' online', typing: false };
		}
		return { text: '', typing: false };
	}

	function updateStatus() {
		if (!statusEl) return;
		const next = computeStatus();
		if (next.text === currentText && next.typing === currentTyping) return;
		currentText = next.text;
		currentTyping = next.typing;

		statusEl.querySelectorAll('.header-status-line').forEach((el) => {
			if (el !== lineEl) {
				el.remove();
				return;
			}
			el.classList.remove('entering', 'active');
			el.classList.add('leaving');
			setTimeout(() => {
				if (el.parentNode) el.parentNode.removeChild(el);
			}, 220);
		});
		lineEl = null;

		if (!next.text) return;

		const line = document.createElement('span');
		line.className = 'header-status-line entering' + (next.typing ? ' typing' : '');
		line.textContent = next.text;
		statusEl.appendChild(line);
		lineEl = line;
		void line.offsetWidth;
		requestAnimationFrame(() => {
			if (lineEl !== line) return;
			line.classList.remove('entering');
			line.classList.add('active');
		});
	}

	function getSheet() {
		if (!roomSheetCtrl && window.ebBottomSheet) {
			roomSheetCtrl = window.ebBottomSheet.create({ id: 'roomInfoSheet', maxHeight: '78dvh' });
		}
		return roomSheetCtrl;
	}

	async function openRoomSheet() {
		if (typeof currentUser === 'undefined' || !currentUser) return;
		const ctrl = getSheet();
		if (!ctrl) return;
		if ((!Array.isArray(usersCache) || !usersCache.some((u) => !u.isBot)) && typeof refreshUsersCache === 'function') {
			await refreshUsersCache().catch(() => {});
		}
		const list = (typeof usersCache !== 'undefined' && Array.isArray(usersCache) ? usersCache : []).slice();
		const isOn = (id) => (window.ebPresence && typeof window.ebPresence.isOnline === 'function' ? window.ebPresence.isOnline(id) : false);
		list.sort((a, b) => Number(isOn(b.id)) - Number(isOn(a.id)) || (a.name || '').localeCompare(b.name || '', 'id', { sensitivity: 'base' }));

		const onlineTotal = list.filter((u) => isOn(u.id)).length;
		const sub = list.length + ' anggota' + (onlineTotal > 0 ? ' \u00b7 ' + onlineTotal + ' online' : '');
		const rowsHtml = list
			.map((u) => {
				const dot = window.ebPresence && typeof window.ebPresence.dotHtml === 'function' ? window.ebPresence.dotHtml(u) : '';
				const rowSeen = window.ebPresence && typeof window.ebPresence.rowHtml === 'function' ? window.ebPresence.rowHtml(u) : '';
				const verified = window.ebVerifiedBadge && typeof isUserVerified === 'function' ? window.ebVerifiedBadge.html(isUserVerified(u.id)) : '';
				const badges = typeof userBadges === 'function' ? userBadges(u) : '';
				const uname = u.username || (typeof normalizeUsername === 'function' ? normalizeUsername(u.name) : u.name);
				return `<button type="button" class="users-row room-member-row" data-uid="${esc(u.id)}" data-uname="${esc(uname)}">
					<span class="users-avatar-wrap"><img src="${esc(u.avatar || 'default-avatar.jpg')}" alt="" loading="lazy" onerror="this.src='default-avatar.jpg'">${dot}</span>
					<span class="users-row-main"><span class="users-row-name"><b>${esc(u.name)}</b>${verified}${badges}</span>${rowSeen}</span>
					<i class="fas fa-chevron-right" aria-hidden="true"></i>
				</button>`;
			})
			.join('');

		const headHtml = `
			<div class="room-sheet-head">
				<img class="room-sheet-avatar" src="eberardos.jpg" alt="Eberardos">
				<div class="room-sheet-meta">
					<h3 class="room-sheet-title">Eberardos</h3>
					<span class="room-sheet-sub">${esc(sub)}</span>
				</div>
			</div>
		`;
		const body = ctrl.open(
			`<div class="room-sheet-list">${rowsHtml || '<div class="room-sheet-empty">Belum ada anggota</div>'}</div>`,
			headHtml
		);

		body.querySelectorAll('.room-member-row').forEach((btn) => {
			btn.addEventListener('click', () => {
				const uid = btn.dataset.uid;
				const uname = btn.dataset.uname;
				ctrl.close(true);
				if (typeof openUserProfile === 'function') openUserProfile(uid, uname);
			});
		});
	}

	function init() {
		if (initialized) return;
		const center = document.querySelector('.header .header-center');
		if (!center) return;
		initialized = true;
		center.innerHTML = `<button type="button" class="header-room-btn" id="headerRoomBtn" aria-label="Info room Eberardos">
			<img class="header-room-avatar" src="eberardos.jpg" alt="Eberardos">
			<span class="header-room-meta">
				<span class="header-room-title">Eberardos</span>
				<span class="header-room-status" id="headerRoomStatus"></span>
			</span>
		</button>`;
		statusEl = document.getElementById('headerRoomStatus');
		document.getElementById('headerRoomBtn').addEventListener('click', openRoomSheet);
		window.addEventListener('ebtyping', updateStatus);
		window.addEventListener('ebpresence', updateStatus);
		updateStatus();
	}

	window.ebHeaderRoom = { updateStatus, openRoomSheet };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
