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
	const nm = document.getElementById('navNameBtn');
	const av = document.getElementById('navAvatarBtn');
	const E = document.getElementById('navSettingsBtn');
	const nt = document.getElementById('navNotifyBtn');
	const w = document.getElementById('navAppearanceBtn');
	const lo = document.getElementById('navLogoutBtn');
	const g = document.getElementById('dropdownProfileBtn');
	const y = document.getElementById('dropdownSettingsBtn');
	const B = document.getElementById('dropdownNotificationsBtn');
	const v = document.getElementById('dropdownLogoutBtn');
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
	if (nm) nm.addEventListener('click', () => { t(); a(() => window.showNameModal && window.showNameModal()); });
	if (av) av.addEventListener('click', () => { t(); a(() => window.showAvatarModal && window.showAvatarModal()); });
	if (E) E.addEventListener('click', () => { t(); a(() => { window.location.href = '/settings'; }); });
	if (nt) nt.addEventListener('click', () => { t(); window.ebNotify ? window.ebNotify.toggle().then(c) : c('Notifikasi belum tersedia'); });
	if (w) w.addEventListener('click', () => { t(); c('Tema gelap aktif otomatis'); });
	if (lo) lo.addEventListener('click', () => { t(); a(() => window.signOut && window.signOut()); });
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
