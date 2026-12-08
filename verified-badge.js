(function () {
	const OWNER_ID = 'e3fe4a8e-e4d4-422f-bae3-8d5ac822270c';
	const VERIFIED_BADGE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="1em" height="1em" aria-hidden="true"><polygon fill="#42a5f5" points="29.62,3 33.053,8.308 39.367,8.624 39.686,14.937 44.997,18.367 42.116,23.995 45,29.62 39.692,33.053 39.376,39.367 33.063,39.686 29.633,44.997 24.005,42.116 18.38,45 14.947,39.692 8.633,39.376 8.314,33.063 3.003,29.633 5.884,24.005 3,18.38 8.308,14.947 8.624,8.633 14.937,8.314 18.367,3.003 23.995,5.884"/><polygon fill="#fff" points="21.396,31.255 14.899,24.76 17.021,22.639 21.428,27.046 30.996,17.772 33.084,19.926"/></svg>';

	function html(isVerified) {
		if (!isVerified) return '';
		return '<span class="verified-badge" role="img" aria-label="Terverifikasi" title="Akun terverifikasi">' + VERIFIED_BADGE_SVG + '</span>';
	}

	function decorateName(el, isVerified) {
		if (!el || !isVerified) return;
		const text = el.textContent;
		el.textContent = '';
		const label = document.createElement('span');
		label.className = 'name-text';
		label.textContent = text;
		el.appendChild(label);
		el.insertAdjacentHTML('beforeend', html(true));
	}

	function canManage(uid) {
		return Boolean(uid && uid === OWNER_ID);
	}

	window.ebVerifiedBadge = {
		OWNER_ID,
		SVG: VERIFIED_BADGE_SVG,
		html,
		decorateName,
		canManage,
	};
})();
