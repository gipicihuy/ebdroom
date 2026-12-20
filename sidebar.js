(function () {
	const s = document.getElementById('menuBtn');
	const l = document.getElementById('sidebar');
	const i = document.getElementById('sidebarOverlay');
	const u = document.getElementById('sidebarCloseBtn');
	const m = document.getElementById('sidebarProfileCard');
	const U = document.getElementById('sidebarProfileAvatar');
	const P = document.getElementById('sidebarProfileName');
	const d = document.getElementById('avatarBtn');
	const o = document.getElementById('accountDropdown');
	const b = document.getElementById('dropdownAvatar');
	const h = document.getElementById('dropdownUserName');
	const C = document.getElementById('dropdownUserEmail');
	const f = document.getElementById('navChatBtn');
	const p = document.getElementById('navUserBtn');
	const ri = document.getElementById('navRoomInfoBtn');
	const sr = document.getElementById('navSearchBtn');
	const pe = document.getElementById('navProfileEditBtn');
	const E = document.getElementById('navSettingsBtn');
	const nt = document.getElementById('navNotifyBtn');
	const g = document.getElementById('dropdownProfileBtn');
	const y = document.getElementById('dropdownSettingsBtn');
	const B = document.getElementById('dropdownNotificationsBtn');
	const v = document.getElementById('dropdownLogoutBtn');
	const vip = document.getElementById('dropdownVipBtn');
	const r = document.getElementById('appToast');
	let L = null;

	function c(e) {
		if (!r) return;
		r.textContent = e;
		r.classList.add('show');
		clearTimeout(L);
		L = setTimeout(() => r.classList.remove('show'), 2200);
	}

	function I() {
		return typeof currentProfile !== 'undefined' && currentProfile && currentProfile.display_name
			? currentProfile.display_name
			: typeof currentUser !== 'undefined' && currentUser
				? currentUser.email
				: 'Guest';
	}

	function k() {
		return typeof currentProfile !== 'undefined' && currentProfile && currentProfile.avatar_url
			? typeof toMediaUrl === 'function'
				? toMediaUrl(currentProfile.avatar_url)
				: currentProfile.avatar_url
			: 'default-avatar.jpg';
	}

	function t() {
		l.classList.remove('open');
		i.classList.remove('open');
	}

	function a(e) {
		if (typeof currentUser !== 'undefined' && currentUser) e();
		else c('Login dulu ya');
	}

	function n() {
		o.classList.remove('open');
		if (d) d.setAttribute('aria-expanded', 'false');
	}

	if (l) {
		l.querySelectorAll('.sidebar-acc-trigger').forEach((btn) => {
			btn.addEventListener('click', () => {
				const item = btn.closest('.sidebar-acc-item');
				if (!item) return;
				const next = !item.classList.contains('open');
				item.classList.toggle('open', next);
				btn.setAttribute('aria-expanded', next ? 'true' : 'false');
			});
		});
	}

	if (s) {
		s.addEventListener('click', () => {
			n();
			U.src = k();
			P.textContent = I();
			l.classList.add('open');
			i.classList.add('open');
		});
	}
	if (u) u.addEventListener('click', t);
	if (i) i.addEventListener('click', t);
	if (f) f.addEventListener('click', () => t());
	if (p) p.addEventListener('click', () => { t(); a(() => window.openUserList && window.openUserList()); });
	if (ri) ri.addEventListener('click', () => { t(); a(() => window.ebHeaderRoom && window.ebHeaderRoom.openRoomSheet()); });
	if (sr) sr.addEventListener('click', () => { t(); a(() => window.ebHeaderSearch && window.ebHeaderSearch.open()); });
	if (pe) pe.addEventListener('click', () => { t(); a(() => { window.location.href = '/profile'; }); });
	if (E) E.addEventListener('click', () => { t(); a(() => { window.location.href = '/settings'; }); });
	if (nt) nt.addEventListener('click', () => { t(); window.ebNotify ? window.ebNotify.toggle().then(c) : c('Notifikasi belum tersedia'); });
	if (m) m.addEventListener('click', () => { t(); a(() => { window.location.href = '/profile'; }); });

	if (d) {
		d.addEventListener('click', (e) => {
			e.stopPropagation();
			if (o.classList.contains('open')) {
				n();
			} else {
				t();
				b.src = k();
				h.textContent = I();
				if (window.ebVerifiedBadge && typeof currentUser !== 'undefined' && currentUser) {
					window.ebVerifiedBadge.decorateName(h, typeof isUserVerified === 'function' && isUserVerified(currentUser.id));
				}
				if (vip) vip.hidden = typeof currentUser === 'undefined' || !window.ebVerifiedBadge?.canManage(currentUser?.id);
				C.textContent = (typeof currentUser !== 'undefined' && currentUser && currentUser.email) || '';
				o.classList.add('open');
				d.setAttribute('aria-expanded', 'true');
			}
		});
	}

	if (g) g.addEventListener('click', () => { n(); window.location.href = '/profile'; });
	if (y) y.addEventListener('click', () => { n(); window.location.href = '/settings'; });
	if (B) B.addEventListener('click', () => { n(); window.ebNotify ? window.ebNotify.toggle().then(c) : c('Notifikasi belum tersedia'); });
	if (v) v.addEventListener('click', () => { n(); window.signOut && window.signOut(); });

	if (vip && typeof supabaseClient !== 'undefined') {
		const pendingKey = 'ebd-open-vip';
		const url = new URL(window.location.href);
		let openOnLogin = url.searchParams.get('kelola-vip') === '1';
		try {
			openOnLogin ||= sessionStorage.getItem(pendingKey) === '1';
			if (openOnLogin) sessionStorage.setItem(pendingKey, '1');
		} catch {}

		const dialog = document.getElementById('kingVipDialog');
		const form = document.getElementById('kingVipForm');
		const recipientInput = document.getElementById('kingVipRecipient');
		const status = document.getElementById('kingVipStatus');
		const save = document.getElementById('kingVipSave');

		function openKingDialog() {
			status.textContent = '';
			if (!dialog.open) dialog.showModal();
		}

		document.getElementById('kingVipClose').addEventListener('click', () => dialog.close());
		document.getElementById('vipAdvancedBtn').addEventListener('click', () => openAdvancedVip());
		form.addEventListener('submit', async event => {
			event.preventDefault();
			if (save.disabled) return;
			save.disabled = true;
			status.textContent = 'Menyimpan…';
			try {
				const recipient = recipientInput.value.trim();
				const { data: profile, error: profileError } = await supabaseClient.from('profiles')
					.select('id').eq('id', recipient).maybeSingle();
				if (profileError) throw profileError;
				if (!profile) {
					status.textContent = 'User ID tidak ditemukan.';
					return;
				}
				const { error } = await supabaseClient.rpc('vip_manage_owner', {
					p_action: 'add',
					p_user: recipient,
					p_title: 'KING',
					p_style: JSON.stringify({ badgeVariant: 'history' }),
				});
				if (error) throw error;
				status.textContent = 'VIP KING sudah diberikan.';
				recipientInput.value = '';
			} catch (error) {
				status.textContent = error.code === '42501'
					? 'Supabase menolak izin. Masuk ulang dengan akun owner.'
					: 'Gagal menyimpan VIP' + (error.code ? ' (' + error.code + ')' : '') + '. Coba ulang.';
			} finally {
				save.disabled = false;
			}
		});

		async function openAdvancedVip() {
			let session;
			if (vip.disabled) return;
			vip.disabled = true;
			try {
				session ??= (await supabaseClient.auth.getSession()).data.session;
				if (!session?.access_token) throw new Error('Masuk dulu untuk membuka Kelola VIP.');
				if (!window.ebVerifiedBadge?.canManage(session.user?.id)) {
					throw new Error('Kelola VIP hanya tersedia untuk akun owner Ebdroom.');
				}
				const response = await fetch('/api/vip/session', {
					method: 'POST',
					headers: { Authorization: 'Bearer ' + session.access_token },
				});
				if (response.status !== 204) {
					throw new Error(`Gagal membuka Kelola VIP (HTTP ${response.status}). Coba masuk ulang dengan akun owner.`);
				}
				window.location.assign('/api/vip?session=ready');
			} catch (error) {
				window.alert(error.message);
			} finally {
				vip.disabled = false;
			}
		}

		vip.addEventListener('click', openKingDialog);
		supabaseClient.auth.onAuthStateChange((event, session) => {
			if (event === 'SIGNED_OUT') fetch('/api/vip/logout', { method: 'POST' }).catch(() => {});
			if (!openOnLogin || !session?.user) return;
			openOnLogin = false;
			try { sessionStorage.removeItem(pendingKey); } catch {}
			const currentUrl = new URL(window.location.href);
			currentUrl.searchParams.delete('kelola-vip');
			history.replaceState(history.state, '', currentUrl);
			if (window.ebVerifiedBadge?.canManage(session.user.id)) {
				setTimeout(openKingDialog, 0);
			} else {
				setTimeout(() => window.alert('Kelola VIP hanya tersedia untuk akun owner Ebdroom.'), 0);
			}
		});
	}

	document.addEventListener('click', (e) => {
		if (o.classList.contains('open') && !o.contains(e.target) && e.target !== d) n();
	});
	document.addEventListener('keydown', (e) => {
		if (e.key === 'Escape') {
			n();
			t();
		}
	});
	if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
})();
