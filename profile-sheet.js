(function () {
	let sheetCtrl = null;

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

	function getSheet() {
		if (!sheetCtrl && window.ebBottomSheet) {
			sheetCtrl = window.ebBottomSheet.create({ id: 'profileSheet', maxHeight: '85dvh' });
		}
		return sheetCtrl;
	}

	function findUser(uid, nameHint) {
		const list = typeof usersCache !== 'undefined' && Array.isArray(usersCache) ? usersCache : [];
		const cleanName = (nameHint || '').trim().toLowerCase();
		return uid
			? list.find((user) => user.id === uid)
			: list.find((user) => cleanName && (user.username === cleanName || user.name?.toLowerCase() === cleanName));
	}

	async function open(uid, nameHint) {
		const ctrl = getSheet();
		const hint = (nameHint || '').trim();
		if (!ctrl || (!uid && !hint)) return;

		const targetUid = uid || (typeof mentionPeople !== 'undefined' && mentionPeople.get(hint.toLowerCase())?.id) || '';
		let user = findUser(targetUid, hint);
		if (!user && (typeof usersCache === 'undefined' || !usersCache.length) && typeof refreshUsersCache === 'function') {
			await refreshUsersCache().catch(() => {});
			user = findUser(targetUid, hint);
		}

		const id = user?.id || targetUid;
		const name = user?.name || hint || 'User';
		const handleHint = user?.name || hint;
		const handle = user?.username || (handleHint && typeof normalizeUsername === 'function' ? normalizeUsername(handleHint) : handleHint);
		const verified = typeof isUserVerified === 'function' ? isUserVerified(id) : Boolean(user?.verified);
		const badge = window.ebVerifiedBadge?.html(verified) || '';
		const botBadge = user?.isBot ? '<span class="bot-badge"><i class="fas fa-robot"></i> BOT</span>' : '';
		const canVerify = !user?.isBot && typeof canManageProfileVerification === 'function' && canManageProfileVerification(id);
		const body = ctrl.open(`
			<div class="profile-preview-identity">
				<span class="eb-avatar-frame" data-avatar-user="${esc(id)}"><img class="profile-preview-avatar" src="${esc(user?.avatar || 'default-avatar.jpg')}" alt=""></span>
				<div class="profile-preview-meta">
					<h3 class="profile-preview-name"><span>${esc(name)}</span>${verified ? badge : ''}${botBadge}</h3>
					${handle ? `<p class="profile-preview-handle">@${esc(handle)}</p>` : ''}
				</div>
			</div>
			<div class="profile-preview-actions">
				${handle ? '<button type="button" class="profile-sheet-btn primary" id="sheetTagBtn">Mention</button>' : ''}
				<button type="button" class="profile-sheet-btn" id="sheetFullBtn">Lihat profil</button>
			</div>
			${canVerify ? '<button type="button" class="cover-verify-btn profile-preview-verify" id="sheetVerifyBtn"></button>' : ''}
		`);

		body.dataset.uid = id;
		if (canVerify) bindProfileVerification(body.querySelector('#sheetVerifyBtn'), id);
		const avatar = body.querySelector('.profile-preview-avatar');
		avatar.addEventListener('error', () => { avatar.src = 'default-avatar.jpg'; }, { once: true });

		body.querySelector('#sheetTagBtn')?.addEventListener('click', () => {
			const input = document.getElementById('messageInput');
			ctrl.close(false, input);
			if (!input) return;
			const separator = input.value && !/\s$/.test(input.value) ? ' ' : '';
			input.value += separator + '@' + handle + ' ';
			input.focus();
			input.setSelectionRange(input.value.length, input.value.length);
			input.dispatchEvent(new Event('input'));
		});

		body.querySelector('#sheetFullBtn').addEventListener('click', () => {
			ctrl.close(true);
			if (typeof openUserProfile === 'function') openUserProfile(id, handle);
		});
	}

	function close(skipHistoryBack) {
		const ctrl = getSheet();
		if (ctrl) ctrl.close(skipHistoryBack);
	}

	function handleTrigger(e, fromContext) {
		if (window.ebSelectMode && window.ebSelectMode.isActive() && e.target.closest && e.target.closest('#messages')) return;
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
	}

	window.ebProfileSheet = { open, close, init };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
	else init();
})();
